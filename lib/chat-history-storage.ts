'use client';

import type { ChatImageAttachment } from '@/lib/chat-attachments';
import { estimateDataUrlBytes } from '@/lib/chat-attachments';

export type PersistedChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  images?: ChatImageAttachment[];
  ocrContext?: string;
  isTruncated?: boolean;
};

type StoredConversationRecord = {
  storageKey: string;
  updatedAt: number;
  messages: PersistedChatMessage[];
};

const IDB_NAME = 'elearning_ai_chat_db_v1';
const IDB_VERSION = 1;
const IDB_STORE = 'conversations';
const STORAGE_KEY_PREFIX = 'elearning_ai_chat_v1';
const MAX_PERSISTED_MESSAGES = 80;
const MAX_THUMBNAIL_BYTES = 40 * 1024; // <= 40KB cho mỗi ảnh thumbnail lưu bền vững

/**
 * Tạo khóa định danh duy nhất phân tách tuyệt đối theo Người dùng & Ngữ cảnh:
 * `elearning_ai_chat_v1::${userIdentifier}::${chatScope}`
 */
export function buildChatStorageKey(userIdentifier: string, chatScope: string): string {
  const safeUser = (userIdentifier || '').trim().toLowerCase();
  const safeScope = (chatScope || 'default').trim().toLowerCase();
  return `${STORAGE_KEY_PREFIX}::${safeUser}::${safeScope}`;
}

function isBrowser(): boolean {
  return typeof window !== 'undefined';
}

