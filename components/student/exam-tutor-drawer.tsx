'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Layers,
  LoaderCircle,
  MessageCircleQuestion,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { MathText } from '@/components/ui/math-text';
import { stripLeadingQuestionPrefix } from '@/lib/math-utils';
import { ChatMessageRenderer } from '@/components/chat/ChatMessageRenderer';
import { ChatComposer } from '@/components/chat/ChatComposer';
import { ImageLightboxModal } from '@/components/chat/ImageLightboxModal';
import {
  DEFAULT_IMAGE_ONLY_PROMPT,
  toApiImagePayloads,
  type ChatImageAttachment,
} from '@/lib/chat-attachments';
import { extractTextFromImagesClient } from '@/lib/client-ocr';
import {
  clearChatHistory,
  loadChatHistory,
  saveChatHistory,
  type PersistedChatMessage,
} from '@/lib/chat-history-storage';
import type { ExamContextPayload, ExamContextQuestion } from '@/lib/exam-tutor-context';
import type { AttemptReviewQuestion } from '@/lib/student-exam-review';

type TutorMessage = {
  id: string;
  sender: 'student' | 'assistant';
  content: string;
  images?: ChatImageAttachment[];
};

type ExamTutorDrawerProps = {
  attemptId: string;
  examId?: string;
  examTitle: string;
  attemptNo: number;
  variant?: 'button' | 'banner';
  isOpenControlled?: boolean;
  onOpenChange?: (open: boolean) => void;
  initialQuestionNumber?: number | null;
};

function toPersistedDrawerMessages(list: TutorMessage[]): PersistedChatMessage[] {
  return list
    .filter((m) => m.content.trim().length > 0 || (Array.isArray(m.images) && m.images.length > 0))
    .map((m) => ({
      id: m.id,
      role: m.sender === 'assistant' ? 'assistant' : 'user',
      content: m.content,
      ...(m.images && m.images.length > 0 ? { images: m.images } : {}),
    }));
}

function fromPersistedDrawerMessages(list: PersistedChatMessage[]): TutorMessage[] {
  return list.map((m) => ({
    id: m.id,
    sender: m.role === 'assistant' ? 'assistant' : 'student',
    content: m.content,
    ...(m.images && m.images.length > 0 ? { images: m.images } : {}),
  }));
}

