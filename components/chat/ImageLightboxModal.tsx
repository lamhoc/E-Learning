'use client';

import { useEffect } from 'react';
import { X, ZoomIn } from 'lucide-react';

type ImageLightboxModalProps = {
  image: { dataUrl: string; name?: string } | null;
  onClose: () => void;
};

/**
 * Modal phóng to ảnh đính kèm (Lightbox) dùng chung cho mọi khung chat Gia sư AI.
 */
export function ImageLightboxModal({ image, onClose }: ImageLightboxModalProps) {
  useEffect(() => {
    if (!image) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [image, onClose]);

  if (!image) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={image.name ? `Xem ảnh ${image.name}` : 'Xem ảnh phóng to'}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92vh] max-w-[94vw] flex-col items-center gap-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex w-full items-center justify-between gap-4 text-white">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white/85 truncate max-w-[70vw]">
            <ZoomIn className="size-3.5 shrink-0 text-amber-300" />
            <span className="truncate">{image.name || 'Hình ảnh đính kèm'}</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng xem ảnh"
            className="grid size-8 shrink-0 place-items-center rounded-full bg-white/15 text-white transition hover:bg-white/25 cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={image.dataUrl}
          alt={image.name || 'Hình ảnh phóng to'}
          className="max-h-[82vh] max-w-[92vw] rounded-2xl border border-white/15 bg-white object-contain shadow-2xl"
        />
      </div>
    </div>
  );
}
