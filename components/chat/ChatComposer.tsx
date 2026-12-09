'use client';

import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  AlertCircle,
  Camera,
  ImagePlus,
  LoaderCircle,
  Send,
  X,
} from 'lucide-react';
import {
  compressImageToBase64,
  extractImagesFromDataTransfer,
  formatFileSizeKb,
  isSupportedImageFile,
  MAX_IMAGES_PER_MESSAGE,
  type ChatImageAttachment,
} from '@/lib/chat-attachments';

type ChatComposerProps = {
  value: string;
  onChange: (value: string) => void;
  images: ChatImageAttachment[];
  onImagesChange: (next: ChatImageAttachment[]) => void;
  onSubmit: () => void;
  disabled?: boolean;
  isLoading?: boolean;
  placeholder?: string;
  maxLength?: number;
  textareaId?: string;
  topSlot?: ReactNode;
  variant?: 'default' | 'compact';
  accent?: 'blue' | 'emerald';
  autoFocus?: boolean;
  onPreviewImage?: (img: { dataUrl: string; name?: string }) => void;
};

/**
 * Bộ khung nhập liệu chat đa phương thức dùng chung cho cả 3 giao diện Gia sư AI:
 * - Ngăn kéo Gia sư AI chữa đề (`/student/exams/[examId]`, `/student/results`)
 * - Gia sư AI Học sinh (`/student/ai-tutor`, `/chat`)
 * - Gia sư AI Giảng viên (`/teacher/ai-tutor`)
 *
 * Hỗ trợ: Tải ảnh (1-3 ảnh), Chụp ảnh (mobile camera), Dán ảnh (Ctrl+V), Kéo thả ảnh,
 * nén ảnh tự động bằng Canvas (<1280px, JPEG 0.82), Thumbnail Preview + nút Xóa nhanh,
 * và cho phép gửi chỉ có ảnh không cần gõ chữ.
 */
