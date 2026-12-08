import { NextResponse } from 'next/server';
import {
  AiRateLimitError,
  AiVisionUnavailableError,
  callAiChatCompletion,
  sanitizeImageAttachments,
  type AiChatMessage,
} from '@/lib/ai-provider';
import {
  buildAntiHallucinationSystemRules,
  detectGroundingIntent,
  retrieveVerifiedSources,
  verifyAndSanitizeReplyUrls,
} from '@/lib/ai-grounding';
import { convertMarkdownTablesToLines } from '@/lib/anti-table-processor';
import { authorizeReleasedAttempt, ExamTutorError } from '@/lib/ai-exam-tutor';
import { getStudentAttemptReviewData, type AttemptReviewQuestion } from '@/lib/student-exam-review';
import { getRepo } from '@/lib/db/data-source';
import { AiTutorConversationSchema, AiTutorMessageSchema } from '@/lib/db/entities';
import {
  buildExamContextPrompt,
  buildVisionSystemPromptAddition,
  detectReferencedQuestionNumbers,
  type ExamContextPayload,
  type ExamContextQuestion,
} from '@/lib/exam-tutor-context';
import { buildOcrPromptMessage, DEFAULT_IMAGE_ONLY_PROMPT } from '@/lib/chat-attachments';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type TutorMessage = {
  id: string;
  sender: 'student' | 'assistant';
  content: string;
};

const MAX_MESSAGE_LENGTH = 2500;
const MAX_HISTORY_MESSAGES = 12;

function jsonError(message: string, status: number, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...(extra || {}) }, { status });
}

