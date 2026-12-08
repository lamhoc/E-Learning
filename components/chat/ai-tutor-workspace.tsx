'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Check,
  Copy,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  User,
} from 'lucide-react';
import { NotificationBell } from '@/components/layout/notification-bell';
import { ChatMessageRenderer } from '@/components/chat/ChatMessageRenderer';
import { ChatComposer } from '@/components/chat/ChatComposer';
import { ImageLightboxModal } from '@/components/chat/ImageLightboxModal';
import { MathText } from '@/components/ui/math-text';
import {
  buildOcrPromptMessage,
  DEFAULT_IMAGE_ONLY_PROMPT,
  toApiImagePayloads,
  type ApiImagePayload,
  type ChatImageAttachment,
} from '@/lib/chat-attachments';
import { extractTextFromImagesClient } from '@/lib/client-ocr';
import {
  clearChatHistory,
  loadChatHistory,
  saveChatHistory,
  type PersistedChatMessage,
} from '@/lib/chat-history-storage';

export type TutorSuggestion = {
  icon: string;
  title: string;
  prompt: string;
};

type UiChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  images?: ChatImageAttachment[];
  /** Nội dung văn bản đã đọc từ ảnh bằng OCR (ẩn khỏi bong bóng UI, dùng để AI giải & giữ ngữ cảnh các lượt sau) */
  ocrContext?: string;
  isError?: boolean;
  isTruncated?: boolean;
  retryAtMs?: number;
};

type ApiChatMessage = {
  role: 'user' | 'assistant';
  content: string;
  images?: ApiImagePayload[];
};

type AiTutorWorkspaceProps = {
  role: 'student' | 'teacher';
  subtitle: string;
  defaultDisplayName: string;
  greetingPrefix: string;
  greetingDescription: string;
  placeholder: string;
  suggestions: TutorSuggestion[];
};

function createMessageId(): string {
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Chuẩn hóa danh sách tin nhắn gửi lên `/api/chat`:
 * - Loại bỏ toàn bộ tin nhắn lỗi (`isError`) và tin rỗng
 * - Chỉ gửi tối đa 8 tin nhắn gần nhất và luôn bắt đầu bằng `role: 'user'`
 * - Chỉ giữ `images` base64 cho tin nhắn `user` cuối cùng; các lượt trước thay bằng nhãn `[Người dùng đã gửi N hình ảnh]` để tránh phình payload / 429
 */
function buildCleanApiPayload(list: UiChatMessage[]): ApiChatMessage[] {
  const validList = list.filter(
    (m) => !m.isError && (m.content.trim().length > 0 || (m.images && m.images.length > 0)),
  );

  let sliced = validList.slice(-12);
  while (sliced.length > 0 && sliced[0].role === 'assistant') {
    sliced = sliced.slice(1);
  }

  const lastIndex = sliced.length - 1;
  return sliced.map((m, idx): ApiChatMessage => {
    const baseText = m.content.trim() || DEFAULT_IMAGE_ONLY_PROMPT;
    const hasImgs = m.role === 'user' && Array.isArray(m.images) && m.images.length > 0;
    const ocrText = m.role === 'user' && m.ocrContext ? m.ocrContext.trim() : '';

    // Nếu tin user cuối cùng đã trích xuất xong văn bản OCR -> gửi Text LLM (KHÔNG đính kèm ảnh)
    if (m.role === 'user' && idx === lastIndex && ocrText) {
      return {
        role: 'user',
        content: buildOcrPromptMessage(ocrText, baseText),
      };
    }

    if (hasImgs && idx === lastIndex) {
      return {
        role: 'user',
        content: baseText,
        images: toApiImagePayloads(m.images),
      };
    }

    // Các lượt trước từng gửi ảnh: nếu có ngữ cảnh OCR thì đính kèm gọn để lượt 2 AI nhớ chính xác đề trong ảnh
    if (m.role === 'user' && idx !== lastIndex && ocrText) {
      return {
        role: 'user',
        content: `${baseText}\n[Nội dung đã đọc từ ảnh ở lượt trước]: ${ocrText.slice(0, 1200)}`,
      };
    }

    if (hasImgs && idx !== lastIndex) {
      const tag = `[Người dùng đã gửi ${m.images!.length} hình ảnh]`;
      return {
        role: 'user',
        content: baseText.includes('[Người dùng đã gửi') ? baseText : `${baseText}\n${tag}`,
      };
    }

    return {
      role: m.role,
      content: baseText,
    };
  });
}

function toPersistedMessages(list: UiChatMessage[]): PersistedChatMessage[] {
  return list
    .filter(
      (m) =>
        !m.isError &&
        (m.content.trim().length > 0 || (Array.isArray(m.images) && m.images.length > 0)),
    )
    .map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      ...(m.images && m.images.length > 0 ? { images: m.images } : {}),
      ...(m.ocrContext ? { ocrContext: m.ocrContext } : {}),
      ...(m.isTruncated ? { isTruncated: true } : {}),
    }));
}