function openHistoryDb(): Promise<IDBDatabase | null> {
  if (!isBrowser() || typeof window.indexedDB === 'undefined') {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'storageKey' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet(storageKey: string): Promise<StoredConversationRecord | null> {
  const db = await openHistoryDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(storageKey);
      req.onsuccess = () => {
        const val = req.result as StoredConversationRecord | undefined;
        resolve(val && Array.isArray(val.messages) ? val : null);
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onabort = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function idbPut(record: StoredConversationRecord): Promise<boolean> {
  const db = await openHistoryDb();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(record);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
      tx.onabort = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

async function idbDelete(storageKey: string): Promise<void> {
  const db = await openHistoryDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.delete(storageKey);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

/**
 * Nén ảnh đính kèm về thumbnail JPEG nhẹ (<= 40KB) trước khi lưu lịch sử bền vững
 * để đảm bảo không bao giờ gây tràn bộ nhớ (`QuotaExceededError`) kể cả trên localStorage.
 */
async function compressImageForHistory(img: ChatImageAttachment): Promise<ChatImageAttachment> {
  if (!img?.dataUrl) return img;
  if (estimateDataUrlBytes(img.dataUrl) <= MAX_THUMBNAIL_BYTES) {
    return img;
  }
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return img;
  }

  return new Promise((resolve) => {
    const htmlImg = new Image();
    htmlImg.onload = () => {
      try {
        const steps: Array<{ maxDim: number; quality: number }> = [
          { maxDim: 520, quality: 0.65 },
          { maxDim: 400, quality: 0.55 },
          { maxDim: 300, quality: 0.45 },
          { maxDim: 220, quality: 0.38 },
        ];

        let bestDataUrl = img.dataUrl;
        for (const step of steps) {
          const longest = Math.max(htmlImg.naturalWidth, htmlImg.naturalHeight, 1);
          const scale = longest > step.maxDim ? step.maxDim / longest : 1;
          const w = Math.max(1, Math.round(htmlImg.naturalWidth * scale));
          const h = Math.max(1, Math.round(htmlImg.naturalHeight * scale));

          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) break;

          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'medium';
          ctx.drawImage(htmlImg, 0, 0, w, h);

          const candidate = canvas.toDataURL('image/jpeg', step.quality);
          bestDataUrl = candidate;
          if (estimateDataUrlBytes(candidate) <= MAX_THUMBNAIL_BYTES) {
            break;
          }
        }

        const commaIdx = bestDataUrl.indexOf(',');
        const base64 = commaIdx !== -1 ? bestDataUrl.slice(commaIdx + 1) : bestDataUrl;
        resolve({
          ...img,
          mimeType: 'image/jpeg',
          base64,
          dataUrl: bestDataUrl,
          sizeBytes: estimateDataUrlBytes(bestDataUrl),
        });
      } catch {
        resolve(img);
      }
    };
    htmlImg.onerror = () => resolve(img);
    htmlImg.src = img.dataUrl;
  });
}

function sanitizePersistedMessages(raw: unknown): PersistedChatMessage[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: PersistedChatMessage[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const role = rec.role === 'assistant' ? 'assistant' : rec.role === 'user' ? 'user' : null;
    if (!role) continue;

    const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id : `msg-${cleaned.length}`;
    const content = typeof rec.content === 'string' ? rec.content : '';
    const images = Array.isArray(rec.images)
      ? (rec.images.filter(
          (img) =>
            img &&
            typeof img === 'object' &&
            typeof (img as ChatImageAttachment).dataUrl === 'string' &&
            (img as ChatImageAttachment).dataUrl.startsWith('data:image/'),
        ) as ChatImageAttachment[])
      : undefined;

    if (!content.trim() && (!images || images.length === 0)) continue;

    cleaned.push({
      id,
      role,
      content,
      ...(images && images.length > 0 ? { images } : {}),
      ...(typeof rec.ocrContext === 'string' && rec.ocrContext.trim()
        ? { ocrContext: rec.ocrContext }
        : {}),
      ...(rec.isTruncated === true ? { isTruncated: true } : {}),
    });
  }

  return cleaned.slice(-MAX_PERSISTED_MESSAGES);
}

function writeLocalStorageSafe(storageKey: string, record: StoredConversationRecord): void {
  if (!isBrowser()) return;

  try {
    window.localStorage.setItem(storageKey, JSON.stringify(record));
    return;
  } catch {
    // Nếu chạm trần QuotaExceededError: tự động rút gọn ảnh của các tin cũ nhất, giữ nguyên 100% text + nhãn [Ảnh đính kèm]
  }

  const trimmedMessages = record.messages.map((m) => ({ ...m }));
  for (let i = 0; i < trimmedMessages.length; i++) {
    const msg = trimmedMessages[i];
    if (msg.images && msg.images.length > 0) {
      const label = msg.images.length > 1 ? `[${msg.images.length} ảnh đính kèm]` : '[Ảnh đính kèm]';
      const nextContent = msg.content.includes('ảnh đính kèm')
        ? msg.content
        : `${msg.content}${msg.content.trim() ? '\n' : ''}${label}`;
      trimmedMessages[i] = {
        ...msg,
        content: nextContent,
        images: undefined,
      };
      try {
        window.localStorage.setItem(
          storageKey,
          JSON.stringify({ ...record, messages: trimmedMessages }),
        );
        return;
      } catch {
        // Tiếp tục rút gọn ảnh ở tin kế tiếp
      }
    }
  }

  // Fallback cuối: chỉ lưu 20 tin nhắn text gần nhất để không bao giờ crash UI
  try {
    const textOnly = trimmedMessages.slice(-20).map((m) => ({ ...m, images: undefined }));
    window.localStorage.setItem(storageKey, JSON.stringify({ ...record, messages: textOnly }));
  } catch {
    // Bỏ qua an toàn nếu trình duyệt chặn hoàn toàn localStorage (đã có IndexedDB làm chính)
  }
}

function readLocalStorageSafe(storageKey: string): StoredConversationRecord | null {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredConversationRecord | null;
    if (!parsed || !Array.isArray(parsed.messages)) return null;
    return {
      storageKey,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
      messages: sanitizePersistedMessages(parsed.messages),
    };
  } catch {
    return null;
  }
}

/**
 * Đọc lịch sử chat bền vững (ưu tiên IndexedDB, fallback sang localStorage).
 * Chỉ gọi trong `useEffect` phía Client để đảm bảo 0 lỗi Hydration Mismatch.
 */
export async function loadChatHistory(
  userIdentifier: string,
  chatScope: string,
): Promise<PersistedChatMessage[]> {
  if (!isBrowser() || !userIdentifier.trim()) return [];
  const storageKey = buildChatStorageKey(userIdentifier, chatScope);

  try {
    const [idbRec, lsRec] = await Promise.all([
      idbGet(storageKey),
      Promise.resolve(readLocalStorageSafe(storageKey)),
    ]);

    if (idbRec && lsRec) {
      const chosen = idbRec.updatedAt >= lsRec.updatedAt ? idbRec : lsRec;
      return sanitizePersistedMessages(chosen.messages);
    }
    if (idbRec) {
      return sanitizePersistedMessages(idbRec.messages);
    }
    if (lsRec) {
      return sanitizePersistedMessages(lsRec.messages);
    }
  } catch {
    // Fallback im lặng nếu storage lỗi
  }

  return [];
}

/**
 * Lưu lịch sử chat bền vững (nén thumbnail ảnh <= 40KB, ghi IndexedDB + fallback localStorage an toàn).
 */
export async function saveChatHistory(
  userIdentifier: string,
  chatScope: string,
  messages: PersistedChatMessage[],
): Promise<void> {
  if (!isBrowser() || !userIdentifier.trim()) return;
  const storageKey = buildChatStorageKey(userIdentifier, chatScope);

  const sanitized = sanitizePersistedMessages(messages);
  if (sanitized.length === 0) {
    await clearChatHistory(userIdentifier, chatScope);
    return;
  }

  try {
    const compressedMessages: PersistedChatMessage[] = await Promise.all(
      sanitized.map(async (msg) => {
        if (!msg.images || msg.images.length === 0) return msg;
        const thumbs = await Promise.all(msg.images.map((img) => compressImageForHistory(img)));
        return { ...msg, images: thumbs };
      }),
    );

    const record: StoredConversationRecord = {
      storageKey,
      updatedAt: Date.now(),
      messages: compressedMessages,
    };

    await idbPut(record);
    writeLocalStorageSafe(storageKey, record);
  } catch {
    // Không bao giờ làm crash giao diện chat nếu storage bị chặn
  }
}

/**
 * Xóa sạch hoàn toàn lịch sử chat tương ứng với `userIdentifier + chatScope`
 * khỏi CẢ IndexedDB lẫn localStorage (chỉ gọi khi người dùng bấm "Đoạn chat mới").
 */
export async function clearChatHistory(
  userIdentifier: string,
  chatScope: string,
): Promise<void> {
  if (!isBrowser() || !userIdentifier.trim()) return;
  const storageKey = buildChatStorageKey(userIdentifier, chatScope);

  try {
    await idbDelete(storageKey);
  } catch {
    // Bỏ qua lỗi IndexedDB
  }

  try {
    window.localStorage.removeItem(storageKey);
  } catch {
    // Bỏ qua lỗi localStorage
  }
}