async function parseRequest(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ExamTutorError('Dữ liệu gửi lên không hợp lệ.', 400);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isUniqueConstraintError(err: unknown): boolean {
  const num =
    (err as { number?: number; driverError?: { number?: number } })?.number ??
    (err as { driverError?: { number?: number } })?.driverError?.number;
  return num === 2627 || num === 2601;
}

function mapReviewQuestionToContext(
  q: AttemptReviewQuestion,
  isAllowedViewAnswers: boolean,
): ExamContextQuestion {
  const options = q.options.map((opt) => `${opt.displayKey || opt.key}. ${opt.text}`);
  let studentAnswer = 'Bỏ trống';

  if (q.questionType === 'multiple_choice') {
    if (q.studentOption) {
      const matchedOpt = q.options.find((o) => o.key === q.studentOption);
      const labelKey = matchedOpt?.displayKey || q.studentOption;
      studentAnswer = matchedOpt ? `${labelKey}. ${matchedOpt.text}` : labelKey;
    }
  } else if (q.studentText && q.studentText.trim()) {
    studentAnswer = q.studentText.trim();
  }

  const base: ExamContextQuestion = {
    questionNumber: q.questionNumber,
    type: q.questionType,
    content: q.questionText,
    options: q.questionType === 'multiple_choice' ? options : undefined,
    studentAnswer,
  };

  if (isAllowedViewAnswers) {
    if (q.questionType === 'multiple_choice') {
      const matchedCorrect = q.correctOption
        ? q.options.find((o) => o.key === q.correctOption)
        : undefined;
      const correctLabel = matchedCorrect?.displayKey || q.correctOption;
      base.correctAnswer = matchedCorrect
        ? `${correctLabel}. ${matchedCorrect.text}`
        : correctLabel || null;
    } else {
      base.correctAnswer = q.modelAnswer || q.rubric || null;
      base.sampleAnswer = q.modelAnswer || null;
    }
    base.isCorrect = q.isCorrect ?? null;
    base.explanation = q.explanation || q.teacherFeedback || null;
  }

  return base;
}

export async function POST(request: Request) {
  try {
    const body = await parseRequest(request);
    if (
      !isRecord(body) ||
      typeof body.action !== 'string' ||
      typeof body.attemptId !== 'string' ||
      !/^[0-9a-f-]{36}$/i.test(body.attemptId)
    ) {
      throw new ExamTutorError('Yêu cầu không hợp lệ.', 400);
    }

    const { action, attemptId } = body;
    if (action !== 'initialize' && action !== 'send' && action !== 'reset') {
      throw new ExamTutorError('Thao tác không được hỗ trợ.', 400);
    }

    const { user, attempt, examTitle } = await authorizeReleasedAttempt(attemptId);
    const [convRepo, msgRepo] = await Promise.all([
      getRepo(AiTutorConversationSchema),
      getRepo(AiTutorMessageSchema),
    ]);

    if (action === 'reset') {
      const conversation = await convRepo.findOne({
        where: { attempt_id: attemptId, student_id: user.id },
      });
      if (conversation) {
        await msgRepo.delete({ conversation_id: conversation.id });
      }
      return NextResponse.json({
        ok: true,
        conversationId: conversation?.id ?? null,
        examId: attempt.exam_id,
      });
    }

    if (action === 'initialize') {
      let conversation = await convRepo.findOne({
        where: { attempt_id: attemptId, student_id: user.id },
      });

      if (!conversation) {
        try {
          conversation = await convRepo.save({
            attempt_id: attemptId,
            student_id: user.id,
            title: `Ôn tập: ${examTitle}`.slice(0, 120),
          });
        } catch (createErr) {
          if (isUniqueConstraintError(createErr)) {
            conversation = await convRepo.findOne({
              where: { attempt_id: attemptId, student_id: user.id },
            });
          } else {
            console.error('Failed to create AI tutor conversation:', createErr);
            throw new ExamTutorError('Không thể tạo cuộc hội thoại.', 500);
          }
        }
      }

      if (!conversation) {
        throw new ExamTutorError('Không thể mở cuộc hội thoại.', 500);
      }

      const [messages, reviewResult] = await Promise.all([
        msgRepo.find({
          where: { conversation_id: conversation.id },
          order: { created_at: 'ASC' },
          take: 50,
        }),
        getStudentAttemptReviewData(attemptId),
      ]);

      const reviewData = reviewResult.status === 'success' ? reviewResult.data : null;

      return NextResponse.json({
        conversationId: conversation.id,
        examId: attempt.exam_id,
        userId: user.id,
        examTitle: reviewData?.examTitle ?? examTitle,
        subjectName: reviewData?.subjectName ?? 'Môn học',
        messages: messages.map((m) => ({
          id: m.id,
          sender: m.sender,
          content: m.content,
        })) as TutorMessage[],
        showAnswers: reviewData?.showAnswers ?? false,
        questions: reviewData?.questions ?? [],
        stats: reviewData
          ? {
              totalQuestions: reviewData.totalQuestions,
              correctCount: reviewData.correctCount,
              incorrectCount: reviewData.incorrectCount,
              unansweredCount: reviewData.unansweredCount,
              totalScore: reviewData.totalScore,
            }
          : null,
      });
    }

    const validImages = sanitizeImageAttachments(body.images);
    const rawContent = typeof body.content === 'string' ? body.content.trim() : '';
    const ocrExtractedText =
      typeof body.ocrExtractedText === 'string' ? body.ocrExtractedText.trim().slice(0, 5000) : '';

    if (
      typeof body.conversationId !== 'string' ||
      !/^[0-9a-f-]{36}$/i.test(body.conversationId) ||
      (!rawContent && validImages.length === 0 && !ocrExtractedText) ||
      rawContent.length > MAX_MESSAGE_LENGTH
    ) {
      throw new ExamTutorError('Tin nhắn trống hoặc vượt quá 2.500 ký tự.', 400);
    }

    const userText = rawContent || DEFAULT_IMAGE_ONLY_PROMPT;

    const conversation = await convRepo.findOne({
      where: {
        id: body.conversationId,
        attempt_id: attemptId,
        student_id: user.id,
      },
    });

    if (!conversation) throw new ExamTutorError('Không tìm thấy cuộc hội thoại này.', 404);

    const [savedMessages, reviewResult] = await Promise.all([
      msgRepo.find({
        where: { conversation_id: conversation.id },
        order: { created_at: 'DESC' },
        take: MAX_HISTORY_MESSAGES,
      }),
      getStudentAttemptReviewData(attemptId),
    ]);

    const reviewData = reviewResult.status === 'success' ? reviewResult.data : null;
    const isAllowedViewAnswers = reviewData?.showAnswers ?? false;

    // Xây dựng `examContext` chính xác 100% từ dữ liệu Server DB (đảm bảo bảo mật tuyệt đối showAnswers)
    const allContextQuestions: ExamContextQuestion[] = (reviewData?.questions ?? []).map((q) =>
      mapReviewQuestionToContext(q, isAllowedViewAnswers),
    );
    const wrongContextQuestions = allContextQuestions.filter((q) => q.isCorrect === false);

    // Xác định số câu hỏi đang được chọn (từ client `selectedQuestionNumber`, `examContext.selectedQuestion`, hoặc trích xuất từ câu hỏi user)
    let targetQuestionNumber: number | null = null;
    if (typeof body.selectedQuestionNumber === 'number' && Number.isFinite(body.selectedQuestionNumber)) {
      targetQuestionNumber = body.selectedQuestionNumber;
    } else if (
      isRecord(body.examContext) &&
      isRecord(body.examContext.selectedQuestion) &&
      typeof body.examContext.selectedQuestion.questionNumber === 'number'
    ) {
      targetQuestionNumber = body.examContext.selectedQuestion.questionNumber;
    } else {
      const detected = detectReferencedQuestionNumbers(userText);
      if (detected.length > 0) {
        targetQuestionNumber = detected[0];
      }
    }

    const selectedContextQuestion =
      targetQuestionNumber !== null
        ? allContextQuestions.find((q) => q.questionNumber === targetQuestionNumber) ?? null
        : null;

    const serverExamContext: ExamContextPayload = {
      examTitle: reviewData?.examTitle ?? examTitle,
      subjectName: reviewData?.subjectName ?? 'Môn học',
      showAnswersAfterSubmit: isAllowedViewAnswers,
      selectedQuestion: selectedContextQuestion,
      wrongQuestions: wrongContextQuestions,
      allQuestionsSummary: allContextQuestions,
    };

    const { systemContextBlock, userFocusBlock } = buildExamContextPrompt(
      serverExamContext,
      userText,
    );

    // Lưu lịch sử sạch gọn của học sinh (chỉ insert SAU khi gọi AI thành công để không bị trùng khi fallback OCR)
    const persistedUserMessage = ocrExtractedText
      ? `${userText}\n[Nội dung ảnh OCR]: ${ocrExtractedText.slice(0, 800)}`
      : validImages.length > 0
        ? `${userText}\n[Người dùng đã gửi ${validImages.length} hình ảnh]`
        : userText;

    const systemPromptRules = isAllowedViewAnswers
      ? `Bạn là "Gia sư AI Chữa đề tận tâm" của Đại học Lạc Hồng.
Bài thi này CHO PHÉP xem đáp án.
Khi học sinh hỏi về một hoặc nhiều câu trong bài thi:
1. Đọc đúng nguyên văn đề bài đã được cung cấp sẵn trong khối [NGỮ CẢNH BÀI THI ĐANG CHỮA] bên dưới.
2. Chỉ rõ đáp án đúng là gì và phân tích vì sao phương án học sinh chọn bị sai hoặc chưa tối ưu (nếu học sinh bỏ trống, hãy hướng dẫn tư duy giải từ đầu).
3. Hướng dẫn từng bước giải chi tiết, rõ ràng, đưa ra công thức và phương pháp ghi nhớ.
4. QUY TẮC ĐỊNH DẠNG:
   - TUYỆT ĐỐI KHÔNG xuất bảng Markdown (|...|).
   - Trình bày chi tiết từng dòng, có khoảng cách giữa các ý.
   - Bọc công thức toán bằng KaTeX chuẩn: $...$ trong dòng và $$...$$ riêng dòng.`
      : `Bạn là "Gia sư AI Hướng dẫn Ôn tập" của Đại học Lạc Hồng.
QUY CHẾ BẢO MẬT PHÒNG THI ĐẶC BIỆT: Giảng viên ĐANG KHÓA ĐÁP ÁN của đề thi này để tránh lộ đề.
1. TUYỆT ĐỐI KHÔNG tiết lộ đáp án đúng trực tiếp (không nói đáp án là A, B, C hay D, không đưa ra kết quả số cuối cùng).
2. HÃY đọc đúng nguyên văn câu hỏi đã cung cấp sẵn trong khối [NGỮ CẢNH BÀI THI ĐANG CHỮA], sau đó hướng dẫn phương pháp giải, định lý, công thức liên quan và gợi ý tư duy để sinh viên tự tìm ra đáp án.
3. QUY TẮC ĐỊNH DẠNG:
   - TUYỆT ĐỐI KHÔNG xuất bảng Markdown (|...|).
   - Trình bày chi tiết từng dòng, có khoảng cách giữa các ý.
   - Bọc công thức toán bằng KaTeX chuẩn: $...$ trong dòng và $$...$$ riêng dòng.`;

    // TẦNG 1: Grounding nhẹ khi học sinh hỏi thêm nguồn/kiến thức mở rộng (không có ảnh)
    const examGrounding =
      validImages.length === 0 && !ocrExtractedText
        ? await retrieveVerifiedSources(userText, {
            userId: user.id,
            userRole: 'student',
          })
        : {
            intent: detectGroundingIntent(userText),
            sources: [],
            promptBlock: '',
          };

    const fullSystemPrompt = [
      systemPromptRules,
      buildAntiHallucinationSystemRules({
        ...examGrounding.intent,
        isMathOrCodeSelfCheck: true,
      }),
      systemContextBlock,
      ...(validImages.length > 0 || ocrExtractedText ? [buildVisionSystemPromptAddition()] : []),
    ].join('\n\n');

    // Gắn trực tiếp khối ngữ cảnh câu hỏi (và nguồn xác thực / văn bản OCR nếu có) ngay trước yêu cầu của học sinh
    const userPromptCore = ocrExtractedText
      ? buildOcrPromptMessage(ocrExtractedText, userText)
      : `YÊU CẦU CỦA HỌC SINH: ${userText}`;

    const enrichedLatestUserMessage = [
      userFocusBlock,
      ...(examGrounding.promptBlock ? [examGrounding.promptBlock] : []),
      userPromptCore,
    ].join('\n\n');

    const messages: AiChatMessage[] = [
      {
        role: 'system',
        content: fullSystemPrompt,
      },
      ...[...savedMessages].reverse().map((message): AiChatMessage => ({
        role: message.sender === 'assistant' ? 'assistant' : 'user',
        content: message.content,
      })),
      {
        role: 'user',
        content: enrichedLatestUserMessage,
        ...(validImages.length > 0 && !ocrExtractedText ? { images: validImages } : {}),
      },
    ];

    // Gọi AI ở temperature 0.15 + chạy TẦNG 3 Live URL Verifier trước khi lưu DB & phát stream
    let finalCleanReply = '';
    try {
      const completionRes = await callAiChatCompletion({
        temperature: 0.15,
        max_tokens: 4096,
        requestTimeoutMs: validImages.length > 0 && !ocrExtractedText ? 20000 : 15000,
        messages,
      });

      const noTable = convertMarkdownTablesToLines(completionRes.content || '');
      const verified = await verifyAndSanitizeReplyUrls(noTable, {
        verifiedSources: examGrounding.sources,
        wantsLinks: examGrounding.intent.wantsLinks,
      });
      finalCleanReply = verified.sanitizedReply.trim();
    } catch (error) {
      if (
        error instanceof AiVisionUnavailableError ||
        (validImages.length > 0 && !ocrExtractedText && !(error instanceof AiRateLimitError))
      ) {
        return NextResponse.json({
          needsClientOcr: true,
          visionError:
            error instanceof Error
              ? error.message
              : 'Chuyển sang nhận diện chữ từ hình ảnh (OCR).',
        });
      }
      if (error instanceof AiRateLimitError) {
        return jsonError(error.message, 429, { retryAfterSeconds: error.retryAfterSeconds });
      }
      console.error('Failed to get AI exam tutor response:', error);
      throw new ExamTutorError('Không thể kết nối gia sư AI. Vui lòng thử lại.', 502);
    }

    if (!finalCleanReply) {
      throw new ExamTutorError('Gia sư AI chưa tạo được câu trả lời.', 502);
    }

    await msgRepo.insert({
      conversation_id: conversation.id,
      sender: 'student',
      content: persistedUserMessage,
    });

    await msgRepo.insert({
      conversation_id: conversation.id,
      sender: 'assistant',
      content: finalCleanReply,
    });

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const chunks = finalCleanReply.split(/(\s+)/);
        for (const chunk of chunks) {
          if (chunk) controller.enqueue(encoder.encode(chunk));
        }
        controller.close();
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    if (error instanceof ExamTutorError) return jsonError(error.message, error.status);
    console.error('Student exam tutor request failed:', error);
    return jsonError('Đã xảy ra lỗi khi xử lý yêu cầu gia sư AI.', 500);
  }
}