export function ChatComposer({
  value,
  onChange,
  images,
  onImagesChange,
  onSubmit,
  disabled = false,
  isLoading = false,
  placeholder = 'Hỏi bất kỳ điều gì hoặc gửi/dán ảnh bài làm để AI phân tích...',
  maxLength = 4000,
  textareaId = 'ai-chat-composer-input',
  topSlot,
  variant = 'default',
  accent = 'blue',
  autoFocus = false,
  onPreviewImage,
}: ChatComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (autoFocus) {
      textareaRef.current?.focus();
    }
  }, [autoFocus]);

  // Tự động co giãn chiều cao textarea theo nội dung
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const maxHeight = variant === 'compact' ? 112 : 140;
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
  }, [value, variant]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const isBusy = disabled || isLoading || isCompressing;
  const canSend = !isBusy && (value.trim().length > 0 || images.length > 0);
  const remainingSlots = Math.max(0, MAX_IMAGES_PER_MESSAGE - images.length);

  async function processIncomingFiles(incomingFiles: File[], rejectedCount = 0) {
    if (isBusy) return;

    const validFiles: File[] = [];
    let invalidCount = rejectedCount;

    for (const file of incomingFiles) {
      if (isSupportedImageFile(file)) {
        validFiles.push(file);
      } else {
        invalidCount += 1;
      }
    }

    if (invalidCount > 0 && validFiles.length === 0) {
      setNotice('Chỉ hỗ trợ định dạng ảnh PNG, JPG, WEBP hoặc GIF.');
      return;
    }

    if (validFiles.length === 0) return;

    if (remainingSlots <= 0) {
      setNotice(`Mỗi lượt chỉ đính kèm tối đa ${MAX_IMAGES_PER_MESSAGE} hình ảnh.`);
      return;
    }

    const filesToProcess = validFiles.slice(0, remainingSlots);
    const overflowCount = validFiles.length - filesToProcess.length;

    setIsCompressing(true);
    setNotice(null);

    try {
      const compressed: ChatImageAttachment[] = [];
      const errors: string[] = [];

      for (const file of filesToProcess) {
        try {
          const item = await compressImageToBase64(file);
          compressed.push(item);
        } catch (err) {
          errors.push(err instanceof Error ? err.message : `Không thể xử lý ảnh ${file.name}.`);
        }
      }

      if (compressed.length > 0) {
        onImagesChange([...images, ...compressed].slice(0, MAX_IMAGES_PER_MESSAGE));
      }

      if (errors.length > 0) {
        setNotice(errors[0]);
      } else if (overflowCount > 0) {
        setNotice(
          `Đã chọn tối đa ${MAX_IMAGES_PER_MESSAGE} ảnh/lượt (bỏ qua ${overflowCount} ảnh vượt giới hạn).`,
        );
      } else if (invalidCount > 0) {
        setNotice('Một số tệp không phải hình ảnh hợp lệ đã được bỏ qua.');
      }
    } finally {
      setIsCompressing(false);
    }
  }

  function handleFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const list = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (list.length > 0) {
      void processIncomingFiles(list);
    }
  }

  function handlePaste(e: ClipboardEvent<HTMLTextAreaElement>) {
    const { imageFiles, rejectedCount } = extractImagesFromDataTransfer(e.clipboardData);
    if (imageFiles.length > 0) {
      e.preventDefault();
      void processIncomingFiles(imageFiles, rejectedCount);
    }
  }

  function handleDragOver(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (!isBusy) setIsDragging(true);
  }

  function handleDragLeave(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget === e.target) {
      setIsDragging(false);
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const { imageFiles, rejectedCount } = extractImagesFromDataTransfer(e.dataTransfer);
    if (imageFiles.length > 0 || rejectedCount > 0) {
      void processIncomingFiles(imageFiles, rejectedCount);
    }
  }

  function handleRemoveImage(id: string) {
    onImagesChange(images.filter((img) => img.id !== id));
  }

  function handleFormSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canSend) return;
    onSubmit();
  }

  const focusRingClass =
    accent === 'emerald'
      ? 'focus-within:border-blue-600 dark:focus-within:border-emerald-400 focus-within:ring-blue-500/20 dark:focus-within:ring-emerald-500/20'
      : 'focus-within:border-blue-600 dark:focus-within:border-blue-400 focus-within:ring-blue-600/20';

  const sendBtnClass =
    accent === 'emerald'
      ? 'bg-blue-600 dark:bg-emerald-600 hover:bg-blue-700 dark:hover:bg-emerald-500'
      : 'bg-blue-600 hover:bg-blue-700';

  return (
    <form onSubmit={handleFormSubmit} className="w-full">
      {topSlot}

      {/* Thông báo lỗi định dạng / giới hạn số lượng ảnh */}
      {notice && (
        <div
          role="alert"
          className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/50 px-3 py-1.5 text-[11px] font-medium text-amber-900 dark:text-amber-200"
        >
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <AlertCircle className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <span className="truncate">{notice}</span>
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Đóng cảnh báo ảnh"
            className="text-amber-700 dark:text-amber-300 hover:opacity-75 cursor-pointer shrink-0"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* Thanh xem trước ảnh (Thumbnail Preview Bar) */}
      {(images.length > 0 || isCompressing) && (
        <div className="mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/90 dark:bg-[#111C2D] px-2.5 py-2">
          {images.map((img) => (
            <div
              key={img.id}
              className="group relative flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/80 p-1.5 pr-2.5 shadow-2xs max-w-[210px]"
            >
              <button
                type="button"
                onClick={() => onPreviewImage?.({ dataUrl: img.dataUrl, name: img.name })}
                className="relative shrink-0 overflow-hidden rounded-lg cursor-zoom-in"
                title="Bấm để xem ảnh phóng to"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.dataUrl}
                  alt={img.name}
                  className="size-12 sm:size-14 rounded-xl object-cover border border-slate-300 dark:border-slate-700"
                />
              </button>

              <div className="min-w-0">
                <p className="truncate text-[11px] font-semibold text-slate-800 dark:text-slate-100 max-w-[115px]">
                  {img.name}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {formatFileSizeKb(img.sizeBytes)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleRemoveImage(img.id)}
                disabled={isLoading}
                aria-label={`Xóa ảnh ${img.name}`}
                title="Xóa ảnh này"
                className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-rose-600 text-white shadow-sm transition hover:bg-rose-700 cursor-pointer disabled:opacity-50"
              >
                <X className="size-3" />
              </button>
            </div>
          ))}

          {isCompressing && (
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 px-2.5 py-2 text-[11px] font-medium text-blue-700 dark:text-blue-300">
              <LoaderCircle className="size-3.5 animate-spin" />
              <span>Đang nén ảnh...</span>
            </div>
          )}
        </div>
      )}

      {/* Khung nhập liệu chính hỗ trợ Kéo-thả & Dán ảnh */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative rounded-2xl border transition-[border-color,box-shadow] shadow-2xs ${
          isDragging
            ? 'border-2 border-dashed border-blue-500 bg-blue-50/70 dark:border-emerald-400 dark:bg-emerald-950/30'
            : `border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111C2D] focus-within:ring-2 ${focusRingClass}`
        }`}
      >
        <label htmlFor={textareaId} className="sr-only">
          Nhập câu hỏi hoặc đính kèm hình ảnh cho Gia sư AI
        </label>

        <textarea
          ref={textareaRef}
          id={textareaId}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onPaste={handlePaste}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              if (canSend) {
                onSubmit();
              }
            }
          }}
          spellCheck={false}
          disabled={disabled || isLoading}
          placeholder={
            isDragging
              ? 'Thả hình ảnh vào đây để AI phân tích...'
              : placeholder
          }
          rows={variant === 'compact' ? 2 : 1}
          maxLength={maxLength}
          className={`w-full resize-none bg-transparent px-3 pt-2.5 pb-1 leading-relaxed text-slate-900 dark:text-white caret-blue-600 dark:caret-emerald-400 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none disabled:opacity-60 ${
            variant === 'compact' ? 'text-xs sm:text-sm min-h-10' : 'text-base sm:text-sm min-h-10'
          }`}
          style={{ maxHeight: variant === 'compact' ? '112px' : '140px', overflowY: 'auto' }}
        />

        {/* Thanh công cụ đáy bên trong khung nhập: Góc trái là nút Tải ảnh & Chụp ảnh, góc phải là nút Gửi */}
        <div className="flex items-center justify-between gap-2 px-2 pb-2 pt-1">
          <div className="flex items-center gap-1">
            {/* Hidden file inputs */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              multiple
              onChange={handleFileInputChange}
              className="hidden"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileInputChange}
              className="hidden"
            />

            <button
              type="button"
              disabled={isBusy || remainingSlots <= 0}
              onClick={() => fileInputRef.current?.click()}
              title={`Tải ảnh lên (tối đa ${MAX_IMAGES_PER_MESSAGE} ảnh — hỗ trợ dán Ctrl+V hoặc kéo thả)`}
              aria-label="Tải ảnh lên để AI phân tích"
              className="inline-flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 transition hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-blue-600 dark:hover:text-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ImagePlus className="size-4" />
              <span className="hidden sm:inline">Tải ảnh</span>
            </button>

            <button
              type="button"
              disabled={isBusy || remainingSlots <= 0}
              onClick={() => cameraInputRef.current?.click()}
              title="Chụp ảnh bài làm / đề bài trực tiếp bằng camera"
              aria-label="Chụp ảnh gửi cho AI"
              className="inline-flex h-8 items-center gap-1.5 rounded-xl px-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 transition hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-blue-600 dark:hover:text-emerald-400 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Camera className="size-4" />
              <span className="hidden sm:inline">Chụp ảnh</span>
            </button>

            {images.length > 0 && (
              <span className="ml-1 rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                {images.length}/{MAX_IMAGES_PER_MESSAGE} ảnh
              </span>
            )}
          </div>

          <button
            type="submit"
            disabled={!canSend}
            aria-label="Gửi tin nhắn"
            className={`grid size-9 shrink-0 place-items-center rounded-xl text-white shadow-2xs transition disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer ${sendBtnClass}`}
          >
            {isLoading ? (
              <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            ) : (
              <Send aria-hidden="true" className="size-4" />
            )}
          </button>
        </div>
      </div>

      <p
        className={`hidden sm:block mt-1.5 text-center text-slate-500 dark:text-slate-400 ${
          variant === 'compact' ? 'text-[10px]' : 'text-[11px]'
        }`}
      >
        Nhấn{' '}
        <kbd className="px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 font-mono text-[10px] font-semibold">
          Enter
        </kbd>{' '}
        để gửi ·{' '}
        <kbd className="px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 font-mono text-[10px] font-semibold">
          Shift + Enter
        </kbd>{' '}
        xuống dòng · Dán ảnh{' '}
        <kbd className="px-1 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 font-mono text-[10px] font-semibold">
          Ctrl + V
        </kbd>
      </p>
    </form>
  );
}
