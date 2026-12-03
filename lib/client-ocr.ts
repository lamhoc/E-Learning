'use client';

import type { ChatImageAttachment } from '@/lib/chat-attachments';

export type ClientOcrResult = {
  text: string;
  confidence: number;
};

/**
 * Tiền xử lý ảnh trên <canvas> (chuyển grayscale + tăng nhẹ độ tương phản + upscale ảnh nhỏ)
 * để nâng cao độ chính xác nhận diện chữ tiếng Việt có dấu cho Tesseract.js.
 */
async function preprocessDataUrlForOcr(dataUrl: string): Promise<string> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return dataUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const minTargetWidth = 1100;
        const scale = img.naturalWidth > 0 && img.naturalWidth < minTargetWidth
          ? Math.min(2, minTargetWidth / img.naturalWidth)
          : 1;
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        const imageData = ctx.getImageData(0, 0, w, h);
        const data = imageData.data;
        const contrast = 1.25;
        const intercept = 128 * (1 - contrast);

        for (let i = 0; i < data.length; i += 4) {
          const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          const boosted = Math.max(0, Math.min(255, gray * contrast + intercept));
          data[i] = boosted;
          data[i + 1] = boosted;
          data[i + 2] = boosted;
        }

        ctx.putImageData(imageData, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Tầng dự phòng OCR phía Client (lazy dynamic import `tesseract.js` chỉ tải khi toàn bộ cổng Vision trực tiếp fail).
 * Hỗ trợ tiếng Việt + tiếng Anh (`vie+eng`) và báo tiến độ `%` mượt mà lên giao diện.
 */
export async function extractTextFromImagesClient(
  images: Pick<ChatImageAttachment, 'dataUrl' | 'name'>[],
  onProgress?: (percent: number, statusText: string) => void,
): Promise<ClientOcrResult> {
  if (!images || images.length === 0) {
    return { text: '', confidence: 0 };
  }

  onProgress?.(5, 'Đang khởi tạo bộ đọc chữ tiếng Việt (OCR)...');

  const Tesseract = await import('tesseract.js');
  const total = images.length;
  const extractedParts: string[] = [];
  let confidenceSum = 0;

  let currentImgIndex = 0;
  const worker = await Tesseract.createWorker(['vie', 'eng'], 1, {
    logger: (m: { status?: string; progress?: number }) => {
      if (typeof m.progress === 'number') {
        const base = (currentImgIndex / total) * 100;
        const span = 100 / total;
        const pct = Math.min(99, Math.max(5, Math.round(base + m.progress * span)));
        const label =
          m.status === 'recognizing text'
            ? `Đang đọc chữ từ hình ảnh (${pct}%)...`
            : 'Đang tải bộ nhận diện chữ tiếng Việt (OCR)...';
        onProgress?.(pct, label);
      }
    },
  });

  try {
    for (let i = 0; i < total; i++) {
      currentImgIndex = i;
      const img = images[i];
      const prepared = await preprocessDataUrlForOcr(img.dataUrl);
      const { data } = await worker.recognize(prepared);
      const cleaned = (data.text || '')
        .replace(/\r\n/g, '\n')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

      if (cleaned) {
        extractedParts.push(
          total > 1 ? `--- Ảnh ${i + 1} (${img.name || 'image'}) ---\n${cleaned}` : cleaned,
        );
      }
      if (typeof data.confidence === 'number') {
        confidenceSum += data.confidence;
      }
    }
  } finally {
    await worker.terminate().catch(() => {});
  }

  onProgress?.(100, 'Đọc chữ từ ảnh hoàn tất, đang gửi cho Gia sư AI giải...');

  return {
    text: extractedParts.join('\n\n').trim(),
    confidence: total > 0 ? Math.round(confidenceSum / total) : 0,
  };
}
