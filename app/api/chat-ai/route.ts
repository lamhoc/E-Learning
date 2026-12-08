import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth-cache';
import {
  AiRateLimitError,
  AiVisionUnavailableError,
  callAiChatCompletion,
  callAiChatStream,
  hasVisionImages,
  sanitizeChatHistory,
  sanitizeImageAttachments,
  type AiChatMessage,
  type AiImageInput,
} from '@/lib/ai-provider';
import {
  buildContinuationPrompt,
  mergeContinuation,
  isTextIncomplete,
} from '@/lib/ai-continuation';
import {
  buildAntiHallucinationSystemRules,
  detectGroundingIntent,
  retrieveVerifiedSources,
  verifyAndSanitizeReplyUrls,
} from '@/lib/ai-grounding';
import { convertMarkdownTablesToLines } from '@/lib/anti-table-processor';
import {
  buildExamContextPrompt,
  buildVisionSystemPromptAddition,
  type ExamContextPayload,
} from '@/lib/exam-tutor-context';
import { DEFAULT_IMAGE_ONLY_PROMPT, normalizeImageList } from '@/lib/chat-attachments';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type IncomingChatMessage = {
  role: 'user' | 'assistant';
  content: string;
  images?: AiImageInput[];
};

const MAX_MESSAGES = 40;
const MAX_MESSAGE_LENGTH = 8000;

