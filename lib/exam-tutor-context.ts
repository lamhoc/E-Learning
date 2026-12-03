/**
 * Module thuần (isomorphic) xây dựng khối ngữ cảnh bài thi (`examContext`)
 * và hướng dẫn Vision AI cho hệ thống Gia sư AI chữa đề / học tập.
 *
 * Bảo mật: Khi `showAnswersAfterSubmit === false`, tuyệt đối lược bỏ
 * `correctAnswer`, `isCorrect`, `explanation`, `sampleAnswer` khỏi prompt gửi LLM.
 */

export type ExamContextQuestion = {
  questionNumber: number;
  type: 'multiple_choice' | 'essay';
  content: string;
  options?: string[];
  studentAnswer: string;
  correctAnswer?: string | null;
  isCorrect?: boolean | null;
  explanation?: string | null;
  sampleAnswer?: string | null;
};

export type ExamContextPayload = {
  examTitle: string;
  subjectName?: string;
  showAnswersAfterSubmit: boolean;
  selectedQuestion?: ExamContextQuestion | null;
  wrongQuestions?: ExamContextQuestion[];
  allQuestionsSummary?: ExamContextQuestion[];
};

const MAX_QUESTION_TEXT_CHARS = 1200;
const MAX_OPTION_TEXT_CHARS = 260;
const MAX_SUMMARY_CHARS = 3200;

