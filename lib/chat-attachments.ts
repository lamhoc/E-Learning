/**
 * Tiện ích xử lý & nén ảnh đính kèm cho Gia sư AI (dùng chung cho Client & Types phía Server).
 * TUYỆT ĐỐI không đặt 'use client' hay 'server-only' để các API route import được types & hằng số an toàn.
 */

export type ApiImagePayload = {
  dataUrl: string;
  mimeType: string;
  name?: string;
};

export type ChatImageAttachment = ApiImagePayload & {
  id: string;
  name: string;
  sizeBytes: number;
};

export const MAX_IMAGES_PER_MESSAGE = 3;
export const MAX_RAW_IMAGE_FILE_BYTES = 25 * 1024 * 1024; // 25MB trước khi nén
export const DEFAULT_IMAGE_ONLY_PROMPT =
  'Hãy đọc nội dung trong hình ảnh này, phân tích chi tiết từng bước và chỉ ra lỗi sai (nếu là bài làm của mình).';

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif)$/i;

export function isSupportedImageFile(file: File): boolean {
  if (file.type && ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase())) {
    return true;
  }
  if (!file.type && IMAGE_EXT_RE.test(file.name || '')) {
    return true;
  }
  return false;
}

export function formatFileSizeKb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64 = dataUrl.slice(commaIdx + 1);
  return Math.floor((base64.length * 3) / 4);
}

export function toApiImagePayloads(images?: ChatImageAttachment[]): ApiImagePayload[] | undefined {
  if (!images || images.length === 0) return undefined;
  return images.slice(0, MAX_IMAGES_PER_MESSAGE).map((img) => ({
    dataUrl: img.dataUrl,
    mimeType: img.mimeType,
    name: img.name,
  }));
}

export function extractImagesFromDataTransfer(dt: DataTransfer | null): {
  imageFiles: File[];
  rejectedCount: number;
} {
  if (!dt) return { imageFiles: [], rejectedCount: 0 };

  const rawFiles: File[] = [];
  if (dt.items && dt.items.length > 0) {
    for (let i = 0; i < dt.items.length; i++) {
      const item = dt.items[i];
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file) rawFiles.push(file);
      }
    }
  } else if (dt.files && dt.files.length > 0) {
    for (let i = 0; i < dt.files.length; i++) {
      rawFiles.push(dt.files[i]);
    }
  }

  const imageFiles: File[] = [];
  let rejectedCount = 0;
  for (const file of rawFiles) {
    if (isSupportedImageFile(file)) {
      imageFiles.push(file);
    } else {
      rejectedCount += 1;
    }
  }
  return { imageFiles, rejectedCount };
}

function loadHtmlImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Không thể đọc tệp ảnh "${file.name || 'image'}".`));
    };
    img.src = objectUrl;
  });
}

function drawResizedToJpeg(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  maxDimension: number,
  quality: number,
): string {
  const longest = Math.max(srcWidth, srcHeight, 1);
  const scale = longest > maxDimension ? maxDimension / longest : 1;
  const targetW = Math.max(1, Math.round(srcWidth * scale));
  const targetH = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Trình duyệt không hỗ trợ xử lý ảnh Canvas 2D.');
  }

  // Tô nền trắng trước khi vẽ để ảnh PNG trong suốt không bị chuyển thành nền đen khi xuất JPEG
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, targetW, targetH);

  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Nén và tối ưu ảnh phía Client bằng <canvas> trước khi gửi lên API:
 * - Thu phóng cạnh dài tối đa 1280px (giữ chữ viết tay & công thức toán sắc nét)
 * - Xuất định dạng `image/jpeg` chất lượng 0.82 (tự hạ nhẹ nếu vượt 900KB để luôn an toàn dưới giới hạn payload 4.5MB)
 */
export async function compressImageToBase64(
  file: File,
  options?: { maxDimension?: number; quality?: number },
): Promise<ChatImageAttachment> {
  if (!isSupportedImageFile(file)) {
    throw new Error('Định dạng không hỗ trợ. Vui lòng chỉ chọn ảnh PNG, JPG, WEBP hoặc GIF.');
  }
  if (file.size > MAX_RAW_IMAGE_FILE_BYTES) {
    throw new Error(`Ảnh "${file.name}" vượt quá 25MB. Vui lòng chọn ảnh nhẹ hơn.`);
  }

  const maxDim = options?.maxDimension ?? 1280;
  const initialQuality = options?.quality ?? 0.82;

  let dataUrl = '';

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      try {
        dataUrl = drawResizedToJpeg(bitmap, bitmap.width, bitmap.height, maxDim, initialQuality);
        if (estimateDataUrlBytes(dataUrl) > 900 * 1024) {
          dataUrl = drawResizedToJpeg(bitmap, bitmap.width, bitmap.height, maxDim, 0.72);
        }
        if (estimateDataUrlBytes(dataUrl) > 1200 * 1024) {
          dataUrl = drawResizedToJpeg(bitmap, bitmap.width, bitmap.height, 1024, 0.68);
        }
      } finally {
        bitmap.close();
      }
    } catch {
      const htmlImg = await loadHtmlImageFromFile(file);
      dataUrl = drawResizedToJpeg(htmlImg, htmlImg.naturalWidth, htmlImg.naturalHeight, maxDim, initialQuality);
      if (estimateDataUrlBytes(dataUrl) > 900 * 1024) {
        dataUrl = drawResizedToJpeg(htmlImg, htmlImg.naturalWidth, htmlImg.naturalHeight, maxDim, 0.72);
      }
    }
  } else {
    const htmlImg = await loadHtmlImageFromFile(file);
    dataUrl = drawResizedToJpeg(htmlImg, htmlImg.naturalWidth, htmlImg.naturalHeight, maxDim, initialQuality);
    if (estimateDataUrlBytes(dataUrl) > 900 * 1024) {
      dataUrl = drawResizedToJpeg(htmlImg, htmlImg.naturalWidth, htmlImg.naturalHeight, maxDim, 0.72);
    }
  }

  const rawName = (file.name || '').trim();
  const baseName = rawName ? rawName.replace(/\.[^.]+$/, '') : `anh_${Date.now().toString().slice(-5)}`;
  const normalizedName = `${baseName}.jpg`;

  return {
    id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    dataUrl,
    mimeType: 'image/jpeg',
    name: normalizedName,
    sizeBytes: estimateDataUrlBytes(dataUrl),
  };
}