function isValidExamContext(value: unknown): value is ExamContextPayload {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  return typeof obj.examTitle === 'string' && typeof obj.showAnswersAfterSubmit === 'boolean';
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Dữ liệu JSON không hợp lệ.' }, { status: 400 });
  }

  // 1. Chuẩn hóa Input Payload linh hoạt (hỗ trợ cả text, images và examContext)
  const rawInput = body as {
    messages?: unknown;
    message?: unknown;
    history?: unknown;
    images?: unknown;
    examContext?: unknown;
    continueFrom?: unknown;
    stream?: unknown;
  } | null;

  const isStreamRequested =
    rawInput?.stream === true ||
    request.headers.get('accept')?.includes('text/event-stream');

  const continueFromText =
    typeof rawInput?.continueFrom === 'string' && rawInput.continueFrom.trim().length > 0
      ? rawInput.continueFrom.trim()
      : null;

  const rootImages = sanitizeImageAttachments(rawInput?.images);
  const examContext = isValidExamContext(rawInput?.examContext) ? rawInput.examContext : null;

  let rawList: unknown[] = [];

  if (Array.isArray(rawInput?.messages)) {
    rawList = rawInput.messages;
  } else if (
    (typeof rawInput?.message === 'string' && rawInput.message.trim()) ||
    rootImages.length > 0
  ) {
    const userText =
      typeof rawInput?.message === 'string' && rawInput.message.trim()
        ? rawInput.message.trim()
        : DEFAULT_IMAGE_ONLY_PROMPT;
    const latestEntry = {
      role: 'user',
      content: userText,
      ...(rootImages.length > 0 ? { images: rootImages } : {}),
    };
    if (Array.isArray(rawInput?.history)) {
      rawList = [...rawInput.history, latestEntry];
    } else {
      rawList = [latestEntry];
    }
  } else if (rootImages.length > 0) {
    rawList = [{ role: 'user', content: DEFAULT_IMAGE_ONLY_PROMPT, images: rootImages }];
  }

  if (rawList.length === 0 || rawList.length > MAX_MESSAGES) {
    return NextResponse.json(
      { error: 'Danh sách tin nhắn không hợp lệ hoặc vượt quá giới hạn.' },
      { status: 400 },
    );
  }

  const messages: IncomingChatMessage[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object' || !('role' in item)) continue;
    const rec = item as Record<string, unknown>;
    if (rec.role !== 'user' && rec.role !== 'assistant') continue;

    const itemImages = rec.role === 'user' ? sanitizeImageAttachments(rec.images) : [];
    const rawContent = typeof rec.content === 'string' ? rec.content.trim() : '';
    if (rawContent.length > MAX_MESSAGE_LENGTH) continue;

    const finalContent = rawContent || (itemImages.length > 0 ? DEFAULT_IMAGE_ONLY_PROMPT : '');
    if (!finalContent) continue;

    messages.push({
      role: rec.role,
      content: finalContent,
      ...(itemImages.length > 0 ? { images: itemImages } : {}),
    });
  }

  // Gom ảnh từ cả `body.images` lẫn `messages[last].images`, khử trùng và chuẩn hóa thành NormalizedImage[]
  if (rootImages.length > 0 && messages.length > 0) {
    const lastMsg = messages[messages.length - 1];
    if (lastMsg.role === 'user') {
      lastMsg.images = normalizeImageList([...(lastMsg.images || []), ...rootImages]);
    }
  }

  if (messages.length === 0) {
    return NextResponse.json(
      { error: 'Danh sách tin nhắn hợp lệ đang bị rỗng.' },
      { status: 400 },
    );
  }

  // 2. Xác thực người dùng & chặn tài khoản bị khóa (RBAC Guard)
  const { user: authUser, role: authRole, error: authError } = await getCurrentUser();
  if (authError === 'Tài khoản đã bị khóa.') {
    return NextResponse.json(
      { error: 'Tài khoản của bạn hiện đang bị khóa. Vui lòng liên hệ quản trị viên.' },
      { status: 403 },
    );
  }
  if (!authUser) {
    return NextResponse.json(
      { error: 'Vui lòng đăng nhập để sử dụng Gia sư AI.' },
      { status: 401 },
    );
  }

  const userRole: 'teacher' | 'admin' | 'student' =
    authRole === 'teacher' || authRole === 'admin' ? authRole : 'student';

  const isTeacher = userRole === 'teacher' || userRole === 'admin';

  // Làm sạch và chuẩn hóa lịch sử (tự cắt lời chào assistant ở đầu, chỉ giữ base64 ảnh cho lượt cuối, tối đa 8 tin / 8.000 ký tự)
  const sanitized = sanitizeChatHistory(messages);
  const requestHasImages = hasVisionImages(sanitized);
  const latestUserText =
    [...sanitized].reverse().find((m) => m.role === 'user')?.content || DEFAULT_IMAGE_ONLY_PROMPT;

  const examContextBlocks = examContext
    ? buildExamContextPrompt(examContext, latestUserText)
    : null;

  // TẦNG 1: Live Grounding đa nguồn mở chính thức & CSDL nội bộ (chỉ chạy khi cần tra cứu / nguồn thật)
  const grounding =
    !continueFromText && !requestHasImages
      ? await retrieveVerifiedSources(latestUserText, {
          userId: authUser.id,
          userRole,
        })
      : {
          intent: detectGroundingIntent(latestUserText),
          sources: [],
          promptBlock: '',
        };

  const targetTemperature = grounding.intent.recommendedTemperature;

  const systemPromptParts = [
    `Bạn là Gia sư AI thông minh và toàn năng trên nền tảng E-Learning Đại học Lạc Hồng (LHU).
Bạn hoạt động như một trợ lý AI chat đa năng thực thụ (tương tự Google Gemini / ChatGPT), trả lời tự nhiên, chính xác, thân thiện và hữu ích cho MỌI yêu cầu mà ${isTeacher ? 'giảng viên' : 'học sinh / sinh viên'} đưa ra:
- Học thuật & Chuyên môn: Toán, Lý, Hóa, Sinh, Sử, Địa, Văn, Tiếng Anh, Triết học, Kinh tế, Luật, Lập trình & CNTT, soạn giáo án, đề thi, rubric chấm điểm, giải bài tập từng bước.
- Đời sống & Sáng tạo tự do: Viết kịch bản thuyết trình, tóm tắt văn bản, dịch thuật, viết email/báo cáo, kỹ năng mềm, lên kế hoạch học tập, brainstorm ý tưởng.
- TUYỆT ĐỐI KHÔNG từ chối các câu hỏi ngoài sách giáo khoa, không gò ép người dùng vào môn học cố định. Luôn ghi nhớ trọn vẹn ngữ cảnh các tin nhắn trước đó để trả lời liền mạch.

QUY TẮC TRÌNH BÀY & TOÁN HỌC:
1. KHÔNG dùng bảng Markdown (| ... |, |---|---|) khi tạo câu hỏi, viết kịch bản, giải bài tập hay tóm tắt (CHỈ lập bảng khi người dùng gõ rõ cụm từ "lập bảng").
2. Trình bày từng dòng rõ ràng, thoáng mắt, có khoảng cách giữa các ý.
3. Bọc công thức toán học/khoa học bằng KaTeX chuẩn: dùng $...$ cho công thức trong dòng và $$...$$ cho công thức riêng một dòng. Tuyệt đối không dùng \\(...\\) hay \\[...\\].
4. Nếu người dùng yêu cầu tạo đề kiểm tra / câu hỏi có phân bổ điểm: áp dụng thang điểm 10 chuẩn Việt Nam và viết mỗi tiêu chí rubric gọn trên 1 dòng (**[Tên tiêu chí] ([X.X] điểm):** [Yêu cầu ngắn gọn]).
5. Nếu người dùng yêu cầu câu hỏi TỰ LUẬN: tuyệt đối không xuất phương án A, B, C, D; chỉ xuất 4 phương án A, B, C, D khi yêu cầu rõ TRẮC NGHIỆM.`,
    buildAntiHallucinationSystemRules(grounding.intent),
  ];

  if (examContextBlocks) {
    systemPromptParts.push(examContextBlocks.systemContextBlock);
  }
  if (requestHasImages) {
    systemPromptParts.push(buildVisionSystemPromptAddition());
  }

  const systemPrompt = systemPromptParts.join('\n\n');

  // Xử lý kịch bản: Người dùng bấm "▶ Tiếp tục viết phần còn lại" (continueFrom)
  if (continueFromText) {
    const contPrompt = buildContinuationPrompt(latestUserText, continueFromText);

    const contAiMessages: AiChatMessage[] = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: latestUserText },
      { role: 'assistant', content: continueFromText },
      { role: 'user', content: contPrompt },
    ];

    try {
      const contResult = await callAiChatCompletion({
        messages: contAiMessages,
        temperature: 0.15,
        max_tokens: 4096,
        requestTimeoutMs: 12000,
      });

      const merged = mergeContinuation(continueFromText, contResult.content);
      const cleanMerged = convertMarkdownTablesToLines(merged);
      const verifiedCont = await verifyAndSanitizeReplyUrls(cleanMerged);
      const isStillTruncated = isTextIncomplete(
        verifiedCont.sanitizedReply,
        contResult.finishReason,
        latestUserText,
      );

      return NextResponse.json({
        reply: verifiedCont.sanitizedReply,
        continuedPiece: convertMarkdownTablesToLines(contResult.content),
        modelUsed: contResult.modelUsed,
        isTruncated: isStillTruncated,
      });
    } catch (contErr) {
      console.warn('[Chat-AI Continue] Lỗi khi tiếp tục sinh:', contErr);
      return NextResponse.json(
        { error: 'Không thể tiếp tục sinh nội dung. Vui lòng bấm thử lại.' },
        { status: 500 },
      );
    }
  }

  const aiMessages: AiChatMessage[] = [
    { role: 'system', content: systemPrompt },
    ...sanitized.map((m, idx, arr): AiChatMessage => {
      const isLastUser = idx === arr.length - 1 && m.role === 'user';
      if (!isLastUser) {
        return { role: m.role, content: m.content };
      }

      let finalContent = m.content;
      if (examContextBlocks?.userFocusBlock) {
        finalContent = `${examContextBlocks.userFocusBlock}\n\nYÊU CẦU CỦA HỌC SINH: ${finalContent}`;
      } else if (/tự\s*luận/i.test(finalContent) && !requestHasImages) {
        finalContent = `${finalContent}\n\n[Lưu ý: Đây là yêu cầu TỰ LUẬN, tuyệt đối không xuất phương án A-B-C-D; dùng thang điểm 10 chuẩn và rubric 1 dòng.]`;
      }

      // Bơm trực tiếp danh sách nguồn thật Tầng 1 vào tin nhắn user cuối (đảm bảo 100% cổng AI đọc trọn vẹn, không bị cắt)
      if (grounding.promptBlock) {
        finalContent = `${grounding.promptBlock}\n\nYÊU CẦU CỦA NGƯỜI DÙNG:\n${finalContent}`;
      }

      if (grounding.intent.isMathOrCodeSelfCheck && !requestHasImages && !examContextBlocks) {
        finalContent = `${finalContent}\n\n[Lưu ý tự kiểm chứng: Giải từng bước rõ ràng, kiểm tra ngược lại đáp số/nghiệm trước khi kết luận; bọc công thức bằng $...$ hoặc $$...$$.]`;
      }

      return {
        role: 'user',
        content: finalContent,
        ...(m.images && m.images.length > 0 ? { images: m.images } : {}),
      };
    }),
  ];

  const requestTimeoutMs = requestHasImages ? 20000 : 15000;

  // 3. Xử lý Streaming (SSE) nếu client yêu cầu (nếu có yêu cầu tra cứu link/grounding thì ưu tiên chạy qua Tầng 3 URL Verifier trước khi stream)
  if (isStreamRequested && !requestHasImages && !grounding.intent.shouldGround) {
    try {
      const { stream } = await callAiChatStream({
        messages: aiMessages,
        temperature: targetTemperature,
        max_tokens: 4096,
        requestTimeoutMs,
      });

      const encoder = new TextEncoder();
      const readableStream = new ReadableStream({
        async start(controller) {
          try {
            for await (const chunk of stream) {
              const delta = chunk.choices?.[0]?.delta?.content || '';
              if (delta) {
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ text: delta })}\n\n`));
              }
            }
            controller.enqueue(encoder.encode('data: [DONE]\n\n'));
            controller.close();
          } catch (streamErr) {
            console.warn('[Chat-AI Stream] Lỗi khi truyền stream:', streamErr);
            controller.error(streamErr);
          }
        },
      });

      return new Response(readableStream, {
        headers: {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        },
      });
    } catch (streamInitErr) {
      console.warn('[Chat-AI Stream] Khởi tạo stream thất bại, fallback sang JSON:', streamInitErr);
    }
  }

  // 4. Xử lý Completion qua Multi-Provider Cascade + TẦNG 3 Live URL Verifier
  try {
    const result = await callAiChatCompletion({
      messages: aiMessages,
      temperature: targetTemperature,
      max_tokens: 4096,
      requestTimeoutMs,
    });

    if (result.content) {
      const noTableReply = convertMarkdownTablesToLines(result.content);
      const verified = await verifyAndSanitizeReplyUrls(noTableReply, {
        verifiedSources: grounding.sources,
        wantsLinks: grounding.intent.wantsLinks,
      });

      return NextResponse.json({
        reply: verified.sanitizedReply,
        modelUsed: result.modelUsed,
        isTruncated: result.isTruncated ?? false,
        verifiedLinksCount: verified.aliveUrls.length,
      });
    }
  } catch (aiErr) {
    if (aiErr instanceof AiVisionUnavailableError) {
      // Báo cờ `needsClientOcr: true` để Client tự động đọc chữ bằng Tesseract OCR (vie+eng) rồi gọi lại Text LLM
      return NextResponse.json({
        needsClientOcr: true,
        visionError: aiErr.message,
      });
    }
    if (aiErr instanceof AiRateLimitError) {
      return NextResponse.json(
        {
          error: aiErr.message,
          retryAfterSeconds: aiErr.retryAfterSeconds,
        },
        {
          status: 429,
          headers: { 'Retry-After': String(aiErr.retryAfterSeconds) },
        },
      );
    }
    if (requestHasImages) {
      console.error('[Chat-AI Vision] Cổng Vision AI lỗi bất ngờ, kích hoạt fallback OCR:', aiErr);
      return NextResponse.json({
        needsClientOcr: true,
        visionError: 'Chuyển sang nhận diện chữ (OCR) từ hình ảnh.',
      });
    }
    console.warn(
      '[Chat-AI] Tất cả các cổng AI trực tuyến (Gemini, Groq, Free Gateway) đều không khả dụng:',
      aiErr,
    );
  }

  return NextResponse.json(
    {
      error: 'Hiện không thể kết nối tới máy chủ AI. Vui lòng kiểm tra kết nối mạng và nhấn "Thử gửi lại".',
    },
    { status: 503 },
  );
}
