/**
 * Tiện ích xử lý, chuẩn hóa (`NormalizedImage`) & nén ảnh đính kèm cho Gia sư AI.
 * TUYỆT ĐỐI không đặt 'use client' hay 'server-only' để cả Client lẫn Server API dùng chung an toàn.
 */

export type NormalizedImage = {
  /** VD: 'image/jpeg' hoặc 'image/png' */
  mimeType: string;
  /** CHỈ chứa chuỗi base64 thuần (ĐÃ CẮT bỏ tiền tố 'data:image/...;base64,') */
  base64: string;
  /** Đầy đủ 'data:image/jpeg;base64,...' */
  dataUrl: string;
  name?: string;
};

export type ApiImagePayload = {
  dataUrl?: string;
  base64?: string;
  mimeType?: string;
  name?: string;
};

export type ChatImageAttachment = NormalizedImage & {
  id: string;
  name: string;
  sizeBytes: number;
};

export const MAX_IMAGES_PER_MESSAGE = 3;
export const MAX_RAW_IMAGE_FILE_BYTES = 25 * 1024 * 1024; // 25MB trước khi nén
export const MAX_SINGLE_IMAGE_BASE64_CHARS = 3_500_000; // ~2.5MB sau base64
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
const DATA_URL_PREFIX_RE = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,/i;
const RAW_BASE64_RE = /^[A-Za-z0-9+/=]+$/;

function normalizeMimeType(mime?: string | null): string | null {
  if (!mime) return null;
  const lower = String(mime).trim().toLowerCase();
  if (lower === 'image/jpg') return 'image/jpeg';
  if (ALLOWED_IMAGE_MIME_TYPES.has(lower)) return lower;
  return null;
}

/**
 * Chuẩn hóa 1 đối tượng ảnh bất kỳ từ Frontend (`dataUrl` hoặc `base64` thuần) về `NormalizedImage`.
 * Tự động chống lặp tiền tố (`data:image/jpeg;base64,data:image/...`) và chống thiếu tiền tố.
 */
export function normalizeImageInput(raw: unknown): NormalizedImage | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const rawDataUrl = typeof obj.dataUrl === 'string' ? obj.dataUrl.trim() : '';
  const rawBase64Field = typeof obj.base64 === 'string' ? obj.base64.trim() : '';
  let source = rawDataUrl || rawBase64Field;
  if (!source) return null;

  let detectedMime: string | null = normalizeMimeType(
    typeof obj.mimeType === 'string' ? obj.mimeType : null,
  );

  // Tách sạch 1 hoặc nhiều lần lặp tiền tố `data:image/...;base64,` nếu có
  let guard = 0;
  while (DATA_URL_PREFIX_RE.test(source) && guard < 4) {
    const match = DATA_URL_PREFIX_RE.exec(source);
    if (match?.[1]) {
      detectedMime = normalizeMimeType(match[1]) ?? detectedMime;
      source = source.slice(match[0].length).trim();
    }
    guard += 1;
  }

  // Nếu vẫn bắt đầu bằng `data:` nhưng không phải ảnh hợp lệ (VD `data:text/html;base64,...`) -> từ chối
  if (/^data:/i.test(source)) return null;

  const cleanBase64 = source.replace(/\s+/g, '');
  if (
    cleanBase64.length < 20 ||
    cleanBase64.length > MAX_SINGLE_IMAGE_BASE64_CHARS ||
    !RAW_BASE64_RE.test(cleanBase64)
  ) {
    return null;
  }

  // Suy đoán mimeType từ magic bytes base64 nếu client không gửi kèm tiền tố hoặc mimeType
  if (!detectedMime) {
    if (cleanBase64.startsWith('/9j/')) detectedMime = 'image/jpeg';
    else if (cleanBase64.startsWith('iVBORw0KGgo')) detectedMime = 'image/png';
    else if (cleanBase64.startsWith('R0lGOD')) detectedMime = 'image/gif';
    else if (cleanBase64.startsWith('UklGR')) detectedMime = 'image/webp';
    else return null;
  }

  const name =
    typeof obj.name === 'string' && obj.name.trim()
      ? obj.name.trim().slice(0, 120)
      : undefined;

  return {
    mimeType: detectedMime,
    base64: cleanBase64,
    dataUrl: `data:${detectedMime};base64,${cleanBase64}`,
    ...(name ? { name } : {}),
  };
}

/**
 * Chuẩn hóa danh sách ảnh từ `body.images` hoặc `messages[i].images` (tối đa `MAX_IMAGES_PER_MESSAGE` ảnh).
 */