export function AiTutorWorkspace({
  role,
  subtitle,
  defaultDisplayName,
  greetingPrefix,
  greetingDescription,
  placeholder,
  suggestions,
}: AiTutorWorkspaceProps) {
  const chatScope = role === 'teacher' ? 'teacher_ai_tutor' : 'student_ai_tutor';

  // Mảng messages CHỈ chứa tin nhắn hội thoại thực tế (tách hoàn toàn lời chào khỏi mảng gửi lên API)
  const [messages, setMessages] = useState<UiChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [images, setImages] = useState<ChatImageAttachment[]>([]);
  const [lightboxImage, setLightboxImage] = useState<{ dataUrl: string; name?: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingStatusText, setLoadingStatusText] = useState('Gia sư AI đang suy nghĩ');
  const [displayName, setDisplayName] = useState(defaultDisplayName);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [continuingId, setContinuingId] = useState<string | null>(null);
  const [countdownNowMs, setCountdownNowMs] = useState<number>(0);

  const hasActiveCooldown = messages.some(
    (m) => m.isError && m.retryAtMs && m.retryAtMs > countdownNowMs,
  );

  useEffect(() => {
    if (!hasActiveCooldown) return;
    const interval = window.setInterval(() => {
      setCountdownNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [hasActiveCooldown]);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inFlightRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const sessionEpochRef = useRef(0);
  const userIdentifierRef = useRef<string>('');
  const messagesRef = useRef<UiChatMessage[]>([]);
  const hasHydratedHistoryRef = useRef(false);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  function persistCleanHistory(nextList: UiChatMessage[]) {
    const uid = userIdentifierRef.current;
    if (!uid) return;
    const clean = toPersistedMessages(nextList);
    if (clean.length === 0) return;
    void saveChatHistory(uid, chatScope, clean);
  }

  // Nạp danh tính người dùng & khôi phục lịch sử chat bền vững phía Client (an toàn Hydration)
  useEffect(() => {
    let active = true;
    const mountEpoch = sessionEpochRef.current;

    fetch('/api/auth/me')
      .then((res) => (res.ok ? res.json() : null))
      .then(async (data) => {
        if (!active || !data?.user) return;
        if (data.user.fullName) {
          setDisplayName(data.user.fullName);
        } else if (data.user.email) {
          setDisplayName(data.user.email);
        }

        const uid = String(data.user.id || data.user.email || '').trim();
        if (!uid) return;
        userIdentifierRef.current = uid;

        // Nếu người dùng chưa bắt đầu phiên mới và chưa có tin trong state -> nạp từ IndexedDB/localStorage
        if (sessionEpochRef.current === mountEpoch && messagesRef.current.length === 0) {
          const restored = await loadChatHistory(uid, chatScope);
          if (
            active &&
            sessionEpochRef.current === mountEpoch &&
            messagesRef.current.length === 0 &&
            restored.length > 0
          ) {
            setMessages(restored);
          }
        } else if (messagesRef.current.length > 0) {
          // Trường hợp người dùng đã gửi tin trước khi /api/auth/me trả về -> lưu ngay lập tức
          const clean = toPersistedMessages(messagesRef.current);
          if (clean.length > 0) {
            void saveChatHistory(uid, chatScope, clean);
          }
        }
        hasHydratedHistoryRef.current = true;
      })
      .catch(() => {});

    return () => {
      active = false;
      abortControllerRef.current?.abort();
    };
  }, [chatScope]);

  // Tự động cuộn xuống tin nhắn mới nhất
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  async function executeChat(chatHistory: UiChatMessage[]) {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    const currentEpoch = sessionEpochRef.current;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setLoading(true);

    const isStale = () => sessionEpochRef.current !== currentEpoch || controller.signal.aborted;

    const payloadMessages = buildCleanApiPayload(chatHistory);
    const lastMsg = payloadMessages[payloadMessages.length - 1];
    const latestImages = lastMsg?.role === 'user' ? lastMsg.images : undefined;
    setLoadingStatusText(
      latestImages && latestImages.length > 0
        ? 'Gia sư AI đang phân tích hình ảnh'
        : 'Gia sư AI đang suy nghĩ',
    );

    const appendErrorMessage = (errorText: string, retryAfterSeconds?: number) => {
      if (isStale()) return;
      const retryAtMs =
        typeof retryAfterSeconds === 'number' && retryAfterSeconds > 0
          ? Date.now() + retryAfterSeconds * 1000
          : undefined;
      if (retryAtMs) {
        setCountdownNowMs(Date.now());
      }
      setMessages((cur) => [
        ...cur,
        {
          id: createMessageId(),
          role: 'assistant',
          content: errorText,
          isError: true,
          retryAtMs,
        },
      ]);
    };

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          messages: payloadMessages,
          ...(latestImages && latestImages.length > 0 ? { images: latestImages } : {}),
        }),
      });

      if (isStale()) return;

      const data = (await response.json().catch(() => ({}))) as {
        reply?: string;
        error?: string;
        isTruncated?: boolean;
        retryAfterSeconds?: number;
        needsClientOcr?: boolean;
        visionError?: string;
      };

      if (isStale()) return;

      // Tầng dự phòng OCR (Tesseract.js vie+eng) khi các cổng Vision trực tiếp tạm ngưng/hết hạn mức
      if (response.ok && data.needsClientOcr) {
        const lastUserMsg = [...chatHistory].reverse().find((m) => m.role === 'user');
        if (lastUserMsg && lastUserMsg.images && lastUserMsg.images.length > 0) {
          setLoadingStatusText('Đang đọc chữ từ hình ảnh (5%)...');
          const ocrResult = await extractTextFromImagesClient(
            lastUserMsg.images,
            (_pct, statusText) => {
              if (!isStale()) setLoadingStatusText(statusText);
            },
          );

          if (isStale()) return;

          const extractedText = ocrResult.text.trim();
          if (extractedText.length < 3) {
            appendErrorMessage(
              'Không thể đọc rõ chữ trong hình ảnh (ảnh có thể bị mờ, thiếu sáng hoặc không có văn bản). Bạn hãy chụp rõ nét hơn, gõ thêm nội dung hoặc bấm Thử gửi lại.',
            );
            return;
          }

          // Gắn ocrContext ẩn lên tin nhắn user để giữ nguyên giao diện sạch đẹp và lượt 2 AI vẫn nhớ nội dung ảnh
          const ocrHistory = chatHistory.map((m) =>
            m.id === lastUserMsg.id ? { ...m, ocrContext: extractedText } : m,
          );
          setMessages((cur) =>
            cur.map((m) => (m.id === lastUserMsg.id ? { ...m, ocrContext: extractedText } : m)),
          );
          persistCleanHistory(ocrHistory);

          setLoadingStatusText('Gia sư AI đang giải bài từ nội dung ảnh');
          const ocrResponse = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              messages: buildCleanApiPayload(ocrHistory),
            }),
          });

          if (isStale()) return;

          const ocrData = (await ocrResponse.json().catch(() => ({}))) as {
            reply?: string;
            error?: string;
            isTruncated?: boolean;
            retryAfterSeconds?: number;
          };

          if (isStale()) return;

          if (!ocrResponse.ok || !ocrData.reply) {
            appendErrorMessage(
              ocrData.error || 'Không thể kết nối với Gia sư AI. Vui lòng thử lại.',
              ocrData.retryAfterSeconds,
            );
            return;
          }

          const assistantMsg: UiChatMessage = {
            id: createMessageId(),
            role: 'assistant',
            content: ocrData.reply!,
            isTruncated: Boolean(ocrData.isTruncated),
          };
          setMessages((cur) => {
            const updated = [...cur, assistantMsg];
            persistCleanHistory(updated);
            return updated;
          });
          return;
        }
      }

      if (!response.ok || !data.reply) {
        appendErrorMessage(
          data.error || 'Không thể kết nối với Gia sư AI. Vui lòng thử lại.',
          data.retryAfterSeconds,
        );
        return;
      }

      const assistantMsg: UiChatMessage = {
        id: createMessageId(),
        role: 'assistant',
        content: data.reply!,
        isTruncated: Boolean(data.isTruncated),
      };
      setMessages((cur) => {
        const updated = [...cur, assistantMsg];
        persistCleanHistory(updated);
        return updated;
      });
    } catch (error) {
      if (isStale() || (error instanceof DOMException && error.name === 'AbortError')) {
        return;
      }
      const message =
        error instanceof Error ? error.message : 'Hiện không thể kết nối tới máy chủ AI.';
      appendErrorMessage(message);
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      if (sessionEpochRef.current === currentEpoch) {
        inFlightRef.current = false;
        setLoading(false);
        setLoadingStatusText('Gia sư AI đang suy nghĩ');
      }
    }
  }

  async function sendContent(
    contentToSend: string,
    attachedImages: ChatImageAttachment[] = [],
  ) {
    const rawText = contentToSend.trim();
    const hasImages = attachedImages.length > 0;
    if ((!rawText && !hasImages) || loading || continuingId !== null || inFlightRef.current) return;

    const content = rawText || DEFAULT_IMAGE_ONLY_PROMPT;

    // Lọc bỏ mọi bong bóng lỗi cũ trước khi thêm câu hỏi mới
    const cleanCurrent = messages.filter((m) => !m.isError);
    const nextMessages: UiChatMessage[] = [
      ...cleanCurrent,
      {
        id: createMessageId(),
        role: 'user',
        content,
        ...(hasImages ? { images: attachedImages } : {}),
      },
    ];

    setMessages(nextMessages);
    persistCleanHistory(nextMessages);
    setInput('');
    setImages([]);

    await executeChat(nextMessages);
  }

  function handleComposerSubmit() {
    void sendContent(input, images);
  }

  async function retryLastMessage() {
    if (loading || continuingId !== null || inFlightRef.current) return;
    const lastUserIndex = messages.map((m) => m.role).lastIndexOf('user');
    if (lastUserIndex === -1) return;

    // Xóa bong bóng lỗi cũ, giữ nguyên đầy đủ nội dung & ảnh đính kèm của tin user cuối cùng
    const lastUser = messages[lastUserIndex];
    const cleanHistory = messages
      .slice(0, lastUserIndex + 1)
      .filter((m) => !m.isError)
      .map((m) =>
        m.id === lastUser.id && m.images && m.images.length > 0
          ? { ...m, ocrContext: undefined }
          : m,
      );
    setMessages(cleanHistory);
    persistCleanHistory(cleanHistory);
    await executeChat(cleanHistory);
  }

  function startNewChat() {
    // Hủy lập tức mọi request AI đang chạy dở (AbortController + tăng epoch để chặn tin cũ đè lên đoạn chat mới)
    sessionEpochRef.current += 1;
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    inFlightRef.current = false;
    setLoading(false);
    setContinuingId(null);
    setLoadingStatusText('Gia sư AI đang suy nghĩ');
    setMessages([]);
    setInput('');
    setImages([]);
    setCopiedId(null);

    if (userIdentifierRef.current) {
      void clearChatHistory(userIdentifierRef.current, chatScope);
    }
  }

  const handleCopyMessage = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === id ? null : current));
      }, 2000);
    } catch {
      // Bỏ qua nếu trình duyệt chặn clipboard
    }
  };

  async function handleContinueWriting(msg: UiChatMessage, messageIndex: number) {
    if (loading || continuingId !== null || inFlightRef.current) return;
    const currentEpoch = sessionEpochRef.current;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setContinuingId(msg.id);
    inFlightRef.current = true;

    try {
      const historySlice = buildCleanApiPayload(messages.slice(0, messageIndex + 1));
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          continueFrom: msg.content,
          messages: historySlice,
        }),
      });
      if (sessionEpochRef.current !== currentEpoch || controller.signal.aborted) return;

      const data = (await response.json().catch(() => ({}))) as {
        reply?: string;
        error?: string;
        isTruncated?: boolean;
      };

      if (sessionEpochRef.current !== currentEpoch || controller.signal.aborted) return;

      if (!response.ok || !data.reply) {
        throw new Error(data.error || 'Không thể tiếp tục sinh nội dung.');
      }

      setMessages((cur) => {
        const updated = cur.map((m) =>
          m.id === msg.id
            ? { ...m, content: data.reply!, isTruncated: Boolean(data.isTruncated) }
            : m,
        );
        persistCleanHistory(updated);
        return updated;
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      console.warn('Lỗi khi tiếp tục viết:', err);
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      if (sessionEpochRef.current === currentEpoch) {
        inFlightRef.current = false;
        setContinuingId(null);
      }
    }
  }

  const isInitialState = messages.length === 0;
  const isBusy = loading || continuingId !== null;
  const showPersonalizedName = displayName && displayName !== defaultDisplayName;
  const greetingHeading =
    role === 'teacher'
      ? `${greetingPrefix}${showPersonalizedName ? ` ${displayName}` : ''}! Hôm nay tôi có thể hỗ trợ gì cho Thầy/Cô?`
      : `${greetingPrefix}${showPersonalizedName ? `, ${displayName}` : ''}! Hôm nay tôi có thể giúp gì cho bạn?`;

  return (
    <div className="min-w-0">
      <div className="flex h-[calc(100dvh-56px)] lg:h-screen flex-col overflow-hidden min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-20 border-b border-border bg-card/90 dark:bg-[#0B1628]/95 px-4 py-3 backdrop-blur sm:px-8 lg:px-10 shrink-0">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300">
                <Sparkles className="size-4" />
              </span>
              <div className="min-w-0">
                <h1 className="text-sm font-bold text-slate-900 dark:text-white leading-tight truncate">
                  Gia sư AI
                </h1>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight hidden sm:block truncate">
                  {subtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={startNewChat}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-2xs hover:bg-slate-50 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white transition cursor-pointer whitespace-nowrap"
                title="Xóa lịch sử đoạn chat hiện tại và bắt đầu cuộc trò chuyện mới"
              >
                <RotateCcw className="size-3.5 text-emerald-700 dark:text-emerald-400" />
                <span>Đoạn chat mới</span>
              </button>
              <NotificationBell />
            </div>
          </div>
        </header>

        {/* Vùng hội thoại */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#f8faf8] dark:bg-[#09111E]">
          <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-6 sm:px-6">
            <div className="mx-auto flex max-w-3xl flex-col gap-5 min-h-full">
              {/* MÀN HÌNH CHỜ / LỜI CHÀO MỞ ĐẦU (Tách hoàn toàn khỏi mảng messages) */}
              {isInitialState && (
                <div className="my-auto py-6 sm:py-12 flex flex-col items-center justify-center text-center max-w-2xl mx-auto px-1">
                  <div className="size-14 sm:size-16 rounded-3xl bg-gradient-to-tr from-blue-600 via-emerald-600 to-indigo-600 p-0.5 shadow-lg shadow-blue-500/15 mb-4 animate-in fade-in zoom-in duration-300">
                    <div className="size-full bg-white dark:bg-[#0B1628] rounded-[22px] grid place-items-center">
                      <Sparkles className="size-7 sm:size-8 text-blue-600 dark:text-emerald-400" />
                    </div>
                  </div>
                  <h2 className="text-lg sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                    {greetingHeading}
                  </h2>
                  <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-lg leading-relaxed">
                    {greetingDescription}
                  </p>

                  {/* 4 Thẻ gợi ý mở tự do */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-7 w-full text-left items-stretch">
                    {suggestions.map((s, idx) => (
                      <button
                        key={idx}
                        type="button"
                        disabled={isBusy}
                        onClick={() => void sendContent(s.prompt)}
                        className="group h-full flex flex-col justify-between p-3.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111C2D] hover:border-blue-400 dark:hover:border-emerald-500/50 shadow-xs hover:shadow-md transition-all cursor-pointer text-left disabled:opacity-50"
                      >
                        <div className="flex items-center gap-2 mb-1.5">
                          <span className="text-base">{s.icon}</span>
                          <span className="text-xs font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-emerald-400 transition-colors">
                            {s.title}
                          </span>
                        </div>
                        <MathText
                          content={s.prompt}
                          as="div"
                          className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* DANH SÁCH TIN NHẮN HỘI THOẠI */}
              {!isInitialState &&
                messages.map((msg, i) => (
                  <div
                    key={msg.id}
                    className={`flex gap-2.5 sm:gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}
                  >
                    {/* Avatar */}
                    <div
                      className={`grid size-8 shrink-0 place-items-center rounded-full ${
                        msg.role === 'user'
                          ? 'bg-[#17372e] dark:bg-emerald-950 text-[#c9ed99] dark:text-emerald-300'
                          : msg.isError
                            ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300'
                            : 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                      }`}
                    >
                      {msg.role === 'user' ? (
                        <User className="size-4" />
                      ) : msg.isError ? (
                        <AlertCircle className="size-4" />
                      ) : (
                        <Bot className="size-4" />
                      )}
                    </div>

                    {/* Bong bóng tin nhắn & thanh công cụ */}
                    <div className="flex flex-col min-w-0 max-w-[90%] sm:max-w-[82%] lg:max-w-[76%]">
                      <div
                        className={`min-w-0 max-w-full overflow-x-hidden rounded-2xl px-4 py-3 text-sm leading-relaxed break-words ${
                          msg.role === 'user'
                            ? 'rounded-tr-sm bg-[#17372e] text-white shadow-2xs'
                            : msg.isError
                              ? 'rounded-tl-sm border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/35 text-rose-900 dark:text-rose-200 shadow-2xs'
                              : 'rounded-tl-sm border border-[#d9e3dc] dark:border-slate-800 bg-white dark:bg-[#111C2D] text-slate-800 dark:text-slate-100 shadow-2xs'
                        }`}
                      >
                        {/* Hiển thị ảnh đã gửi trong bong bóng user (bấm để phóng to) */}
                        {msg.role === 'user' && msg.images && msg.images.length > 0 && (
                          <div className="mb-2 flex flex-wrap gap-2">
                            {msg.images.map((img) => (
                              <button
                                key={img.id}
                                type="button"
                                onClick={() =>
                                  setLightboxImage({ dataUrl: img.dataUrl, name: img.name })
                                }
                                className="overflow-hidden rounded-xl border border-white/25 cursor-zoom-in transition hover:opacity-95"
                                title="Bấm để xem ảnh phóng to"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={img.dataUrl}
                                  alt={img.name}
                                  className="max-h-48 max-w-[220px] rounded-xl object-cover bg-white"
                                />
                              </button>
                            ))}
                          </div>
                        )}

                        {msg.role === 'assistant' && !msg.isError ? (
                          <ChatMessageRenderer content={msg.content} />
                        ) : msg.isError ? (
                          <p className="text-xs sm:text-sm font-medium whitespace-pre-wrap">
                            Lỗi kết nối: {msg.content}
                          </p>
                        ) : (
                          <p className="whitespace-pre-wrap">{msg.content}</p>
                        )}
                      </div>

                      {/* Thanh công cụ dưới mỗi tin nhắn AI hợp lệ */}
                      {msg.role === 'assistant' && !msg.isError && (
                        <div className="mt-1.5 px-1 flex flex-wrap items-center justify-start gap-3">
                          <button
                            type="button"
                            onClick={() => void handleCopyMessage(msg.content, msg.id)}
                            className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition cursor-pointer"
                            title="Sao chép toàn bộ câu trả lời"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="size-3 text-emerald-600 dark:text-emerald-400" />
                                <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                  Đã sao chép
                                </span>
                              </>
                            ) : (
                              <>
                                <Copy className="size-3" />
                                <span>Sao chép</span>
                              </>
                            )}
                          </button>

                          {/* CHỈ hiển thị khi API xác nhận isTruncated === true */}
                          {msg.isTruncated && (
                            <button
                              type="button"
                              onClick={() => void handleContinueWriting(msg, i)}
                              disabled={isBusy}
                              className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 hover:underline transition cursor-pointer font-medium disabled:opacity-50"
                              title="Yêu cầu AI viết tiếp từ chỗ đang ngắt để hoàn thành trọn vẹn"
                            >
                              {continuingId === msg.id ? (
                                <>
                                  <Sparkles className="size-3 animate-spin text-blue-600 dark:text-blue-400" />
                                  <span>Đang viết tiếp...</span>
                                </>
                              ) : (
                                <>
                                  <Play className="size-3 shrink-0" />
                                  <span>Tiếp tục viết phần còn lại</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      )}

                      {/* Nút Thử gửi lại khi gặp lỗi mạng hoặc giới hạn tần suất */}
                      {msg.role === 'assistant' &&
                        msg.isError &&
                        (() => {
                          const remainingSec =
                            msg.retryAtMs && msg.retryAtMs > countdownNowMs
                              ? Math.ceil((msg.retryAtMs - countdownNowMs) / 1000)
                              : 0;
                          return (
                            <div className="mt-2 flex items-center justify-start">
                              <button
                                type="button"
                                onClick={() => void retryLastMessage()}
                                disabled={isBusy}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold px-3 py-1.5 shadow-2xs transition cursor-pointer disabled:opacity-50"
                              >
                                <RefreshCw className="size-3.5" />
                                <span>
                                  {remainingSec > 0
                                    ? `Thử gửi lại (khuyến nghị sau ${remainingSec}s)`
                                    : 'Thử gửi lại'}
                                </span>
                              </button>
                            </div>
                          );
                        })()}
                    </div>
                  </div>
                ))}

              {/* Trạng thái Gia sư AI đang suy nghĩ */}
              {loading && (
                <div className="flex gap-2.5 sm:gap-3">
                  <div className="grid size-8 shrink-0 place-items-center rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300">
                    <Bot className="size-4" />
                  </div>
                  <div className="rounded-2xl rounded-tl-sm border border-[#d9e3dc] dark:border-slate-800 bg-white dark:bg-[#111C2D] px-4 py-3 shadow-2xs">
                    <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 font-medium">
                      <span>{loadingStatusText}</span>
                      <div className="flex items-center gap-1" aria-hidden="true">
                        <span className="size-1.5 animate-bounce rounded-full bg-emerald-600 dark:bg-emerald-400 [animation-delay:0ms]" />
                        <span className="size-1.5 animate-bounce rounded-full bg-emerald-600 dark:bg-emerald-400 [animation-delay:150ms]" />
                        <span className="size-1.5 animate-bounce rounded-full bg-emerald-600 dark:bg-emerald-400 [animation-delay:300ms]" />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div ref={bottomRef} />
            </div>
          </div>

          {/* Thanh nhập liệu dùng chung hỗ trợ gửi/chụp/dán ảnh Vision AI */}
          <footer className="shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1628] px-3.5 py-3 sm:px-6 sm:py-3.5">
            <div className="mx-auto max-w-3xl">
              <ChatComposer
                value={input}
                onChange={setInput}
                images={images}
                onImagesChange={setImages}
                onSubmit={handleComposerSubmit}
                disabled={continuingId !== null}
                isLoading={loading}
                placeholder={placeholder}
                maxLength={4000}
                textareaId={`chat-input-${role}`}
                accent="emerald"
                autoFocus
                onPreviewImage={(img) => setLightboxImage(img)}
              />
            </div>
          </footer>
        </div>
      </div>

      {/* Modal phóng to ảnh đính kèm */}
      <ImageLightboxModal image={lightboxImage} onClose={() => setLightboxImage(null)} />
    </div>
  );
}
