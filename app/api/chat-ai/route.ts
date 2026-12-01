import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth-cache';
import {
  AiRateLimitError,
  callAiChatCompletion,
  callAiChatStream,
  sanitizeChatHistory,
} from '@/lib/ai-provider';
import {
  buildContinuationPrompt,
  mergeContinuation,
  isTextIncomplete,
} from '@/lib/ai-continuation';
import { convertMarkdownTablesToLines } from '@/lib/anti-table-processor';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
};

const MAX_MESSAGES = 25;
const MAX_MESSAGE_LENGTH = 8000;

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Dữ liệu JSON không hợp lệ.' }, { status: 400 });
  }

  // 1. Chuẩn hóa Input Payload linh hoạt
  const rawInput = body as {
    messages?: unknown;
    message?: unknown;
    history?: unknown;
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

  let rawList: unknown[] = [];

  if (Array.isArray(rawInput?.messages)) {
    rawList = rawInput.messages;
  } else if (typeof rawInput?.message === 'string' && rawInput.message.trim()) {
    if (Array.isArray(rawInput?.history)) {
      rawList = [...rawInput.history, { role: 'user', content: rawInput.message }];
    } else {
      rawList = [{ role: 'user', content: rawInput.message }];
    }
  }

  if (rawList.length === 0 || rawList.length > MAX_MESSAGES) {
    return NextResponse.json(
      { error: 'Danh sách tin nhắn không hợp lệ hoặc vượt quá giới hạn.' },
      { status: 400 }
    );
  }

  const messages: ChatMessage[] = [];
  for (const item of rawList) {
    if (
      !item ||
      typeof item !== 'object' ||
      !('role' in item) ||
      !('content' in item) ||
      (item.role !== 'user' && item.role !== 'assistant') ||
      typeof item.content !== 'string' ||
      item.content.trim().length === 0 ||
      item.content.length > MAX_MESSAGE_LENGTH
    ) {
      continue;
    }
    messages.push({ role: item.role, content: item.content.trim() });
  }

  if (messages.length === 0) {
    return NextResponse.json(
      { error: 'Danh sách tin nhắn hợp lệ đang bị rỗng.' },
      { status: 400 }
    );
  }

  // 2. Xác thực người dùng & chặn tài khoản bị khóa (RBAC Guard)
  const { user: authUser, role: authRole, error: authError } = await getCurrentUser();
  if (authError === 'Tài khoản đã bị khóa.') {
    return NextResponse.json(
      { error: 'Tài khoản của bạn hiện đang bị khóa. Vui lòng liên hệ quản trị viên.' },
      { status: 403 }
    );
  }
  if (!authUser) {
    return NextResponse.json(
      { error: 'Vui lòng đăng nhập để sử dụng Gia sư AI.' },
      { status: 401 }
    );
  }

  const userRole: 'teacher' | 'admin' | 'student' =
    authRole === 'teacher' || authRole === 'admin' ? authRole : 'student';

  const isTeacher = userRole === 'teacher' || userRole === 'admin';

  const systemPrompt = `Bạn là Gia sư AI thông minh và toàn năng trên nền tảng E-Learning Đại học Lạc Hồng (LHU).
Bạn hoạt động như một trợ lý AI chat đa năng thực thụ (tương tự Google Gemini / ChatGPT), trả lời tự nhiên, chính xác, thân thiện và hữu ích cho MỌI yêu cầu mà ${isTeacher ? 'giảng viên' : 'học sinh / sinh viên'} đưa ra:
- Học thuật & Chuyên môn: Toán, Lý, Hóa, Sinh, Sử, Địa, Văn, Tiếng Anh, Kinh tế, Luật, Lập trình & CNTT, soạn giáo án, đề thi, rubric chấm điểm, giải bài tập từng bước.
- Đời sống & Sáng tạo tự do: Viết kịch bản thuyết trình (kể cả về môi trường, công nghệ, văn hóa, trò chơi giải trí / game như Pet Simulator 99, Minecraft...), tóm tắt văn bản, dịch thuật, viết email/báo cáo, kỹ năng mềm, lên kế hoạch học tập, brainstorm ý tưởng.
- TUYỆT ĐỐI KHÔNG từ chối các câu hỏi ngoài sách giáo khoa, không gò ép người dùng vào môn học cố định. Luôn ghi nhớ trọn vẹn ngữ cảnh các tin nhắn trước đó để trả lời liền mạch (ví dụ khi người dùng hỏi tóm tắt lại nội dung ở lượt trước).

QUY TẮC TRÌNH BÀY & TOÁN HỌC:
1. KHÔNG dùng bảng Markdown (| ... |, |---|---|) khi tạo câu hỏi, viết kịch bản, giải bài tập hay tóm tắt (CHỈ lập bảng khi người dùng gõ rõ cụm từ "lập bảng").
2. Trình bày từng dòng rõ ràng, thoáng mắt, có khoảng cách giữa các ý.
3. Bọc công thức toán học/khoa học bằng KaTeX chuẩn: dùng $...$ cho công thức trong dòng và $$...$$ cho công thức riêng một dòng. Tuyệt đối không dùng \\(...\\) hay \\[...\\].
4. Nếu người dùng yêu cầu tạo đề kiểm tra / câu hỏi có phân bổ điểm: áp dụng thang điểm 10 chuẩn Việt Nam và viết mỗi tiêu chí rubric gọn trên 1 dòng (**[Tên tiêu chí] ([X.X] điểm):** [Yêu cầu ngắn gọn]).
5. Nếu người dùng yêu cầu câu hỏi TỰ LUẬN: tuyệt đối không xuất phương án A, B, C, D; chỉ xuất 4 phương án A, B, C, D khi yêu cầu rõ TRẮC NGHIỆM.`;

  // Làm sạch và chuẩn hóa lịch sử (tự cắt lời chào assistant ở đầu, tối đa 8 tin / 8.000 ký tự)
  const sanitized = sanitizeChatHistory(messages);

  // Xử lý kịch bản: Người dùng bấm "▶ Tiếp tục viết phần còn lại" (continueFrom)
  if (continueFromText) {
    const latestUserPrompt =
      [...sanitized].reverse().find((m) => m.role === 'user')?.content || 'Hãy hoàn thành tiếp phần còn lại.';
    const contPrompt = buildContinuationPrompt(latestUserPrompt, continueFromText);

    const contAiMessages = [
      { role: 'system' as const, content: systemPrompt },
      { role: 'user' as const, content: latestUserPrompt },
      { role: 'assistant' as const, content: continueFromText },
      { role: 'user' as const, content: contPrompt },
    ];

    try {
      const contResult = await callAiChatCompletion({
        messages: contAiMessages,
        temperature: 0.3,
        max_tokens: 4096,
        requestTimeoutMs: 10000,
      });

      const merged = mergeContinuation(continueFromText, contResult.content);
      const cleanMerged = convertMarkdownTablesToLines(merged);
      const isStillTruncated = isTextIncomplete(cleanMerged, contResult.finishReason, latestUserPrompt);

      return NextResponse.json({
        reply: cleanMerged,
        continuedPiece: convertMarkdownTablesToLines(contResult.content),
        modelUsed: contResult.modelUsed,
        isTruncated: isStillTruncated,
      });
    } catch (contErr) {
      console.warn('[Chat-AI Continue] Lỗi khi tiếp tục sinh:', contErr);
      return NextResponse.json(
        { error: 'Không thể tiếp tục sinh nội dung. Vui lòng bấm thử lại.' },
        { status: 500 }
      );
    }
  }

  const aiMessages = [
    { role: 'system' as const, content: systemPrompt },
    ...sanitized.map((m, idx, arr) => {
      // Chỉ gắn lời nhắc nhẹ khi người dùng yêu cầu rõ Tự luận để tránh làm nhiễu các câu hỏi tự do
      if (idx === arr.length - 1 && m.role === 'user' && /tự\s*luận/i.test(m.content)) {
        return {
          role: 'user' as const,
          content: `${m.content}\n\n[Lưu ý: Đây là yêu cầu TỰ LUẬN, tuyệt đối không xuất phương án A-B-C-D; dùng thang điểm 10 chuẩn và rubric 1 dòng.]`,
        };
      }
      return {
        role: m.role,
        content: m.content,
      };
    }),
  ];

  // 3. Xử lý Streaming (SSE) nếu client yêu cầu
  if (isStreamRequested) {
    try {
      const { stream } = await callAiChatStream({
        messages: aiMessages,
        temperature: 0.35,
        max_tokens: 4096,
        requestTimeoutMs: 10000,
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
      // Fallback xuống JSON bên dưới
    }
  }

  // 4. Xử lý Completion qua Multi-Provider Cascade + Server-Side Auto-Continuation
  try {
    const result = await callAiChatCompletion({
      messages: aiMessages,
      temperature: 0.35,
      max_tokens: 4096,
      requestTimeoutMs: 10000,
    });

    if (result.content) {
      // Áp dụng bộ lọc Anti-Table Post-Processor để chặn 100% bảng bị lọt ra
      const cleanReply = convertMarkdownTablesToLines(result.content);
      return NextResponse.json({
        reply: cleanReply,
        modelUsed: result.modelUsed,
        isTruncated: result.isTruncated ?? false,
      });
    }
  } catch (aiErr) {
    if (aiErr instanceof AiRateLimitError) {
      return NextResponse.json(
        {
          error: aiErr.message,
          retryAfterSeconds: aiErr.retryAfterSeconds,
        },
        {
          status: 429,
          headers: { 'Retry-After': String(aiErr.retryAfterSeconds) },
        }
      );
    }
    console.warn('[Chat-AI] Tất cả các cổng AI trực tuyến (Gemini, Groq, Free Gateway) đều không khả dụng:', aiErr);
  }

  // Nếu tất cả kết nối mạng đều ngắt hoàn toàn: Thông báo lỗi thân thiện để người dùng thử lại
  return NextResponse.json(
    {
      error: 'Hiện không thể kết nối tới máy chủ AI. Vui lòng kiểm tra kết nối mạng và nhấn "Thử gửi lại".',
    },
    { status: 503 }
  );
}