export function normalizeImageList(
  raw: unknown,
  maxCount = MAX_IMAGES_PER_MESSAGE,
): NormalizedImage[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const results: NormalizedImage[] = [];
  const seenBase64 = new Set<string>();

  for (const item of raw) {
    if (results.length >= maxCount) break;
    const normalized = normalizeImageInput(item);
    if (!normalized) continue;
    // Khử trùng nếu client gửi cùng ảnh ở cả body.images lẫn lastMessage.images
    const fingerprint = `${normalized.mimeType}:${normalized.base64.slice(0, 64)}:${normalized.base64.length}`;
    if (seenBase64.has(fingerprint)) continue;
    seenBase64.add(fingerprint);
    results.push(normalized);
  }

  return results;
}

/**
 * Tạo prompt sạch kết hợp văn bản trích xuất từ OCR với câu hỏi gốc của người dùng
 * để chuyển sang lõi Text LLM đa cổng khi các cổng Vision trực tiếp tạm ngưng.
 */
export function buildOcrPromptMessage(ocrText: string, originalUserPrompt: string): string {
  const cleanPrompt = (originalUserPrompt.trim() || DEFAULT_IMAGE_ONLY_PROMPT).slice(0, 2500);
  const maxOcrLen = Math.max(1000, 7200 - cleanPrompt.length);
  const cleanOcr = ocrText.trim().slice(0, maxOcrLen);
  return `[NỘI DUNG ĐỌC ĐƯỢC TỪ HÌNH ẢNH BẰNG OCR - HÃY PHÂN TÍCH VÀ GIẢI TRỰC TIẾP DỰA TRÊN NỘI DUNG NÀY]\n${cleanOcr}\n\n[YÊU CẦU CỦA NGƯỜI DÙNG]: ${cleanPrompt}`;
}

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
  if (commaIdx === -1) return Math.floor((dataUrl.length * 3) / 4);
  const base64 = dataUrl.slice(commaIdx + 1);
  return Math.floor((base64.length * 3) / 4);
}

export function toApiImagePayloads(images?: ChatImageAttachment[]): NormalizedImage[] | undefined {
  if (!images || images.length === 0) return undefined;
  return images.slice(0, MAX_IMAGES_PER_MESSAGE).map((img) => ({
    mimeType: img.mimeType,
    base64: img.base64,
    dataUrl: img.dataUrl,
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
 * - Cạnh dài tối đa `1024px`, chất lượng JPEG `0.8` (~80KB–250KB, sắc nét và an toàn dưới giới hạn 4MB của Groq & Next.js).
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

  const maxDim = options?.maxDimension ?? 1024;
  const initialQuality = options?.quality ?? 0.8;

  let dataUrl = '';

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      try {
        dataUrl = drawResizedToJpeg(bitmap, bitmap.width, bitmap.height, maxDim, initialQuality);
        if (estimateDataUrlBytes(dataUrl) > 650 * 1024) {
          dataUrl = drawResizedToJpeg(bitmap, bitmap.width, bitmap.height, maxDim, 0.7);
        }
        if (estimateDataUrlBytes(dataUrl) > 950 * 1024) {
          dataUrl = drawResizedToJpeg(bitmap, bitmap.width, bitmap.height, 896, 0.68);
        }
      } finally {
        bitmap.close();
      }
    } catch {
      const htmlImg = await loadHtmlImageFromFile(file);
      dataUrl = drawResizedToJpeg(htmlImg, htmlImg.naturalWidth, htmlImg.naturalHeight, maxDim, initialQuality);
      if (estimateDataUrlBytes(dataUrl) > 650 * 1024) {
        dataUrl = drawResizedToJpeg(htmlImg, htmlImg.naturalWidth, htmlImg.naturalHeight, maxDim, 0.7);
      }
    }
  } else {
    const htmlImg = await loadHtmlImageFromFile(file);
    dataUrl = drawResizedToJpeg(htmlImg, htmlImg.naturalWidth, htmlImg.naturalHeight, maxDim, initialQuality);
    if (estimateDataUrlBytes(dataUrl) > 650 * 1024) {
      dataUrl = drawResizedToJpeg(htmlImg, htmlImg.naturalWidth, htmlImg.naturalHeight, maxDim, 0.7);
    }
  }

  const rawName = (file.name || '').trim();
  const baseName = rawName ? rawName.replace(/\.[^.]+$/, '') : `anh_${Date.now().toString().slice(-5)}`;
  const normalizedName = `${baseName}.jpg`;
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : dataUrl;

  return {
    id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    mimeType: 'image/jpeg',
    base64,
    dataUrl,
    name: normalizedName,
    sizeBytes: estimateDataUrlBytes(dataUrl),
  };
}