function cleanSnippet(value: string | null | undefined, maxLen: number): string {
  if (!value) return '';
  const cleaned = String(value).replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen)}...`;
}

/**
 * Nhận diện các số thứ tự câu hỏi mà học sinh nhắc đến trong tin nhắn
 * (VD: "[Hỏi Câu 2]", "giải câu 5 giúp mình", "câu 2 và câu 7", "C12").
 */
export function detectReferencedQuestionNumbers(message: string): number[] {
  if (!message) return [];
  const found = new Set<number>();

  // Dạng "Câu 2", "câu số 12", "Câu hỏi 3", "câu 2, 5, 7", "câu 2 và 4"
  const cauListRe = /(?:câu(?:\s*hỏi|\s*số)?)\s*(\d+(?:\s*(?:,|và|&|\+)\s*(?:câu\s*)?\d+)*)/gi;
  let match: RegExpExecArray | null;
  while ((match = cauListRe.exec(message)) !== null) {
    const nums = match[1].match(/\d+/g) || [];
    for (const raw of nums) {
      const n = parseInt(raw, 10);
      if (Number.isFinite(n) && n > 0 && n <= 300) {
        found.add(n);
      }
    }
  }

  // Dạng rút gọn "C2", "C12" đứng riêng
  const shortRe = /\bC(\d{1,3})\b/g;
  while ((match = shortRe.exec(message)) !== null) {
    const n = parseInt(match[1], 10);
    if (Number.isFinite(n) && n > 0 && n <= 300) {
      found.add(n);
    }
  }

  return Array.from(found);
}

function isAskingAllWrongQuestions(message: string): boolean {
  return /(?:toàn\s*bộ|tất\s*cả|các\s*câu|những\s*câu).*(?:sai|nhầm)|chữa\s*(?:hết|toàn\s*bộ|tất\s*cả)/i.test(
    message,
  );
}

/**
 * Định dạng chi tiết 1 câu hỏi làm block ngữ cảnh rõ ràng, dễ đọc cho mọi LLM.
 * Tuân thủ nghiêm ngặt chính sách `showAnswersAfterSubmit`.
 */
export function formatDetailedQuestionBlock(
  q: ExamContextQuestion,
  showAnswersAfterSubmit: boolean,
): string {
  const typeLabel = q.type === 'essay' ? 'Tự luận' : 'Trắc nghiệm';
  const lines: string[] = [
    `- Câu đang hỏi: Câu ${q.questionNumber} (${typeLabel})`,
    `- Nguyên văn đề bài: ${cleanSnippet(q.content, MAX_QUESTION_TEXT_CHARS) || '(Không có nội dung)'}`,
  ];

  if (q.type === 'multiple_choice' && Array.isArray(q.options) && q.options.length > 0) {
    const formattedOptions = q.options
      .map((opt) => cleanSnippet(opt, MAX_OPTION_TEXT_CHARS))
      .filter(Boolean)
      .join(' | ');
    if (formattedOptions) {
      lines.push(`- Các phương án: ${formattedOptions}`);
    }
  }

  lines.push(`- Bài làm của học sinh: ${cleanSnippet(q.studentAnswer, 600) || 'Bỏ trống'}`);

  if (showAnswersAfterSubmit) {
    const statusLabel =
      q.isCorrect === true
        ? 'Đúng'
        : q.isCorrect === false
          ? 'Sai'
          : 'Chưa xác định / Chờ chấm';
    const ansLabel =
      q.type === 'multiple_choice'
        ? q.correctAnswer || 'Chưa có khóa đáp án'
        : cleanSnippet(q.sampleAnswer || q.correctAnswer, 600) || 'Chưa có đáp án mẫu';
    lines.push(`- Đáp án đúng: ${ansLabel} | Trạng thái: ${statusLabel}`);
    if (q.explanation) {
      lines.push(`- Giải thích gốc: ${cleanSnippet(q.explanation, 600)}`);
    }
  } else {
    lines.push(
      '- Chính sách bảo mật: ĐÁP ÁN ĐANG KHÓA — chỉ hướng dẫn phương pháp, công thức và các bước tư duy, TUYỆT ĐỐI KHÔNG tiết lộ đáp án đúng (A/B/C/D hay kết quả cuối cùng).',
    );
  }

  return lines.join('\n');
}

/**
 * Xây dựng 2 khối ngữ cảnh tối ưu từ `examContext`:
 * 1. `userFocusBlock`: Đính kèm ngay đầu tin nhắn `user` cuối gửi LLM (đảm bảo mọi model, kể cả model nhỏ/Free Gateway, đều thấy ngay nguyên văn đề bài Câu X và KHÔNG BAO GIỜ hỏi ngược lại đề bài).
 * 2. `systemContextBlock`: Tiêm vào System Prompt kèm mục lục gọn các câu còn lại để hỗ trợ hỏi nối tiếp sang câu khác.
 */
export function buildExamContextPrompt(
  examContext: ExamContextPayload,
  userMessage: string,
): { systemContextBlock: string; userFocusBlock: string } {
  const showAnswers = Boolean(examContext.showAnswersAfterSubmit);
  const allList = examContext.allQuestionsSummary ?? [];
  const wrongList = examContext.wrongQuestions ?? [];

  const questionByNum = new Map<number, ExamContextQuestion>();
  for (const q of allList) questionByNum.set(q.questionNumber, q);
  for (const q of wrongList) questionByNum.set(q.questionNumber, q);
  if (examContext.selectedQuestion) {
    questionByNum.set(examContext.selectedQuestion.questionNumber, examContext.selectedQuestion);
  }

  const referencedNums = detectReferencedQuestionNumbers(userMessage);
  const focusQuestions: ExamContextQuestion[] = [];
  const addedNums = new Set<number>();

  const pushQuestion = (q: ExamContextQuestion | undefined | null) => {
    if (!q || addedNums.has(q.questionNumber)) return;
    addedNums.add(q.questionNumber);
    focusQuestions.push(q);
  };

  // 1. Ưu tiên câu đang được chọn trong Drawer hoặc các câu nhắc trực tiếp trong tin nhắn
  if (referencedNums.length > 0) {
    for (const num of referencedNums.slice(0, 6)) {
      pushQuestion(questionByNum.get(num));
    }
  }
  if (examContext.selectedQuestion) {
    pushQuestion(examContext.selectedQuestion);
  }

  // 2. Nếu học sinh yêu cầu chữa toàn bộ câu sai -> đưa danh sách câu sai chi tiết vào focus
  const wantsAllWrong = isAskingAllWrongQuestions(userMessage);
  if (wantsAllWrong && wrongList.length > 0) {
    for (const wq of wrongList.slice(0, 10)) {
      pushQuestion(wq);
    }
  } else if (focusQuestions.length === 0 && wrongList.length > 0) {
    // Dự phòng nếu chưa chọn câu cụ thể nhưng có câu sai: gắn tối đa 5 câu sai đầu tiên để AI nắm rõ
    for (const wq of wrongList.slice(0, 5)) {
      pushQuestion(wq);
    }
  } else if (focusQuestions.length === 0 && allList.length > 0) {
    for (const q of allList.slice(0, 5)) {
      pushQuestion(q);
    }
  }

  const headerLines = [
    '[NGỮ CẢNH BÀI THI ĐANG CHỮA - ĐÃ CÓ SẴN ĐỀ BÀI, TUYỆT ĐỐI KHÔNG HỎI LẠI ĐỀ]',
    `- Đề thi: ${examContext.examTitle || 'Bài thi'} | Môn: ${examContext.subjectName || 'Chung'}`,
  ];

  const focusDetailBlocks = focusQuestions.map((q) =>
    formatDetailedQuestionBlock(q, showAnswers),
  );

  const userFocusBlock =
    focusDetailBlocks.length > 0
      ? `${headerLines.join('\n')}\n${focusDetailBlocks.join('\n\n')}`
      : headerLines.join('\n');

  // Mục lục rút gọn các câu còn lại (chỉ đưa vào System Prompt, giới hạn độ dài chống phình token)
  const summaryLines: string[] = [];
  let usedChars = 0;
  for (const q of allList) {
    if (addedNums.has(q.questionNumber)) continue;
    const statusText = showAnswers
      ? q.isCorrect === true
        ? 'Đúng'
        : q.isCorrect === false
          ? `Sai (chọn: ${q.studentAnswer || 'Bỏ trống'}, đúng: ${q.correctAnswer || 'N/A'})`
          : `Bài làm: ${q.studentAnswer || 'Bỏ trống'}`
      : `Bài làm: ${q.studentAnswer || 'Bỏ trống'}`;
    const line = `• Câu ${q.questionNumber}: ${cleanSnippet(q.content, 110)} [${statusText}]`;
    if (usedChars + line.length > MAX_SUMMARY_CHARS) {
      summaryLines.push(`... (còn thêm các câu khác trong tổng ${allList.length} câu của bài thi)`);
      break;
    }
    summaryLines.push(line);
    usedChars += line.length + 1;
  }

  const strictRules = [
    'QUY TẮC BẮT BUỘC KHI CHỮA ĐỀ:',
    '1. TUYỆT ĐỐI KHÔNG bao giờ nói "Bạn hãy gửi đề Câu X", "Bạn vui lòng gửi lại nội dung câu hỏi" hay "Tôi chưa thấy đề bài" khi nguyên văn đề bài đã có sẵn trong khối [NGỮ CẢNH BÀI THI ĐANG CHỮA] bên dưới.',
    '2. Hãy lập tức đọc đúng nguyên văn đề bài và giải thích chi tiết từng bước câu hỏi đó (nếu học sinh bỏ trống thì hướng dẫn tư duy làm bài từ đầu một cách dễ hiểu).',
    showAnswers
      ? '3. Chỉ rõ đáp án đúng, phân tích lý do chọn đúng / lý do đáp án học sinh chọn bị sai và ghi nhớ công thức cốt lõi.'
      : '3. Đề thi đang KHÓA ĐÁP ÁN: TUYỆT ĐỐI không tiết lộ đáp án đúng trực tiếp (A/B/C/D hoặc đáp số cuối cùng); chỉ hướng dẫn phương pháp giải, công thức và tư duy.',
  ].join('\n');

  const systemParts = [strictRules, '', userFocusBlock];
  if (summaryLines.length > 0) {
    systemParts.push('', 'TÓM TẮT CÁC CÂU HỎI KHÁC TRONG LƯỢT THI:', summaryLines.join('\n'));
  }

  return {
    systemContextBlock: systemParts.join('\n'),
    userFocusBlock,
  };
}

/**
 * Hướng dẫn bổ sung vào System Prompt khi người dùng đính kèm hình ảnh (Vision AI).
 */
export function buildVisionSystemPromptAddition(): string {
  return `HƯỚNG DẪN PHÂN TÍCH HÌNH ẢNH (VISION AI):
- Hãy quan sát và đọc thật chính xác toàn bộ nội dung trong hình ảnh đính kèm: đề bài, công thức toán học/vật lý/hóa học, sơ đồ, đoạn mã nguồn (code) hoặc chữ viết tay trong vở.
- Nếu ảnh là bài giải / bài làm viết tay của học sinh: hãy đối chiếu từng bước làm trong ảnh, chỉ rõ **bước nào đúng**, **bước nào sai ở đâu và vì sao sai**, sau đó trình bày lại lời giải hoàn chỉnh từng dòng thật dễ hiểu.
- Nếu ảnh là đề bài hoặc đoạn code lỗi: trích xuất ngắn gọn nội dung chính rồi giải quyết / sửa lỗi chi tiết từng bước.
- Luôn định dạng mọi công thức bằng KaTeX chuẩn ($...$ trong dòng, $$...$$ riêng dòng) và TUYỆT ĐỐI KHÔNG xuất bảng Markdown (|...|).`;
}