function toExamContextQuestion(
  q: AttemptReviewQuestion,
  showAnswers: boolean,
): ExamContextQuestion {
  const options = q.options.map((opt) => `${opt.displayKey || opt.key}. ${opt.text}`);
  let studentAnswer = 'Bỏ trống';
  if (q.questionType === 'multiple_choice') {
    if (q.studentOption) {
      const matched = q.options.find((o) => o.key === q.studentOption);
      const label = matched?.displayKey || q.studentOption;
      studentAnswer = matched ? `${label}. ${matched.text}` : label;
    }
  } else if (q.studentText?.trim()) {
    studentAnswer = q.studentText.trim();
  }

  const base: ExamContextQuestion = {
    questionNumber: q.questionNumber,
    type: q.questionType,
    content: q.questionText,
    options: q.questionType === 'multiple_choice' ? options : undefined,
    studentAnswer,
  };

  if (showAnswers) {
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

export function ExamTutorDrawer({
  attemptId,
  examId,
  examTitle,
  attemptNo,
  variant = 'button',
  isOpenControlled,
  onOpenChange,
  initialQuestionNumber = null,
}: ExamTutorDrawerProps) {
  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const isControlled = typeof isOpenControlled === 'boolean';
  const isOpen = isControlled ? isOpenControlled : internalIsOpen;

  const setIsOpen = (nextOpen: boolean) => {
    if (!isControlled) {
      setInternalIsOpen(nextOpen);
    }
    onOpenChange?.(nextOpen);
  };

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [subjectName, setSubjectName] = useState<string>('Môn học');
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [questions, setQuestions] = useState<AttemptReviewQuestion[]>([]);
  const [showAnswers, setShowAnswers] = useState<boolean>(false);
  const [selectedQuestion, setSelectedQuestion] = useState<AttemptReviewQuestion | null>(null);
  const [isQuestionsCollapsed, setIsQuestionsCollapsed] = useState(false);
  const [questionFilter, setQuestionFilter] = useState<'all' | 'incorrect'>('all');

  const [draft, setDraft] = useState('');
  const [images, setImages] = useState<ChatImageAttachment[]>([]);
  const [lightboxImage, setLightboxImage] = useState<{ dataUrl: string; name?: string } | null>(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [loadingStatusText, setLoadingStatusText] = useState(
    'Gia sư AI đang phân tích và soạn lời giải...',
  );
  const [error, setError] = useState('');
  const [failedPayload, setFailedPayload] = useState<{
    text: string;
    images: ChatImageAttachment[];
    question: AttemptReviewQuestion | null;
  } | null>(null);
  const [retryAtMs, setRetryAtMs] = useState<number | null>(null);
  const [countdownNowMs, setCountdownNowMs] = useState<number>(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const hasActiveCooldown = Boolean(retryAtMs && retryAtMs > countdownNowMs);
  useEffect(() => {
    if (!hasActiveCooldown) return;
    const interval = window.setInterval(() => {
      setCountdownNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [hasActiveCooldown]);

  const messageEndRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const sessionEpochRef = useRef(0);
  const userIdentifierRef = useRef<string>('');
  const resolvedExamIdRef = useRef<string>(examId || '');

  function getDrawerScope(): string {
    const eid = resolvedExamIdRef.current || examId || 'exam';
    return `exam_tutor_${eid}_${attemptId}`;
  }

  function persistDrawerMessages(nextList: TutorMessage[]) {
    const uid = userIdentifierRef.current;
    if (!uid) return;
    const clean = toPersistedDrawerMessages(nextList);
    if (clean.length === 0) return;
    void saveChatHistory(uid, getDrawerScope(), clean);
  }

  // Dọn dẹp AbortController khi unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  // Tự động cuộn mượt xuống tin nhắn mới nhất
  useEffect(() => {
    if (!isOpen) return;
    messageEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [isOpen, messages, isSending, isQuestionsCollapsed]);

  // Đóng Drawer bằng phím Escape (trừ khi Lightbox đang mở hoặc đang gửi)
  useEffect(() => {
    if (!isOpen || lightboxImage) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSending) setIsOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSending, lightboxImage]);

  // Nạp lịch sử hội thoại & danh sách câu hỏi bài thi
  async function openTutor() {
    setIsOpen(true);
    setError('');
    if (isLoadingHistory) return;
    if (conversationId) {
      // Đồng bộ lại lịch sử cục bộ nếu ngăn kéo khác cùng attempt vừa gửi hoặc xóa đoạn chat
      const uid = userIdentifierRef.current;
      if (uid) {
        const latestLocal = await loadChatHistory(uid, getDrawerScope());
        setMessages(fromPersistedDrawerMessages(latestLocal));
      }
      return;
    }

    const openEpoch = sessionEpochRef.current;
    setIsLoadingHistory(true);
    try {
      const response = await fetch('/api/student/exam-tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'initialize', attemptId }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || 'Không thể mở gia sư AI.');
      }

      if (sessionEpochRef.current !== openEpoch) return;

      if (typeof payload.examId === 'string' && payload.examId.trim()) {
        resolvedExamIdRef.current = payload.examId.trim();
      }
      if (typeof payload.userId === 'string' && payload.userId.trim()) {
        userIdentifierRef.current = payload.userId.trim();
      }

      setConversationId(payload.conversationId);
      if (typeof payload.subjectName === 'string' && payload.subjectName.trim()) {
        setSubjectName(payload.subjectName);
      }

      const serverMessages: TutorMessage[] = Array.isArray(payload.messages) ? payload.messages : [];
      const uid = userIdentifierRef.current;
      const scope = getDrawerScope();
      const localPersisted = uid ? await loadChatHistory(uid, scope) : [];
      const localMessages = fromPersistedDrawerMessages(localPersisted);

      if (sessionEpochRef.current !== openEpoch) return;

      // Đồng bộ server DB + ảnh thumbnail lưu bền vững phía Client (IndexedDB/localStorage)
      let hydratedMessages: TutorMessage[] = [];
      if (serverMessages.length > 0) {
        const localStudentWithImages = localMessages.filter(
          (m) => m.sender === 'student' && Array.isArray(m.images) && m.images.length > 0,
        );
        hydratedMessages = serverMessages.map((sm) => {
          if (sm.sender !== 'student' || localStudentWithImages.length === 0) return sm;
          const cleanServerHead = sm.content.split('\n[')[0].trim();
          const matchedLocal = localStudentWithImages.find(
            (lm) => lm.content.trim() === cleanServerHead || sm.content.startsWith(lm.content.trim()),
          );
          return matchedLocal?.images ? { ...sm, images: matchedLocal.images } : sm;
        });
        if (uid) {
          void saveChatHistory(uid, scope, toPersistedDrawerMessages(hydratedMessages));
        }
      } else if (localMessages.length > 0) {
        // Nếu DB trống nhưng client còn bản lưu cũ chưa đồng bộ -> xóa cache cũ để nhất quán
        if (uid) {
          void clearChatHistory(uid, scope);
        }
        hydratedMessages = [];
      }

      setMessages(hydratedMessages);
      const loadedQuestions: AttemptReviewQuestion[] = payload.questions ?? [];
      setQuestions(loadedQuestions);
      const isAllowed = Boolean(payload.showAnswers);
      setShowAnswers(isAllowed);

      // Nếu đã có sẵn nhiều tin nhắn hội thoại cũ và không truyền câu cụ thể -> thu gọn danh sách để đọc rộng
      if (hydratedMessages.length > 0 && !initialQuestionNumber) {
        setIsQuestionsCollapsed(true);
      }

      // Nếu có câu làm sai và được xem đáp án, mặc định chọn tab lọc câu sai
      const hasIncorrect = loadedQuestions.some((q) => q.isCorrect === false);
      if (hasIncorrect && isAllowed) {
        setQuestionFilter('incorrect');
      }

      // Nếu có initialQuestionNumber được truyền vào, chọn ngay câu đó
      if (initialQuestionNumber) {
        const found = loadedQuestions.find((q) => q.questionNumber === initialQuestionNumber);
        if (found) setSelectedQuestion(found);
      }
    } catch (err) {
      if (sessionEpochRef.current === openEpoch) {
        setError(err instanceof Error ? err.message : 'Không thể mở gia sư AI.');
      }
    } finally {
      if (sessionEpochRef.current === openEpoch) {
        setIsLoadingHistory(false);
      }
    }
  }

  // Tự động load khi isOpen được bật từ bên ngoài (controlled)
  useEffect(() => {
    if (isOpen && !conversationId && !isLoadingHistory) {
      void openTutor();
    }
  }, [isOpen]);

  // Đồng bộ initialQuestionNumber nếu thay đổi
  useEffect(() => {
    if (initialQuestionNumber && questions.length > 0) {
      const found = questions.find((q) => q.questionNumber === initialQuestionNumber);
      if (found) {
        setSelectedQuestion(found);
        setIsQuestionsCollapsed(false);
      }
    }
  }, [initialQuestionNumber, questions]);

  const incorrectQuestions = useMemo(() => {
    return questions.filter((q) => q.isCorrect === false);
  }, [questions]);

  const displayedQuestions = useMemo(() => {
    if (questionFilter === 'incorrect' && showAnswers) {
      return questions.filter((q) => q.isCorrect === false);
    }
    return questions;
  }, [questions, questionFilter, showAnswers]);

  function buildExamContextPayload(targetQuestion: AttemptReviewQuestion | null): ExamContextPayload {
    return {
      examTitle,
      subjectName,
      showAnswersAfterSubmit: showAnswers,
      selectedQuestion: targetQuestion ? toExamContextQuestion(targetQuestion, showAnswers) : null,
      wrongQuestions: incorrectQuestions.map((q) => toExamContextQuestion(q, showAnswers)),
      allQuestionsSummary: questions.map((q) => toExamContextQuestion(q, showAnswers)),
    };
  }

  // Gửi tin nhắn (kèm examContext đầy đủ & ảnh đính kèm nếu có) tới AI
  async function sendMessage(
    textToSend: string,
    attachedImages: ChatImageAttachment[] = [],
    overrideQuestion?: AttemptReviewQuestion | null,
  ) {
    const rawText = textToSend.trim();
    const hasImages = attachedImages.length > 0;
    if ((!rawText && !hasImages) || !conversationId || isSending || rawText.length > 2500) return;

    const content = rawText || DEFAULT_IMAGE_ONLY_PROMPT;
    const activeQuestion =
      overrideQuestion !== undefined ? overrideQuestion : selectedQuestion;

    // Tự động thu gọn danh sách câu hỏi ngay khi gửi để mở rộng tối đa không gian đọc câu trả lời
    setIsQuestionsCollapsed(true);

    const currentEpoch = sessionEpochRef.current;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const isStale = () => sessionEpochRef.current !== currentEpoch || controller.signal.aborted;

    const pendingId = `pending-${Date.now()}`;
    const studentMessage: TutorMessage = {
      id: pendingId,
      sender: 'student',
      content,
      ...(hasImages ? { images: attachedImages } : {}),
    };
    setMessages((current) => {
      const next = [...current, studentMessage];
      persistDrawerMessages(next);
      return next;
    });
    setDraft('');
    setImages([]);
    setError('');
    setFailedPayload(null);
    setRetryAtMs(null);
    setLoadingStatusText(
      hasImages
        ? 'Gia sư AI đang phân tích hình ảnh...'
        : 'Gia sư AI đang phân tích và soạn lời giải...',
    );
    setIsSending(true);

    try {
      const requestBodyBase = {
        action: 'send',
        attemptId,
        conversationId,
        content,
        selectedQuestionNumber: activeQuestion?.questionNumber ?? null,
        examContext: buildExamContextPayload(activeQuestion ?? null),
      };

      const response = await fetch('/api/student/exam-tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          ...requestBodyBase,
          ...(hasImages ? { images: toApiImagePayloads(attachedImages) } : {}),
        }),
      });

      if (isStale()) return;

      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as {
          error?: string;
          retryAfterSeconds?: number;
        };
        if (typeof payload.retryAfterSeconds === 'number' && payload.retryAfterSeconds > 0) {
          setRetryAtMs(Date.now() + payload.retryAfterSeconds * 1000);
          setCountdownNowMs(Date.now());
        }
        throw new Error(payload.error || 'Không thể gửi câu hỏi.');
      }

      let activeResponse = response;
      const contentType = (response.headers.get('content-type') || '').toLowerCase();

      // Tầng dự phòng OCR (Tesseract.js vie+eng) khi các cổng Vision trực tiếp tạm ngưng/hết hạn mức
      if (contentType.includes('application/json')) {
        const jsonPayload = (await response.json().catch(() => ({}))) as {
          needsClientOcr?: boolean;
          visionError?: string;
          error?: string;
        };

        if (isStale()) return;

        if (jsonPayload.needsClientOcr && hasImages) {
          setLoadingStatusText('Đang đọc chữ từ hình ảnh (5%)...');
          const ocrResult = await extractTextFromImagesClient(
            attachedImages,
            (_pct, statusText) => {
              if (!isStale()) setLoadingStatusText(statusText);
            },
          );

          if (isStale()) return;

          const extractedText = ocrResult.text.trim();
          if (extractedText.length < 3) {
            throw new Error(
              'Không thể đọc rõ chữ trong hình ảnh (ảnh có thể bị mờ hoặc không có văn bản). Bạn hãy chụp rõ nét hơn, gõ thêm nội dung hoặc bấm Thử gửi lại.',
            );
          }

          setLoadingStatusText('Gia sư AI đang giải bài từ nội dung ảnh...');
          const ocrResponse = await fetch('/api/student/exam-tutor', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              ...requestBodyBase,
              ocrExtractedText: extractedText,
            }),
          });

          if (isStale()) return;

          if (!ocrResponse.ok) {
            const errPayload = (await ocrResponse.json().catch(() => ({}))) as {
              error?: string;
              retryAfterSeconds?: number;
            };
            if (
              typeof errPayload.retryAfterSeconds === 'number' &&
              errPayload.retryAfterSeconds > 0
            ) {
              setRetryAtMs(Date.now() + errPayload.retryAfterSeconds * 1000);
              setCountdownNowMs(Date.now());
            }
            throw new Error(errPayload.error || 'Không thể kết nối gia sư AI.');
          }

          activeResponse = ocrResponse;
        } else if (jsonPayload.error) {
          throw new Error(jsonPayload.error);
        }
      }

      if (!activeResponse.body) {
        throw new Error('Trình duyệt không hỗ trợ nhận phản hồi streaming.');
      }

      const reader = activeResponse.body.getReader();
      const decoder = new TextDecoder();
      let reply = '';

      setMessages((current) => [
        ...current,
        { id: `assistant-${pendingId}`, sender: 'assistant', content: '' },
      ]);

      while (true) {
        const { done, value } = await reader.read();
        if (isStale()) {
          void reader.cancel().catch(() => {});
          return;
        }
        if (done) break;
        reply += decoder.decode(value, { stream: true });
        setMessages((current) =>
          current.map((message) =>
            message.id === `assistant-${pendingId}` ? { ...message, content: reply } : message,
          ),
        );
      }

      if (isStale()) return;

      reply += decoder.decode();
      setMessages((current) => {
        const updated = current.map((message) =>
          message.id === `assistant-${pendingId}` ? { ...message, content: reply } : message,
        );
        persistDrawerMessages(updated);
        return updated;
      });
    } catch (err) {
      if (isStale() || (err instanceof DOMException && err.name === 'AbortError')) {
        return;
      }
      setMessages((current) => {
        const rolledBack = current.filter(
          (message) =>
            message.id !== pendingId && message.id !== `assistant-${pendingId}`,
        );
        if (rolledBack.length > 0) {
          persistDrawerMessages(rolledBack);
        } else if (userIdentifierRef.current) {
          void clearChatHistory(userIdentifierRef.current, getDrawerScope());
        }
        return rolledBack;
      });
      setFailedPayload({
        text: rawText,
        images: attachedImages,
        question: activeQuestion ?? null,
      });
      if (hasImages) {
        setImages(attachedImages);
      }
      if (rawText) {
        setDraft(rawText);
      }
      const message = err instanceof Error ? err.message : 'Gia sư AI gặp lỗi khi trả lời.';
      setError(message);
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      if (sessionEpochRef.current === currentEpoch) {
        setIsSending(false);
        setLoadingStatusText('Gia sư AI đang phân tích và soạn lời giải...');
      }
    }
  }

  async function handleStartNewChat() {
    // Hủy lập tức mọi request AI đang stream dở để tin cũ không bao giờ đè lên đoạn chat mới
    sessionEpochRef.current += 1;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    setIsSending(false);
    setLoadingStatusText('Gia sư AI đang phân tích và soạn lời giải...');
    setMessages([]);
    setDraft('');
    setImages([]);
    setError('');
    setFailedPayload(null);
    setRetryAtMs(null);
    setSelectedQuestion(null);
    setIsQuestionsCollapsed(false);
    setCopiedId(null);

    const uid = userIdentifierRef.current;
    if (uid) {
      await clearChatHistory(uid, getDrawerScope());
    }

    // Xóa đồng bộ lịch sử trong SQL Server để F5 tuyệt đối không hồi sinh đoạn chat cũ
    try {
      await fetch('/api/student/exam-tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset', attemptId }),
      });
    } catch {
      // Nếu mất mạng vẫn đảm bảo local đã xóa sạch
    }
  }

  function handleRetryFailedMessage() {
    if (!failedPayload || isSending) return;
    const retryTarget = failedPayload;
    setError('');
    setFailedPayload(null);
    setRetryAtMs(null);
    void sendMessage(retryTarget.text, retryTarget.images, retryTarget.question);
  }

  function handleComposerSubmit() {
    let text = draft.trim();
    if (selectedQuestion && text && !/câu\s*\d+/i.test(text)) {
      text = `[Hỏi Câu ${selectedQuestion.questionNumber}] ${text}`;
    }
    void sendMessage(text, images, selectedQuestion);
  }

  // Tương tác 1 chạm: Chọn hỏi 1 câu hỏi cụ thể -> thu gọn danh sách & gửi kèm toàn bộ đề bài câu đó
  const handleAskSpecificQuestion = (q: AttemptReviewQuestion) => {
    setSelectedQuestion(q);
    setIsQuestionsCollapsed(true);
    const prompt = `Giải thích chi tiết từng bước Câu ${q.questionNumber} giúp mình và chỉ ra chỗ mình bị nhầm (hoặc cách làm từ đầu nếu bỏ trống) nhé!`;
    void sendMessage(prompt, [], q);
  };

  // Tương tác 1 chạm: Chữa toàn bộ các câu làm sai -> thu gọn danh sách & gửi kèm danh sách câu sai
  const handleFixAllIncorrect = () => {
    if (incorrectQuestions.length === 0) return;
    setSelectedQuestion(null);
    setIsQuestionsCollapsed(true);
    const listStr = incorrectQuestions.map((q) => `Câu ${q.questionNumber}`).join(', ');
    const prompt = `Mình làm sai các câu sau: ${listStr}. Hãy tổng hợp các lỗi sai trọng tâm và hướng dẫn phương pháp giải chi tiết từng câu giúp mình nhé!`;
    void sendMessage(prompt, [], null);
  };

  const handleCopyMessage = (id: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <>
      {/* Nút kích hoạt mở Drawer nếu không phải chế độ controlled */}
      {!isControlled &&
        (variant === 'banner' ? (
          <button
            type="button"
            onClick={openTutor}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-violet-700 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-violet-800 cursor-pointer"
          >
            <Sparkles aria-hidden="true" className="size-4" />
            Hỏi gia sư AI ngay
          </button>
        ) : (
          <button
            type="button"
            onClick={openTutor}
            className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 dark:border-violet-700/60 bg-violet-50 dark:bg-violet-950/60 px-2.5 py-1.5 text-xs font-semibold text-violet-800 dark:text-violet-300 transition hover:bg-violet-100 dark:hover:bg-violet-900/60 cursor-pointer"
          >
            <Sparkles aria-hidden="true" className="size-3.5" />
            Hỏi gia sư AI
          </button>
        ))}

      {isOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          {/* Backdrop */}
          <button
            type="button"
            aria-label="Đóng cửa sổ gia sư AI"
            className="absolute inset-0 cursor-default bg-slate-950/50 backdrop-blur-xs transition-opacity"
            onClick={() => !isSending && setIsOpen(false)}
          />

          {/* Drawer Section - Mở rộng tối đa 640px */}
          <section
            role="dialog"
            aria-modal="true"
            aria-label={`Gia sư AI cho ${examTitle}`}
            className="relative flex h-full w-full max-w-full sm:w-[560px] lg:w-[640px] flex-col border-l border-border bg-white dark:bg-[#09111E] shadow-2xl overflow-hidden animate-in slide-in-from-right duration-300"
          >
            {/* Header Drawer */}
            <header className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#0A275C] px-4 sm:px-5 py-3 text-white shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <span className="grid size-9 sm:size-10 shrink-0 place-items-center rounded-xl bg-[#FACC15] text-[#0A275C] shadow-xs">
                  <MessageCircleQuestion aria-hidden="true" className="size-5" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-bold text-sm sm:text-base truncate">Gia sư AI chữa đề</h2>
                    <Badge className="bg-amber-400 text-slate-950 text-[10px] font-bold px-2 py-0.2 shrink-0">
                      Lượt #{attemptNo}
                    </Badge>
                  </div>
                  <p className="text-xs text-white/75 truncate mt-0.5">{examTitle}</p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleStartNewChat()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 hover:bg-white/20 px-2.5 py-1.5 text-xs font-semibold text-white transition cursor-pointer shrink-0 whitespace-nowrap"
                  title="Xóa lịch sử chữa đề này và bắt đầu đoạn chat mới"
                >
                  <RotateCcw aria-hidden="true" className="size-3.5 text-[#FACC15]" />
                  <span>Đoạn chat mới</span>
                </button>
                <button
                  type="button"
                  aria-label="Đóng"
                  disabled={isSending}
                  onClick={() => setIsOpen(false)}
                  className="rounded-lg p-2 text-white/80 transition hover:bg-white/15 hover:text-white disabled:opacity-40 cursor-pointer shrink-0"
                >
                  <X aria-hidden="true" className="size-5" />
                </button>
              </div>
            </header>

            {/* ── KHU VỰC DANH SÁCH CÂU HỎI TRONG BÀI THI (Tự động thu gọn thành 1 dòng gọn gàng khi chat) ── */}
            {questions.length > 0 && (
              <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-100/90 dark:bg-[#0E1726] shrink-0 transition-all">
                {/* Thanh tiêu đề 1 dòng gọn gàng */}
                <div className="flex items-center justify-between gap-2 px-4 py-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setIsQuestionsCollapsed((prev) => !prev)}
                      className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer hover:text-blue-600 dark:hover:text-blue-400 transition"
                    >
                      <Layers className="size-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span>Danh sách câu hỏi ({questions.length})</span>
                    </button>

                    {/* Khi đang thu gọn & có câu đang xem: hiển thị chip cực gọn ngay trên thanh 1 dòng */}
                    {isQuestionsCollapsed && selectedQuestion && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 dark:bg-blue-950/80 border border-blue-200 dark:border-blue-800 px-2 py-0.5 text-[11px] font-semibold text-blue-800 dark:text-blue-300">
                        Đang xem Câu {selectedQuestion.questionNumber}
                      </span>
                    )}

                    {/* Bộ lọc nhanh: chỉ hiện khi đang mở rộng */}
                    {!isQuestionsCollapsed && showAnswers && incorrectQuestions.length > 0 && (
                      <div className="flex items-center gap-1 ml-1">
                        <button
                          type="button"
                          onClick={() => setQuestionFilter('incorrect')}
                          className={`px-2 py-0.5 rounded-md font-semibold text-[10px] whitespace-nowrap shrink-0 transition cursor-pointer ${
                            questionFilter === 'incorrect'
                              ? 'bg-rose-600 text-white'
                              : 'bg-white dark:bg-slate-800 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                          }`}
                        >
                          Câu sai ({incorrectQuestions.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setQuestionFilter('all')}
                          className={`px-2 py-0.5 rounded-md text-[10px] whitespace-nowrap shrink-0 transition cursor-pointer ${
                            questionFilter === 'all'
                              ? 'bg-blue-600 text-white font-semibold'
                              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          Tất cả
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsQuestionsCollapsed((prev) => !prev)}
                    className="flex items-center gap-1 text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline shrink-0 cursor-pointer"
                  >
                    <span>{isQuestionsCollapsed ? 'Mở rộng' : 'Thu gọn'}</span>
                    {isQuestionsCollapsed ? (
                      <ChevronDown className="size-3.5" />
                    ) : (
                      <ChevronUp className="size-3.5" />
                    )}
                  </button>
                </div>

                {/* Nội dung danh sách nút câu hỏi (khi đang mở rộng) */}
                {!isQuestionsCollapsed && (
                  <div className="px-4 pb-3 space-y-2.5">
                    {showAnswers && incorrectQuestions.length > 0 && (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={handleFixAllIncorrect}
                          disabled={isSending}
                          className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-700 hover:to-amber-700 text-white font-bold text-xs shadow-xs transition cursor-pointer disabled:opacity-50"
                        >
                          <Sparkles className="size-3.5 shrink-0" />
                          <span>Chữa toàn bộ {incorrectQuestions.length} câu làm sai</span>
                        </button>
                      </div>
                    )}

                    {/* Lưới nút số câu hỏi */}
                    <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1 no-scrollbar">
                      {displayedQuestions.map((q) => {
                        const isSelected = selectedQuestion?.questionId === q.questionId;
                        let btnStyle =
                          'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';

                        if (showAnswers) {
                          if (q.isCorrect === true) {
                            btnStyle =
                              'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800';
                          } else if (q.isCorrect === false) {
                            btnStyle =
                              'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 border-rose-300 dark:border-rose-800 font-bold';
                          }
                        }

                        if (isSelected) {
                          btnStyle += ' ring-2 ring-blue-500 scale-105 shadow-sm';
                        }

                        return (
                          <button
                            key={q.questionId}
                            type="button"
                            onClick={() => setSelectedQuestion(q)}
                            className={`min-w-8 h-7 px-1.5 rounded-lg border text-xs font-semibold flex items-center justify-center transition cursor-pointer ${btnStyle}`}
                            title={`Câu ${q.questionNumber}: ${q.questionText.slice(0, 60)}...`}
                          >
                            C{q.questionNumber}
                          </button>
                        );
                      })}
                    </div>

                    {/* Hộp xem trước câu hỏi đang chọn */}
                    {selectedQuestion && (
                      <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-white dark:bg-[#111C2D] p-3 text-xs space-y-2 animate-in fade-in duration-150">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 dark:text-white">
                              Câu {selectedQuestion.questionNumber}:
                            </span>
                            {showAnswers &&
                              (selectedQuestion.isCorrect === true ? (
                                <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px]">
                                  Làm đúng
                                </Badge>
                              ) : selectedQuestion.isCorrect === false ? (
                                <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30 text-[10px]">
                                  Làm sai
                                </Badge>
                              ) : null)}
                          </div>

                          <button
                            type="button"
                            onClick={() => setSelectedQuestion(null)}
                            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                            title="Bỏ chọn câu này"
                          >
                            <X className="size-3.5" />
                          </button>
                        </div>

                        <MathText
                          content={stripLeadingQuestionPrefix(selectedQuestion.questionText)}
                          className="line-clamp-2 text-slate-700 dark:text-slate-300 leading-relaxed font-medium"
                        />

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                          <span className="text-slate-500 dark:text-slate-400">
                            Bạn chọn:{' '}
                            <strong>
                              {selectedQuestion.studentOption ||
                                selectedQuestion.studentText ||
                                'Bỏ trống'}
                            </strong>
                            {showAnswers && selectedQuestion.correctOption && (
                              <span className="ml-2 text-emerald-600 dark:text-emerald-400">
                                | Đáp án đúng: <strong>{selectedQuestion.correctOption}</strong>
                              </span>
                            )}
                          </span>

                          <Button
                            type="button"
                            size="sm"
                            disabled={isSending}
                            onClick={() => handleAskSpecificQuestion(selectedQuestion)}
                            className="h-6 text-[11px] font-bold gap-1 bg-violet-600 hover:bg-violet-700 text-white cursor-pointer"
                          >
                            <Sparkles className="size-3 shrink-0" />
                            <span>Hỏi AI câu này ngay</span>
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ── KHU VỰC NỘI DUNG CHAT CUỘN DỌC RỘNG RÃI (flex-1 min-h-0 overflow-y-auto) ── */}
            <div
              aria-live="polite"
              className="flex-1 min-h-0 space-y-4 overflow-y-auto bg-slate-50 dark:bg-[#09111E] px-4 py-4 sm:px-5"
            >
              {isLoadingHistory ? (
                <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                  <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
                  Đang mở cuộc hội thoại & đồng bộ dữ liệu bài thi...
                </div>
              ) : messages.length === 0 ? (
                <div className="mx-auto mt-6 max-w-sm rounded-2xl border border-violet-100 dark:border-slate-800 bg-white dark:bg-[#111C2D] p-5 text-center shadow-xs space-y-3">
                  <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300">
                    <Sparkles aria-hidden="true" className="size-6" />
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Cùng ôn tập và chữa bài nhé!
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {showAnswers
                      ? 'Chọn một câu hỏi bên trên, gửi ảnh bài làm viết tay hoặc gõ câu hỏi để Gia sư AI phân tích lỗi sai và hướng dẫn cách giải chi tiết.'
                      : 'Đề thi đang ở chế độ khóa đáp án. Gia sư AI sẽ hướng dẫn phương pháp giải, công thức và phân tích ảnh bài làm mà không tiết lộ trực tiếp kết quả.'}
                  </p>
                </div>
              ) : (
                messages.map((message) => (
                  <article
                    key={message.id}
                    className={`flex ${message.sender === 'student' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`min-w-0 max-w-[92%] overflow-x-hidden break-words rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        message.sender === 'student'
                          ? 'rounded-br-xs bg-[#154C99] text-white shadow-sm'
                          : 'rounded-bl-xs border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] text-slate-900 dark:text-slate-100 shadow-xs'
                      }`}
                    >
                      {message.sender === 'assistant' && (
                        <div className="mb-2 flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 pb-1.5">
                          <p className="flex items-center gap-1.5 text-[11px] font-bold text-violet-600 dark:text-violet-400">
                            <Sparkles aria-hidden="true" className="size-3" />
                            Gia sư AI Chữa đề
                          </p>

                          <button
                            type="button"
                            onClick={() => handleCopyMessage(message.id, message.content)}
                            className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition cursor-pointer"
                            title="Sao chép câu trả lời"
                          >
                            {copiedId === message.id ? (
                              <>
                                <Check className="size-3 text-emerald-500" />
                                <span className="text-emerald-500 font-semibold">Đã chép</span>
                              </>
                            ) : (
                              <>
                                <Copy className="size-3" />
                                <span>Sao chép</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}

                      {/* Hiển thị ảnh đã gửi trong bong bóng tin nhắn của học sinh */}
                      {message.sender === 'student' &&
                        message.images &&
                        message.images.length > 0 && (
                          <div className="mb-2 flex flex-wrap gap-2">
                            {message.images.map((img) => (
                              <button
                                key={img.id}
                                type="button"
                                onClick={() =>
                                  setLightboxImage({ dataUrl: img.dataUrl, name: img.name })
                                }
                                className="overflow-hidden rounded-xl border border-white/25 cursor-zoom-in transition hover:opacity-95"
                                title="Bấm để phóng to ảnh"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={img.dataUrl}
                                  alt={img.name}
                                  className="max-h-44 max-w-[220px] rounded-xl object-cover bg-white"
                                />
                              </button>
                            ))}
                          </div>
                        )}

                      {message.sender === 'assistant' ? (
                        <ChatMessageRenderer content={message.content} />
                      ) : (
                        <MathText
                          content={message.content}
                          className="whitespace-pre-wrap break-words"
                        />
                      )}
                    </div>
                  </article>
                ))
              )}

              {isSending && (
                <div className="flex items-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] px-4 py-3 text-xs text-slate-600 dark:text-slate-300 max-w-sm shadow-xs animate-pulse">
                  <LoaderCircle aria-hidden="true" className="size-3.5 shrink-0 animate-spin text-blue-600 dark:text-blue-400" />
                  <span>{loadingStatusText}</span>
                </div>
              )}
              <div ref={messageEndRef} />
            </div>

            {/* Thông báo lỗi kèm nút Thử gửi lại (giữ nguyên ảnh & câu hỏi đang chọn) */}
            {error && (
              <div
                role="alert"
                className="mx-4 mt-2 flex items-start justify-between gap-2 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-300 sm:mx-5 shrink-0"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-red-600 dark:text-red-400" />
                  <div className="space-y-2 min-w-0">
                    <p>{error}</p>
                    {failedPayload && (
                      <button
                        type="button"
                        onClick={handleRetryFailedMessage}
                        disabled={isSending}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold px-3 py-1.5 shadow-2xs transition cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className="size-3.5" />
                        <span>
                          {retryAtMs && retryAtMs > countdownNowMs
                            ? `Thử gửi lại (khuyến nghị sau ${Math.ceil((retryAtMs - countdownNowMs) / 1000)}s)`
                            : 'Thử gửi lại'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setFailedPayload(null);
                    setRetryAtMs(null);
                  }}
                  className="text-red-500 hover:text-red-700 cursor-pointer shrink-0"
                  aria-label="Đóng thông báo lỗi"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            )}

            {/* ── BỘ NHẬP LIỆU DÙNG CHUNG CÓ GỬI ẢNH (VISION AI) ── */}
            <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1628] p-3 sm:p-3.5 shrink-0">
              <ChatComposer
                value={draft}
                onChange={setDraft}
                images={images}
                onImagesChange={setImages}
                onSubmit={handleComposerSubmit}
                disabled={!conversationId || isLoadingHistory}
                isLoading={isSending}
                maxLength={2500}
                textareaId={`tutor-message-${attemptId}`}
                variant="compact"
                accent="blue"
                autoFocus={isOpen}
                onPreviewImage={(img) => setLightboxImage(img)}
                placeholder={
                  selectedQuestion
                    ? `Hỏi về Câu ${selectedQuestion.questionNumber} hoặc gửi/dán ảnh bài làm để AI phân tích...`
                    : 'Hỏi bất kỳ điều gì hoặc gửi/dán ảnh bài làm để AI phân tích...'
                }
                topSlot={
                  selectedQuestion ? (
                    <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-blue-50 dark:bg-blue-950/60 px-2.5 py-1 text-xs text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                      <span className="truncate">
                        Đang thảo luận: <strong>Câu {selectedQuestion.questionNumber}</strong> ·{' '}
                        {stripLeadingQuestionPrefix(selectedQuestion.questionText).slice(0, 48)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedQuestion(null)}
                        className="text-blue-600 hover:text-blue-800 dark:text-blue-400 cursor-pointer shrink-0"
                        title="Bỏ ghim câu này"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  ) : null
                }
              />
            </div>
          </section>
        </div>
      )}

      {/* Modal phóng to ảnh đính kèm */}
      <ImageLightboxModal image={lightboxImage} onClose={() => setLightboxImage(null)} />
    </>
  );
}
