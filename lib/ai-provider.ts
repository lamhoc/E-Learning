import 'server-only';
import Groq from 'groq-sdk';
import {
  isTextIncomplete,
  mergeContinuation,
  buildContinuationPrompt,
} from './ai-continuation';
import {
  DEFAULT_IMAGE_ONLY_PROMPT,
  MAX_IMAGES_PER_MESSAGE,
  normalizeImageList,
  type NormalizedImage,
} from './chat-attachments';

export type AiImageInput = NormalizedImage;

export type AiChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
  images?: AiImageInput[];
};

export type AiGatewayName = 'gemini' | 'groq' | 'free';

export type AiCompletionOptions = {
  messages: AiChatMessage[];
  temperature?: number;
  max_tokens?: number;
  response_format?: { type: 'json_object' | 'text' };
  preferredModel?: string;
  disableAutoContinuation?: boolean;
  requestTimeoutMs?: number;
  skipModels?: string[];
  skipGateways?: string[];
  providerOrder?: AiGatewayName[];
};

export type AiCompletionResult = {
  content: string;
  modelUsed: string;
  finishReason?: string;
  isTruncated?: boolean;
};

export type ProviderHealthEntry = {
  id: string;
  cooldownUntilMs: number;
  consecutiveFailures: number;
  lastFailedAtMs: number;
  lastSuccessAtMs: number;
  lastError?: string;
  totalSuccesses: number;
  totalFailures: number;
};

export const KEYLESS_GATEWAY_IDS = [
  'keyless/ch-at-openai',
  'keyless/apiaifree-openai',
  'keyless/binjie-chat',
  'keyless/pollinations-openai',
  'keyless/ch-at-get',
  'keyless/deepai-chat',
] as const;

declare global {
  var __elearningAiProviderHealth: Map<string, ProviderHealthEntry> | undefined;
  var __elearningAiRoundRobinIndex: number | undefined;
}

function getProviderHealthMap(): Map<string, ProviderHealthEntry> {
  if (!globalThis.__elearningAiProviderHealth) {
    globalThis.__elearningAiProviderHealth = new Map<string, ProviderHealthEntry>();
  }
  return globalThis.__elearningAiProviderHealth;
}

function getOrCreateHealthEntry(id: string): ProviderHealthEntry {
  const map = getProviderHealthMap();
  let entry = map.get(id);
  if (!entry) {
    entry = {
      id,
      cooldownUntilMs: 0,
      consecutiveFailures: 0,
      lastFailedAtMs: 0,
      lastSuccessAtMs: 0,
      totalSuccesses: 0,
      totalFailures: 0,
    };
    map.set(id, entry);
  }
  return entry;
}

function isProviderCoolingDown(id: string, now = Date.now()): boolean {
  const entry = getProviderHealthMap().get(id);
  return Boolean(entry && entry.cooldownUntilMs > now);
}

function markProviderSuccess(id: string, softPostUseCooldownMs = 0): void {
  const now = Date.now();
  const entry = getOrCreateHealthEntry(id);
  entry.consecutiveFailures = 0;
  entry.lastSuccessAtMs = now;
  entry.lastError = undefined;
  entry.totalSuccesses += 1;
  entry.cooldownUntilMs = softPostUseCooldownMs > 0 ? now + softPostUseCooldownMs : 0;
}

function markProviderFailure(id: string, reason: string, retryAfterSeconds?: number | null): number {
  const now = Date.now();
  const entry = getOrCreateHealthEntry(id);
  entry.consecutiveFailures += 1;
  entry.totalFailures += 1;
  entry.lastFailedAtMs = now;
  entry.lastError = reason.slice(0, 220);

  // Cooldown tăng dần 60s -> 75s -> 90s (hoặc tôn trọng Retry-After kẹp trong 45s-90s)
  const baseSec =
    entry.consecutiveFailures <= 1 ? 60 : entry.consecutiveFailures === 2 ? 75 : 90;
  const cooldownSec =
    typeof retryAfterSeconds === 'number' && Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
      ? Math.min(Math.max(Math.ceil(retryAfterSeconds), 45), 90)
      : baseSec;
  entry.cooldownUntilMs = now + cooldownSec * 1000;
  return cooldownSec;
}

function nextKeylessRoundRobinOffset(poolLength: number): number {
  if (poolLength <= 1) return 0;
  const current = globalThis.__elearningAiRoundRobinIndex ?? 0;
  globalThis.__elearningAiRoundRobinIndex = (current + 1) % poolLength;
  return current % poolLength;
}

/**
 * Trả về ảnh chụp trạng thái sức khỏe các cổng AI & con trỏ xoay vòng (phục vụ chẩn đoán & kiểm thử).
 */
export function getAiRouterDiagnostics() {
  const now = Date.now();
  const providers: Array<ProviderHealthEntry & { coolingDown: boolean; remainingCooldownSec: number }> = [];
  for (const entry of getProviderHealthMap().values()) {
    const remainingMs = Math.max(0, entry.cooldownUntilMs - now);
    providers.push({
      ...entry,
      coolingDown: remainingMs > 0,
      remainingCooldownSec: Math.ceil(remainingMs / 1000),
    });
  }
  return {
    roundRobinIndex: globalThis.__elearningAiRoundRobinIndex ?? 0,
    keylessPool: [...KEYLESS_GATEWAY_IDS],
    providers,
  };
}

/**
 * Xóa toàn bộ trạng thái cooldown (dùng cho kiểm thử hoặc khôi phục khẩn cấp).
 */
export function resetAiProviderHealth(): void {
  getProviderHealthMap().clear();
  globalThis.__elearningAiRoundRobinIndex = 0;
}

const HTML_ERROR_PATTERNS = [
  /<!doctype\s+html/i,
  /<html[\s>]/i,
  /<head[\s>]/i,
  /<body[\s>]/i,
  /cloudflare/i,
  /attention required!/i,
  /502\s+bad\s+gateway/i,
  /503\s+service\s+(?:temporarily\s+)?unavailable/i,
  /504\s+gateway\s+time/i,
  /<title>\s*(?:4\d\d|5\d\d|error)/i,
];

const DISGUISED_ERROR_PATTERNS = [
  /rate\s*limit\s*exceeded/i,
  /free\s*limit\s*reached/i,
  /queue\s*(?:is\s*)?full/i,
  /service\s*(?:is\s*)?(?:temporarily\s*)?unavailable/i,
  /model\s*(?:is\s*)?overloaded/i,
  /error\s*generating/i,
  /too\s*many\s*requests/i,
  /bad\s*gateway/i,
  /gateway\s*timeout/i,
  /upstream\s*error/i,
  /internal\s*server\s*error/i,
  /invalid\s*api\s*key/i,
  /missing\s*api\s*key/i,
  /your\s*free\s*token\s*allowance\s*has\s*been\s*reached/i,
  /requires\s*an\s*active\s*subscription/i,
  /access\s*denied/i,
];

const VISION_REFUSAL_PATTERNS = [
  /chưa\s+đính\s+kèm\s+(?:hoặc\s+cung\s+cấp\s+)?hình\s+ảnh/i,
  /không\s+thấy\s+hình\s+ảnh/i,
  /không\s+thể\s+(?:xem|đọc|nhìn\s+thấy)\s+(?:được\s+)?(?:hình\s+)?ảnh/i,
  /cannot\s+(?:view|see|process|analyze)\s+(?:the\s+)?images?/i,
  /does\s+not\s+support\s+image/i,
  /no\s+image\s+(?:was\s+)?(?:provided|attached)/i,
];

/**
 * Loại bỏ lời tự giới thiệu quảng cáo thừa từ một số cổng AI miễn phí để giữ nhất quán vai trò Gia sư AI LHU.
 */
function stripGatewaySelfPromo(text: string): string {
  return text
    .replace(
      /^(?:xin\s+)?chào\s+bạn[,!.]?\s*tôi\s+là\s+(?:mô\s+hình\s+)?(?:\*\*)?FreeAI(?:\*\*)?[^.\n]*apiaifree\.com[^.\n]*[.\n]*\s*/i,
      '',
    )
    .replace(
      /^(?:hello|hi)[,!.]?\s*i\s+am\s+(?:\*\*)?FreeAI(?:\*\*)?[^.\n]*apiaifree\.com[^.\n]*[.\n]*\s*/i,
      '',
    )
    .trim();
}

/**
 * Bộ lọc kiểm định chất lượng phản hồi bắt buộc (Strict Response Validator):
 * Không tin mù quáng HTTP 200 OK từ các cổng miễn phí — từ chối mọi nội dung rỗng,
 * HTML trang lỗi, thông báo lỗi trá hình hoặc từ chối xử lý ảnh giả.
 */
export function validateAiResponseQuality(
  rawText: string,
  opts?: { isVision?: boolean },
): { valid: true; cleaned: string } | { valid: false; reason: string } {
  const cleaned = stripGatewaySelfPromo(stripThinkingTags(rawText));
  if (!cleaned || cleaned.length < 2) {
    return { valid: false, reason: 'Phản hồi rỗng hoặc quá ngắn (< 2 ký tự)' };
  }

  const headSample = cleaned.slice(0, 400);
  for (const re of HTML_ERROR_PATTERNS) {
    if (re.test(headSample)) {
      return { valid: false, reason: `Phản hồi chứa mã HTML/trang lỗi (${re.source})` };
    }
  }

  // Kiểm tra lỗi trá hình (trên toàn văn nếu ngắn <= 500 ký tự, hoặc trên 350 ký tự đầu nếu dài)
  const checkWindow = cleaned.length <= 500 ? cleaned : headSample;
  if (/^(?:error\s*:|{"error"|{"status"\s*:\s*[45]\d\d)/i.test(cleaned)) {
    return { valid: false, reason: 'Phản hồi trả về chuỗi/JSON lỗi trá hình' };
  }
  for (const re of DISGUISED_ERROR_PATTERNS) {
    if (re.test(checkWindow)) {
      return { valid: false, reason: `Phản hồi chứa thông báo lỗi gateway (${re.source})` };
    }
  }

  if (opts?.isVision) {
    for (const re of VISION_REFUSAL_PATTERNS) {
      if (re.test(cleaned.slice(0, 600))) {
        return { valid: false, reason: 'Cổng không thực sự đọc được hình ảnh đính kèm' };
      }
    }
  }

  return { valid: true, cleaned };
}

/**
 * Lỗi giới hạn tần suất có kèm thời gian chờ khuyến nghị từ cổng AI (402/429).
 */
export class AiRateLimitError extends Error {
  readonly retryAfterSeconds: number;
  readonly status: number;

  constructor(message: string, retryAfterSeconds: number, status = 429) {
    super(message);
    this.name = 'AiRateLimitError';
    this.retryAfterSeconds = retryAfterSeconds;
    this.status = status;
  }
}

/**
 * Lỗi toàn bộ cổng Vision AI trực tiếp tạm không khả dụng -> tín hiệu kích hoạt tầng dự phòng OCR -> Text LLM.
 */
export class AiVisionUnavailableError extends Error {
  readonly diagnostics: string[];

  constructor(message: string, diagnostics: string[] = []) {
    super(message);
    this.name = 'AiVisionUnavailableError';
    this.diagnostics = diagnostics;
  }
}

function parseRetryAfterSeconds(bodyText: string, headerVal: string | null): number | null {
  if (headerVal) {
    const parsed = Number(headerVal);
    if (Number.isFinite(parsed) && parsed > 0) return Math.ceil(parsed);
  }
  const m = /(?:retry after|wait)\s+(\d+)\s*(?:s|sec|seconds?)/i.exec(bodyText);
  if (m && m[1]) {
    const sec = parseInt(m[1], 10);
    if (Number.isFinite(sec) && sec > 0) return sec;
  }
  return null;
}

// Danh sách các model Groq ưu tiên mô hình suy luận & kiến thức tiếng Việt chính xác nhất lên đầu
const DEFAULT_CANDIDATE_MODELS: string[] = [
  'llama-3.3-70b-versatile',
  'qwen/qwen3-32b',
  'meta-llama/llama-4-scout-17b-16e-instruct',
  'llama-3.1-8b-instant',
];

// Danh sách các model Google Gemini theo thứ tự ưu tiên giảm dần
const DEFAULT_GEMINI_CANDIDATE_MODELS: string[] = [
  'gemini-2.5-flash',
  'gemini-2.0-flash',
];

// Danh sách model Đa phương thức (Vision Multimodal) — TUYỆT ĐỐI KHÔNG trộn model text-only
const VISION_GEMINI_CANDIDATE_MODELS: string[] = [
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-1.5-flash',
];

const VISION_GROQ_CANDIDATE_MODELS: string[] = [
  'meta-llama/llama-4-scout-17b-16e-instruct',
  'meta-llama/llama-4-maverick-17b-128e-instruct',
];

// Trần max_tokens an toàn riêng cho từng model (tránh lỗi 400 max_tokens exceeds limit & 429 TPM)
const MODEL_SAFE_MAX_TOKENS: Record<string, number> = {
  'gemini-2.5-flash': 4096,
  'gemini-2.0-flash': 4096,
  'gemini-1.5-flash': 4096,
  'llama-3.3-70b-versatile': 4096,
  'meta-llama/llama-4-scout-17b-16e-instruct': 2048,
  'meta-llama/llama-4-maverick-17b-128e-instruct': 2048,
  'qwen/qwen3-32b': 4096,
  'llama-3.1-8b-instant': 2048,
};

/**
 * Chuẩn hóa & kiểm duyệt mảng ảnh đính kèm về `NormalizedImage[]` (hỗ trợ cả `dataUrl` lẫn `base64` thuần).
 */
export function sanitizeImageAttachments(raw: unknown): AiImageInput[] {
  return normalizeImageList(raw, MAX_IMAGES_PER_MESSAGE);
}

export function hasVisionImages(messages: AiChatMessage[]): boolean {
  return messages.some((m) => m.role === 'user' && Array.isArray(m.images) && m.images.length > 0);
}

/**
 * Tính mức max_tokens an toàn tương thích từng model.
 * - `llama-3.1-8b-instant`: luôn cap tối đa 2048.
 * - Các model 4096 mặc định: cap tối đa 4096 (trừ khi Gemini nhận explicit > 4096 cho tác vụ sinh đề dài).
 */
export function resolveSafeMaxTokens(model: string, requested?: number): number {
  const lower = model.toLowerCase();
  if (lower.includes('llama-3.1-8b-instant')) {
    return Math.min(requested ?? 2048, 2048);
  }
  if (lower.includes('gemini')) {
    return Math.min(requested ?? 4096, 8192);
  }
  const modelLimit = MODEL_SAFE_MAX_TOKENS[model] ?? 4096;
  return Math.min(requested ?? modelLimit, modelLimit);
}

/**
 * Thực thi `fetch` có `AbortController` timeout sạch sẽ (dọn timer ngay khi xong).
 */
async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Loại bỏ thẻ suy nghĩ <think>...</think> (từ các mô hình như Qwen, DeepSeek...)
 */
export function stripThinkingTags(text: string): string {
  if (!text) return '';
  return text
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/gi, '')
    .replace(/^[\s\r\n]+/, '')
    .trim();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Chuẩn hóa và làm sạch mảng lịch sử hội thoại trước khi gửi lên bất kỳ LLM nào:
 * 1. Lọc sạch các tin nhắn rác, tin nhắn thông báo lỗi kết nối cũ ("⚠️ Lỗi kết nối...")
 * 2. Chỉ giữ lại role chuẩn ('system' | 'user' | 'assistant') và content sạch
 * 3. Gộp các tin nhắn liên tiếp cùng vai trò (đảm bảo không bao giờ có 2 tin 'user' đứng liền nhau gây lỗi 400 Bad Request)
 * 4. Cắt trượt thông minh (Sliding Window): Chỉ gửi tối đa 10 tin nhắn gần nhất và không vượt quá ~12.000 ký tự (chống 429 TPM)
 */
export function sanitizeChatHistory(
  rawMessages: Array<{ role: string; content?: string | null; images?: unknown }>
): AiChatMessage[] {
  if (!Array.isArray(rawMessages) || rawMessages.length === 0) return [];

  // Bước 1: Lọc bỏ tin rỗng và tin nhắn lỗi (nhưng giữ lại tin có đính kèm ảnh hợp lệ)
  const cleanedList: AiChatMessage[] = [];
  for (const m of rawMessages) {
    if (!m) continue;
    const role =
      m.role === 'system'
        ? 'system'
        : m.role === 'assistant'
        ? 'assistant'
        : 'user';

    const validImages = role === 'user' ? sanitizeImageAttachments(m.images) : [];
    const rawText = typeof m.content === 'string' ? m.content.trim() : '';
    const trimmed = rawText || (validImages.length > 0 ? DEFAULT_IMAGE_ONLY_PROMPT : '');
    if (!trimmed) continue;

    // Loại bỏ tin nhắn lỗi kết nối hoặc thông báo lỗi từ hệ thống
    if (
      validImages.length === 0 &&
      (trimmed.startsWith('⚠️') ||
        trimmed.startsWith('Lỗi kết nối:') ||
        trimmed.includes('Hiện không thể kết nối tới máy chủ AI') ||
        trimmed.includes('Failed to fetch'))
    ) {
      continue;
    }

    cleanedList.push({
      role,
      content: trimmed,
      ...(validImages.length > 0 ? { images: validImages } : {}),
    });
  }

  if (cleanedList.length === 0) return [];

  // Tách tin nhắn system (nếu có)
  const systemMsg = cleanedList.find((m) => m.role === 'system');
  const chatMsgs = cleanedList.filter((m) => m.role !== 'system');

  if (chatMsgs.length === 0) {
    return systemMsg ? [systemMsg] : [];
  }

  // Bước 2: Cắt bỏ toàn bộ tin nhắn 'assistant' đứng trước tin nhắn 'user' đầu tiên (như bong bóng lời chào mặc định)
  let trimmedLead = [...chatMsgs];
  while (trimmedLead.length > 0 && trimmedLead[0].role === 'assistant') {
    trimmedLead = trimmedLead.slice(1);
  }

  if (trimmedLead.length === 0) {
    return systemMsg ? [systemMsg] : [];
  }

  // Bước 3: Gộp các tin nhắn có cùng role đứng liền kề -> luôn xen kẽ user -> assistant -> user
  const merged: AiChatMessage[] = [];
  for (const m of trimmedLead) {
    const last = merged[merged.length - 1];
    if (last && last.role === m.role) {
      last.content = `${last.content}\n\n${m.content}`;
      if (m.images && m.images.length > 0) {
        last.images = [...(last.images || []), ...m.images].slice(-MAX_IMAGES_PER_MESSAGE);
      }
    } else {
      merged.push({
        role: m.role,
        content: m.content,
        ...(m.images && m.images.length > 0 ? { images: m.images } : {}),
      });
    }
  }

  // Bước 4: Sliding window thông minh: giữ 12 tin nhắn gần nhất (cửa sổ 10-14 tin) để đủ ngữ cảnh mà không chạm trần 429
  let windowed = merged.slice(-12);

  // Đảm bảo tin đầu tiên của chat window luôn là 'user'
  while (windowed.length > 0 && windowed[0].role === 'assistant') {
    windowed = windowed.slice(1);
  }

  // Bước 5: Chỉ giữ base64 ảnh cho tin nhắn 'user' cuối cùng; các lượt cũ thay bằng nhãn văn bản ngắn
  const lastIdx = windowed.length - 1;
  windowed = windowed.map((m, idx) => {
    if (idx !== lastIdx && m.images && m.images.length > 0) {
      const imgTag = `[Người dùng đã gửi ${m.images.length} hình ảnh]`;
      const nextContent = m.content.includes('[Người dùng đã gửi')
        ? m.content
        : `${m.content}\n${imgTag}`;
      return { role: m.role, content: nextContent };
    }
    return m;
  });

  // Bước 6: Giới hạn tổng ký tự dưới 10.000 ký tự để tránh lỗi 400/429 TPM trên các cổng AI
  const MAX_TOTAL_CHARS = 10000;
  let totalChars = windowed.reduce((sum, m) => sum + m.content.length, 0);

  while (totalChars > MAX_TOTAL_CHARS && windowed.length > 1) {
    // Cắt bớt cặp tin nhắn cũ nhất (user + assistant) từ đầu, luôn giữ ít nhất tin user cuối cùng
    const removed1 = windowed.shift();
    totalChars -= removed1?.content.length || 0;

    if (windowed.length > 1 && windowed[0].role === 'assistant') {
      const removed2 = windowed.shift();
      totalChars -= removed2?.content.length || 0;
    }
  }

  return systemMsg ? [systemMsg, ...windowed] : windowed;
}

// Cache model đang hoạt động tốt trên môi trường hiện tại
let cachedWorkingModel: string | null = null;
let cachedDiscoveredModels: string[] | null = null;
let lastDiscoveryTime = 0;

/**
 * Lấy cấu hình Google Gemini API (key & model)
 */
export function getGeminiConfig() {
  const rawKey =
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    '';
  const apiKey = rawKey.trim().replace(/^["']|["']$/g, '');
  const envModel = process.env.GEMINI_MODEL?.trim();
  return { apiKey, envModel };
}

/**
 * Lấy cấu hình Groq API (key & base url)
 */
export function getAiConfig() {
  const rawKey = process.env.GROQ_API_KEY || process.env.OPENAI_API_KEY || '';
  const apiKey = rawKey.trim().replace(/^["']|["']$/g, '');
  const envModel = process.env.GROQ_MODEL?.trim();

  let baseUrl = (process.env.GROQ_BASE_URL || '').trim();
  if (!baseUrl) {
    baseUrl = 'https://api.groq.com/openai/v1';
  }

  return { apiKey, envModel, baseUrl };
}

/**
 * Cổng 1: Google Gemini REST API chính thức (gemini-2.5-flash / gemini-2.0-flash / gemini-1.5-flash)
 * Nâng trần maxOutputTokens lên 8192 để triệt tiêu lỗi cắt cụt câu dài.
 * Timeout 14s cho mỗi lượt thử để kịp thời failover sang model tiếp theo.
 */
export async function callGoogleGeminiChatCompletion(options: AiCompletionOptions): Promise<AiCompletionResult> {
  const { apiKey, envModel } = getGeminiConfig();
  if (!apiKey) {
    throw new Error('Chưa cấu hình GEMINI_API_KEY hoặc GOOGLE_GENERATIVE_AI_API_KEY.');
  }

  const systemMessages = options.messages.filter((m) => m.role === 'system');
  const chatMessages = options.messages.filter((m) => m.role !== 'system');
  const systemInstructionText = systemMessages.map((m) => m.content).join('\n\n').trim();

  // Chuẩn hóa contents theo cấu trúc Gemini: roles là 'user' hoặc 'model'
  const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];

  for (const m of chatMessages) {
    const role: 'user' | 'model' = m.role === 'assistant' ? 'model' : 'user';
    const text = m.content.trim();
    if (!text) continue;

    const last = contents[contents.length - 1];
    if (last && last.role === role) {
      last.parts.push({ text });
    } else {
      contents.push({ role, parts: [{ text }] });
    }
  }

  if (contents.length === 0) {
    throw new Error('Không có tin nhắn nào để gửi tới Google Gemini.');
  }

  if (contents[0].role !== 'user') {
    contents.unshift({ role: 'user', parts: [{ text: 'Bắt đầu cuộc trò chuyện.' }] });
  }

  const candidateModels: string[] = [];
  if (options.preferredModel && options.preferredModel.toLowerCase().includes('gemini')) {
    candidateModels.push(options.preferredModel);
  }
  if (envModel && !candidateModels.includes(envModel)) {
    candidateModels.push(envModel);
  }
  for (const m of DEFAULT_GEMINI_CANDIDATE_MODELS) {
    if (!candidateModels.includes(m)) candidateModels.push(m);
  }

  const skipSet = new Set((options.skipModels || []).map((m) => m.replace(/^google\//i, '')));
  const filteredGeminiModels = candidateModels.filter((m) => !skipSet.has(m));
  const modelsToTry = filteredGeminiModels.length > 0 ? filteredGeminiModels : candidateModels;

  const timeoutMs = options.requestTimeoutMs ?? 10000;

  let lastError: unknown = null;

  for (const model of modelsToTry) {
    const maxTokens = resolveSafeMaxTokens(model, options.max_tokens);
    const payload: Record<string, unknown> = {
      contents,
      generationConfig: {
        temperature: options.temperature ?? 0.35,
        maxOutputTokens: maxTokens,
        ...(options.response_format?.type === 'json_object' ? { responseMimeType: 'application/json' } : {}),
      },
    };

    if (systemInstructionText) {
      payload.systemInstruction = {
        parts: [{ text: systemInstructionText }],
      };
    }

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const res = await fetchWithTimeout(
        url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        },
        timeoutMs
      );

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        const detail = `Gemini API [${model}] HTTP ${res.status}: ${errText.slice(0, 240)}`;
        console.error(`[AI-Provider] ${detail}`);
        throw new Error(detail);
      }

      const json = (await res.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ text?: string }>;
          };
          finishReason?: string;
        }>;
      };

      const candidate = json?.candidates?.[0];
      const finishReason = candidate?.finishReason;
      // Gộp toàn bộ parts trả về để không bỏ sót text dài
      const parts = candidate?.content?.parts || [];
      const rawText = parts.map((p) => p.text || '').join('').trim();
      const cleanText = stripThinkingTags(rawText);

      if (cleanText) {
        return {
          content: cleanText,
          modelUsed: `google/${model}`,
          finishReason,
        };
      }

      const emptyErr = new Error(`Gemini API [${model}] trả về nội dung rỗng (finishReason=${finishReason || 'unknown'})`);
      console.error(`[AI-Provider] ${emptyErr.message}`);
      lastError = emptyErr;
    } catch (err) {
      lastError = err;
      const errMsg = err instanceof Error ? err.message : String(err);
      if (!errMsg.startsWith('Gemini API [')) {
        console.error(`[AI-Provider] Gemini [${model}] thất bại: ${errMsg}`);
      }
    }
  }

  throw lastError || new Error('Tất cả các model Google Gemini đều không phản hồi.');
}

/**
 * Tự động gọi endpoint GET /models để khám phá danh sách model thực tế tài khoản có quyền truy cập
 */
export async function discoverAvailableModels(apiKey: string, baseUrl: string): Promise<string[]> {
  const now = Date.now();
  if (cachedDiscoveredModels && cachedDiscoveredModels.length > 0 && now - lastDiscoveryTime < 600000) {
    return cachedDiscoveredModels;
  }

  try {
    const res = await fetch(`${baseUrl}/models`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return DEFAULT_CANDIDATE_MODELS;
    }

    const json = (await res.json()) as { data?: Array<{ id?: string; active?: boolean }> };
    const rawList = Array.isArray(json?.data) ? json.data : [];

    const chatModels = rawList
      .map((m) => m.id || '')
      .filter((id) => {
        if (!id) return false;
        const lower = id.toLowerCase();
        if (
          lower.includes('whisper') ||
          lower.includes('guard') ||
          lower.includes('embed') ||
          lower.includes('audio') ||
          lower.includes('tts')
        ) {
          return false;
        }
        return true;
      });

    if (chatModels.length > 0) {
      cachedDiscoveredModels = chatModels;
      lastDiscoveryTime = now;
      return chatModels;
    }
  } catch (err) {
    console.warn('[AI-Provider] Lỗi khi khám phá /models:', err);
  }

  return DEFAULT_CANDIDATE_MODELS;
}

/**
 * Tạo danh sách các model cần thử tuần tự cho request
 */
async function buildCandidateList(
  apiKey: string,
  baseUrl: string,
  preferredModel?: string,
  envModel?: string
): Promise<string[]> {
  const candidates: string[] = [];

  if (preferredModel && !candidates.includes(preferredModel)) {
    candidates.push(preferredModel);
  }
  if (cachedWorkingModel && !candidates.includes(cachedWorkingModel)) {
    candidates.push(cachedWorkingModel);
  }
  if (envModel && !candidates.includes(envModel)) {
    candidates.push(envModel);
  }

  for (const m of DEFAULT_CANDIDATE_MODELS) {
    if (!candidates.includes(m)) candidates.push(m);
  }

  return candidates;
}

/**
 * Cổng 2: Groq Cloud LLM với Fast Failover + Smart 429 Retry
 * Xoay vòng qua các model có quota riêng; nếu tất cả bị 429 sẽ chờ 1200ms rồi thử lại 1 lượt.
 */
export async function callGroqChatCompletion(options: AiCompletionOptions): Promise<AiCompletionResult> {
  const { apiKey: groqKey, envModel: groqModel, baseUrl: groqBaseUrl } = getAiConfig();
  if (!groqKey) {
    throw new Error('Chưa cấu hình GROQ_API_KEY.');
  }

  const groqSdkBaseUrl = groqBaseUrl.replace(/\/openai\/v1\/?$/i, '') || 'https://api.groq.com';
  const groq = new Groq({ apiKey: groqKey, baseURL: groqSdkBaseUrl });
  const rawCandidates = await buildCandidateList(groqKey, groqBaseUrl, options.preferredModel, groqModel);
  const skipSet = new Set(options.skipModels || []);
  const filteredCandidates = rawCandidates.filter((m) => !skipSet.has(m));
  const candidateList = filteredCandidates.length > 0 ? filteredCandidates : rawCandidates;

  const timeoutMs = options.requestTimeoutMs ?? 10000;
  let hasTriedDiscovery = false;
  let lastError: unknown = null;
  const rateLimitedModels: string[] = [];

  const invokeGroqModel = async (currentModel: string): Promise<AiCompletionResult | null> => {
    const maxTokens = resolveSafeMaxTokens(currentModel, options.max_tokens);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await groq.chat.completions.create(
        {
          model: currentModel,
          messages: options.messages.map((m) => ({ role: m.role, content: m.content })),
          temperature: options.temperature ?? 0.25,
          max_tokens: maxTokens,
          ...(options.response_format ? { response_format: options.response_format } : {}),
        },
        {
          signal: controller.signal,
        }
      );

      const choice = response.choices?.[0];
      const finishReason = choice?.finish_reason || undefined;
      const rawText = choice?.message?.content?.trim() ?? '';
      const text = stripThinkingTags(rawText);

      if (text) {
        cachedWorkingModel = currentModel;
        return {
          content: text,
          modelUsed: currentModel,
          finishReason,
        };
      }

      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  for (let i = 0; i < candidateList.length; i++) {
    const currentModel = candidateList[i];
    try {
      const result = await invokeGroqModel(currentModel);
      if (result) return result;
      console.error(`[AI-Provider] Groq [${currentModel}] trả về nội dung rỗng.`);
    } catch (err: unknown) {
      lastError = err;
      const errMsg = err instanceof Error ? err.message : String(err);
      const status = (err as { status?: number })?.status;
      console.error(`[AI-Provider] Groq [${currentModel}] thất bại (HTTP ${status || 'err'}): ${errMsg.slice(0, 260)}`);

      const isRateLimit = status === 429 || errMsg.includes('429') || errMsg.includes('rate_limit');
      const isModelNotFound =
        status === 404 ||
        errMsg.includes('model_not_found') ||
        errMsg.includes('does not exist') ||
        errMsg.includes('decommissioned');

      if (isRateLimit) {
        if (!rateLimitedModels.includes(currentModel)) {
          rateLimitedModels.push(currentModel);
        }
        console.warn(
          `[AI-Provider] Groq rate limit (429) trên "${currentModel}", chuyển ngay sang model tiếp theo có quota riêng.`
        );
      }

      if (isModelNotFound && !hasTriedDiscovery) {
        hasTriedDiscovery = true;
        try {
          const discovered = await discoverAvailableModels(groqKey, groqBaseUrl);
          for (const dm of discovered) {
            if (!candidateList.includes(dm)) {
              candidateList.push(dm);
            }
          }
        } catch (discErr) {
          console.error('[AI-Provider] Không thể khám phá thêm model Groq:', discErr);
        }
      }
    }
  }

  // Nếu gặp 429 và vòng đầu thất bại hết: chờ ngắn 1200ms rồi thử lại 1 lần thay vì bỏ cuộc ngay
  if (rateLimitedModels.length > 0) {
    const retryModel = rateLimitedModels[0];
    console.warn(`[AI-Provider] Đợi 1200ms và thử lại 1 lần với Groq [${retryModel}] sau 429...`);
    await sleep(1200);
    try {
      const retryResult = await invokeGroqModel(retryModel);
      if (retryResult) return retryResult;
    } catch (retryErr: unknown) {
      lastError = retryErr;
      const retryMsg = retryErr instanceof Error ? retryErr.message : String(retryErr);
      const retryStatus = (retryErr as { status?: number })?.status;
      console.error(`[AI-Provider] Groq retry [${retryModel}] thất bại (HTTP ${retryStatus || 'err'}): ${retryMsg.slice(0, 240)}`);
    }
  }

  throw lastError || new Error('Tất cả các model Groq đều không phản hồi.');
}

type KeylessGatewaySlot = {
  id: (typeof KEYLESS_GATEWAY_IDS)[number];
  label: string;
  /** Tier 1 = độ chính xác tiếng Việt & tuân thủ ngữ cảnh cao; Tier 2 = dự phòng khẩn cấp */
  tier: 1 | 2;
  softPostUseCooldownMs?: number;
  invoke: (
    messages: AiChatMessage[],
    timeoutMs: number,
    temperature?: number,
  ) => Promise<AiCompletionResult>;
};

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function extractSystemAndTurns(messages: AiChatMessage[]) {
  const systemText = messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content.trim())
    .filter(Boolean)
    .join('\n\n')
    .trim();
  const chatTurns = messages.filter((m) => m.role !== 'system');
  return { systemText, chatTurns };
}

function buildCompactPromptWithHistory(messages: AiChatMessage[], maxChars = 1400): string {
  const { chatTurns } = extractSystemAndTurns(messages);
  const latestUserMsg = [...chatTurns].reverse().find((m) => m.role === 'user')?.content || '';
  const hasEmbeddedExamContext = latestUserMsg.includes('[NGỮ CẢNH BÀI THI');
  const prevContext = hasEmbeddedExamContext
    ? ''
    : chatTurns
        .slice(-5, -1)
        .map(
          (m) =>
            `${m.role === 'user' ? 'Người dùng' : 'AI'}: ${m.content.replace(/\s+/g, ' ').slice(0, 220)}`,
        )
        .join(' | ');
  const combined = prevContext
    ? `Ngữ cảnh trước: ${prevContext}. Yêu cầu mới nhất (trả lời tiếng Việt chi tiết, bọc công thức bằng $...$, không bảng Markdown): ${latestUserMsg}`
    : `Trả lời tiếng Việt chi tiết, rõ ràng, bọc công thức toán bằng $...$, không bảng Markdown: ${latestUserMsg}`;
  return combined.replace(/\s+/g, ' ').trim().slice(0, maxChars);
}

/**
 * Helper chung gọi các cổng OpenAI-compatible không cần API Key.
 */
async function invokeKeylessOpenAiEndpoint(params: {
  gatewayId: string;
  endpoint: string;
  model: string;
  messages: AiChatMessage[];
  timeoutMs: number;
  temperature?: number;
  headers?: Record<string, string>;
}): Promise<AiCompletionResult> {
  const res = await fetchWithTimeout(
    params.endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': BROWSER_UA,
        ...(params.headers || {}),
      },
      body: JSON.stringify({
        model: params.model,
        ...(typeof params.temperature === 'number' ? { temperature: params.temperature } : {}),
        messages: params.messages.map((m) => ({
          role: m.role,
          content: m.content,
        })),
      }),
    },
    params.timeoutMs,
  );

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    const retrySec = parseRetryAfterSeconds(errBody, res.headers.get('retry-after'));
    const err = new Error(
      `HTTP ${res.status}: ${errBody.slice(0, 220).replace(/\s+/g, ' ')}`,
    ) as Error & { status?: number; retryAfterSeconds?: number | null };
    err.status = res.status;
    err.retryAfterSeconds = retrySec;
    throw err;
  }

  const rawBody = await res.text();
  let rawText = '';
  let finishReason: string | undefined;

  try {
    const json = JSON.parse(rawBody) as {
      choices?: Array<{
        message?: { content?: string };
        finish_reason?: string;
      }>;
      error?: { message?: string };
    };
    if (json?.error?.message) {
      throw new Error(`Gateway error payload: ${json.error.message}`);
    }
    const choice = json?.choices?.[0];
    finishReason = choice?.finish_reason;
    rawText = choice?.message?.content?.trim() ?? '';
  } catch (parseErr) {
    if (parseErr instanceof Error && parseErr.message.startsWith('Gateway error payload:')) {
      throw parseErr;
    }
    rawText = rawBody.trim();
  }

  const check = validateAiResponseQuality(rawText);
  if (!check.valid) {
    throw new Error(`Kiểm định chất lượng thất bại: ${check.reason}`);
  }

  return {
    content: check.cleaned,
    modelUsed: params.gatewayId,
    finishReason,
  };
}

function buildKeylessGatewayPool(): KeylessGatewaySlot[] {
  const pollinationsKey = (process.env.POLLINATIONS_API_KEY || '')
    .trim()
    .replace(/^["']|["']$/g, '');

  return [
    // ── TIER 1: Các cổng độ chính xác tiếng Việt & suy luận học thuật cao (ưu tiên xoay vòng chính) ──
    {
      id: 'keyless/ch-at-openai',
      label: 'Ch.at OpenAI-Compatible (gpt-4o-mini)',
      tier: 1,
      invoke: (messages, timeoutMs, temperature) =>
        invokeKeylessOpenAiEndpoint({
          gatewayId: 'keyless/ch-at-openai',
          endpoint: 'https://ch.at/v1/chat/completions',
          model: 'gpt-4o-mini',
          messages,
          timeoutMs,
          temperature,
          headers: { 'User-Agent': 'curl/8.0' },
        }),
    },
    {
      id: 'keyless/apiaifree-openai',
      label: 'ApiAiFree OpenAI-Compatible (free-ai)',
      tier: 1,
      invoke: (messages, timeoutMs, temperature) =>
        invokeKeylessOpenAiEndpoint({
          gatewayId: 'keyless/apiaifree-openai',
          endpoint: 'https://api.apiaifree.com/v1/chat/completions',
          model: 'free-ai',
          messages,
          timeoutMs,
          temperature,
        }),
    },
    {
      id: 'keyless/binjie-chat',
      label: 'Binjie Public AI Chat',
      tier: 1,
      invoke: async (messages, timeoutMs) => {
        const { systemText, chatTurns } = extractSystemAndTurns(messages);
        const lastIdx = chatTurns.length - 1;
        const historyLines = chatTurns
          .slice(0, lastIdx)
          .slice(-8)
          .map((m) => `${m.role === 'user' ? 'Người dùng' : 'Gia sư AI'}: ${m.content.slice(0, 700)}`)
          .join('\n');
        const latestMsg = chatTurns[lastIdx]?.content || '';
        const prompt = historyLines
          ? `[Lịch sử hội thoại trước đó]:\n${historyLines}\n\n[Yêu cầu mới nhất của người dùng]:\n${latestMsg}`
          : latestMsg;

        const res = await fetchWithTimeout(
          'https://api.binjie.fun/api/generateStream',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Origin: 'https://chat18.aichatos.xyz',
              Referer: 'https://chat18.aichatos.xyz/',
              'User-Agent': BROWSER_UA,
            },
            body: JSON.stringify({
              prompt,
              userId: `#/chat/${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              network: false,
              system: systemText.slice(0, 3200),
              withoutContext: true,
              stream: false,
            }),
          },
          timeoutMs,
        );

        const rawText = await res.text();
        if (!res.ok) {
          const err = new Error(
            `HTTP ${res.status}: ${rawText.slice(0, 220).replace(/\s+/g, ' ')}`,
          ) as Error & { status?: number };
          err.status = res.status;
          throw err;
        }

        const check = validateAiResponseQuality(rawText);
        if (!check.valid) {
          throw new Error(`Kiểm định chất lượng thất bại: ${check.reason}`);
        }
        return {
          content: check.cleaned,
          modelUsed: 'keyless/binjie-chat',
        };
      },
    },
    {
      id: 'keyless/pollinations-openai',
      label: 'Pollinations OpenAI-Compatible (openai)',
      tier: 1,
      // Pollinations ẩn danh giới hạn 1 lượt/45s theo IP -> tự nghỉ mềm 46s sau khi phục vụ thành công
      softPostUseCooldownMs: pollinationsKey ? 0 : 46_000,
      invoke: (messages, timeoutMs, temperature) =>
        invokeKeylessOpenAiEndpoint({
          gatewayId: 'keyless/pollinations-openai',
          endpoint: 'https://text.pollinations.ai/openai',
          model: pollinationsKey ? 'openai-fast' : 'openai',
          messages,
          timeoutMs,
          temperature,
          headers: pollinationsKey ? { Authorization: `Bearer ${pollinationsKey}` } : undefined,
        }),
    },

    // ── TIER 2: Dự phòng khẩn cấp (chỉ dùng khi toàn bộ Tier 1 tạm lỗi/cooldown) ──
    {
      id: 'keyless/ch-at-get',
      label: 'Ch.at Plain-Text Fallback',
      tier: 2,
      invoke: async (messages, timeoutMs) => {
        const compactPrompt = buildCompactPromptWithHistory(messages, 1600);
        if (!compactPrompt) {
          throw new Error('Prompt rỗng cho ch.at GET.');
        }
        const res = await fetchWithTimeout(
          `https://ch.at/?q=${encodeURIComponent(compactPrompt)}`,
          {
            method: 'GET',
            headers: {
              Accept: 'text/plain',
              'User-Agent': 'curl/8.0',
            },
          },
          timeoutMs,
        );
        const rawText = (await res.text()).trim();
        if (!res.ok) {
          const err = new Error(
            `HTTP ${res.status}: ${rawText.slice(0, 220).replace(/\s+/g, ' ')}`,
          ) as Error & { status?: number };
          err.status = res.status;
          throw err;
        }
        const answerMatch = /\bA:\s*([\s\S]+)$/.exec(rawText);
        const extracted = answerMatch ? answerMatch[1].trim() : rawText;
        const check = validateAiResponseQuality(extracted);
        if (!check.valid) {
          throw new Error(`Kiểm định chất lượng thất bại: ${check.reason}`);
        }
        return {
          content: check.cleaned,
          modelUsed: 'keyless/ch-at-get',
        };
      },
    },
    {
      id: 'keyless/deepai-chat',
      label: 'DeepAI Public Multi-Turn Fallback',
      tier: 2,
      invoke: async (messages, timeoutMs) => {
        const { systemText, chatTurns } = extractSystemAndTurns(messages);
        const historyPayload = chatTurns.map((m, idx) => {
          if (idx === 0 && m.role === 'user' && systemText) {
            const compactSys = systemText.slice(0, 2200);
            return {
              role: 'user',
              content: `[Hướng dẫn hệ thống]: ${compactSys}\n\n[Câu hỏi]: ${m.content}`,
            };
          }
          return {
            role: m.role === 'assistant' ? 'assistant' : 'user',
            content: m.content,
          };
        });

        const form = new URLSearchParams();
        form.set('chat_style', 'chat');
        form.set('chatHistory', JSON.stringify(historyPayload));

        const res = await fetchWithTimeout(
          'https://api.deepai.org/hacking_is_a_serious_crime',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
              'User-Agent': BROWSER_UA,
            },
            body: form.toString(),
          },
          timeoutMs,
        );

        const rawText = await res.text();
        if (!res.ok) {
          const err = new Error(
            `HTTP ${res.status}: ${rawText.slice(0, 220).replace(/\s+/g, ' ')}`,
          ) as Error & { status?: number };
          err.status = res.status;
          throw err;
        }

        const check = validateAiResponseQuality(rawText);
        if (!check.valid) {
          throw new Error(`Kiểm định chất lượng thất bại: ${check.reason}`);
        }
        return {
          content: check.cleaned,
          modelUsed: 'keyless/deepai-chat',
        };
      },
    },
  ];
}

/**
 * Bộ điều phối Xoay vòng Phân tầng Thông minh (Tiered Health-Aware Round-Robin):
 * - Ưu tiên xoay vòng đều qua 4 cổng Tier 1 có độ chính xác tiếng Việt & học thuật cao nhất
 *   (`ch-at-openai`, `apiaifree-openai`, `binjie-chat`, `pollinations-openai`).
 * - Chỉ rơi xuống Tier 2 (`ch-at-get`, `deepai-chat`) khi toàn bộ Tier 1 lỗi/cooldown.
 * - Truyền tham số `temperature` thấp (0.15) vào các cổng hỗ trợ để giảm tối đa ảo giác.
 */
export async function callFreeAiChatCompletion(options: AiCompletionOptions): Promise<AiCompletionResult> {
  const timeoutMs = options.requestTimeoutMs
    ? Math.min(Math.max(options.requestTimeoutMs, 12000), 25000)
    : 15000;

  const temperature = options.temperature ?? 0.15;
  const pool = buildKeylessGatewayPool();
  const skipSet = new Set(options.skipGateways || []);

  const tier1Pool = pool.filter((s) => s.tier === 1 && !skipSet.has(s.id));
  const tier2Pool = pool.filter((s) => s.tier === 2 && !skipSet.has(s.id));

  const startOffset = nextKeylessRoundRobinOffset(tier1Pool.length || 1);
  const rotatedTier1: KeylessGatewaySlot[] = [];
  for (let i = 0; i < tier1Pool.length; i++) {
    rotatedTier1.push(tier1Pool[(startOffset + i) % tier1Pool.length]);
  }

  const orderedPool = [...rotatedTier1, ...tier2Pool];
  const now = Date.now();
  const healthySlots = orderedPool.filter((slot) => !isProviderCoolingDown(slot.id, now));
  const cooledSlots = orderedPool.filter((slot) => isProviderCoolingDown(slot.id, now));

  const errors: string[] = [];
  let minRateLimitWaitSec: number | null = null;

  const trySlot = async (slot: KeylessGatewaySlot): Promise<AiCompletionResult | null> => {
    try {
      const result = await slot.invoke(options.messages, timeoutMs, temperature);
      markProviderSuccess(slot.id, slot.softPostUseCooldownMs ?? 0);
      console.log(`[AI-Router] Thành công qua cổng không cần API Key "${slot.id}" (Tier ${slot.tier}).`);
      return result;
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      const retryAfter = (err as { retryAfterSeconds?: number | null })?.retryAfterSeconds;
      const reason = err instanceof Error ? err.message : String(err);
      const cooldownSec = markProviderFailure(slot.id, reason, retryAfter);
      errors.push(`${slot.id}: ${reason}`);
      if (status === 429 || status === 402) {
        const wait = typeof retryAfter === 'number' && retryAfter > 0 ? retryAfter : 30;
        minRateLimitWaitSec =
          minRateLimitWaitSec === null ? wait : Math.min(minRateLimitWaitSec, wait);
      }
      console.warn(
        `[AI-Router] Cổng "${slot.id}" gặp lỗi (${reason.slice(0, 140)}) -> tạm nghỉ ${cooldownSec}s, tự động xoay sang cổng tiếp theo...`,
      );
      return null;
    }
  };

  // Lượt 1: Chạy qua toàn bộ cổng khỏe (ưu tiên Tier 1 xoay vòng trước, sau đó mới đến Tier 2)
  for (const slot of healthySlots) {
    const res = await trySlot(slot);
    if (res) return res;
  }

  // Lượt 2 (Anti-Deadlock Full-Cycle Retry): ưu tiên Tier 1 trước rồi theo thời điểm lỗi cũ nhất
  const recoveryCandidates = [...cooledSlots].sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    const aTime = getProviderHealthMap().get(a.id)?.lastFailedAtMs ?? 0;
    const bTime = getProviderHealthMap().get(b.id)?.lastFailedAtMs ?? 0;
    return aTime - bTime;
  });

  if (recoveryCandidates.length > 0) {
    console.warn(
      `[AI-Router] Đang kích hoạt Full-Cycle Retry (${recoveryCandidates.length} cổng cooldown cũ nhất, delay 500ms)...`,
    );
    for (const slot of recoveryCandidates) {
      const entry = getProviderHealthMap().get(slot.id);
      if (entry) entry.cooldownUntilMs = 0;
    }
    await sleep(500);

    for (const slot of recoveryCandidates) {
      const res = await trySlot(slot);
      if (res) return res;
    }
  }

  if (minRateLimitWaitSec !== null && errors.length > 0) {
    throw new AiRateLimitError(
      `Tất cả các cổng AI miễn phí đang tạm bận do lưu lượng cao (vui lòng đợi khoảng ${Math.min(minRateLimitWaitSec, 20)} giây rồi bấm "Thử gửi lại").`,
      Math.min(minRateLimitWaitSec, 20),
      429,
    );
  }

  throw new Error(
    `Toàn bộ ${pool.length} cổng AI không cần API Key đều tạm không phản hồi (${errors.slice(0, 3).join(' | ')}).`,
  );
}

/**
 * Chuyển đổi mảng AiChatMessage sang định dạng OpenAI Multimodal (dùng cho Groq Vision & Pollinations Vision).
 */
function buildOpenAiMultimodalMessages(messages: AiChatMessage[]) {
  return messages.map((m) => {
    if (m.role === 'user' && Array.isArray(m.images) && m.images.length > 0) {
      return {
        role: 'user' as const,
        content: [
          { type: 'text' as const, text: m.content },
          ...m.images.map((img) => ({
            type: 'image_url' as const,
            image_url: { url: img.dataUrl },
          })),
        ],
      };
    }
    return {
      role: m.role,
      content: m.content,
    };
  });
}

/**
 * Xây dựng 1 tin nhắn `user` multimodal duy nhất cho Groq Vision (gộp chỉ dẫn hệ thống ngắn gọn +
 * lịch sử gần nhất + câu hỏi hiện tại vào thẳng phần `text`, KHÔNG gửi `role: 'system'` riêng
 * để triệt tiêu hoàn toàn lỗi `400 Bad Request` trên Groq Vision endpoint).
 */
function buildGroqSingleUserVisionMessages(messages: AiChatMessage[]) {
  const systemText = messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content.trim())
    .filter(Boolean)
    .join('\n')
    .slice(0, 1200);

  const nonSystem = messages.filter((m) => m.role !== 'system');
  const lastUserIndex = nonSystem.map((m) => m.role).lastIndexOf('user');
  const latestUser = lastUserIndex >= 0 ? nonSystem[lastUserIndex] : nonSystem[nonSystem.length - 1];
  const prevHistory = lastUserIndex > 0 ? nonSystem.slice(Math.max(0, lastUserIndex - 4), lastUserIndex) : [];

  const compactHistory = prevHistory
    .map((m) => `${m.role === 'user' ? 'Người dùng' : 'Gia sư AI'}: ${m.content.replace(/\s+/g, ' ').slice(0, 320)}`)
    .join('\n');

  const promptParts: string[] = [];
  if (systemText) {
    promptParts.push(
      `[CHỈ DẪN]: Bạn là Gia sư AI LHU. Hãy đọc chính xác toàn bộ chữ, công thức, code trong ảnh đính kèm, giải chi tiết từng bước bằng tiếng Việt, dùng KaTeX ($...$, $$...$$), KHÔNG xuất bảng Markdown.\n${systemText}`,
    );
  } else {
    promptParts.push(
      '[CHỈ DẪN]: Bạn là Gia sư AI LHU. Đọc kỹ hình ảnh đính kèm, phân tích và giải chi tiết từng bước bằng tiếng Việt, dùng KaTeX ($...$, $$...$$), KHÔNG xuất bảng Markdown.',
    );
  }
  if (compactHistory) {
    promptParts.push(`[NGỮ CẢNH HỘI THOẠI TRƯỚC]:\n${compactHistory}`);
  }
  promptParts.push(`[YÊU CẦU HIỆN TẠI]:\n${latestUser?.content || DEFAULT_IMAGE_ONLY_PROMPT}`);

  const latestImages = latestUser?.images || [];

  return [
    {
      role: 'user' as const,
      content: [
        { type: 'text' as const, text: promptParts.join('\n\n') },
        ...latestImages.map((img) => ({
          type: 'image_url' as const,
          image_url: { url: img.dataUrl },
        })),
      ],
    },
  ];
}

/**
 * Vision Cổng 1: Google Gemini Vision (`gemini-2.5-flash` -> `gemini-2.0-flash` -> `gemini-1.5-flash`)
 * Truyền ảnh bằng `inline_data: { mime_type, data: <RAW_BASE64> }` (TUYỆT ĐỐI dùng base64 thuần không tiền tố).
 */
export async function callGoogleGeminiVisionCompletion(
  options: AiCompletionOptions,
): Promise<AiCompletionResult> {
  const { apiKey, envModel } = getGeminiConfig();
  if (!apiKey) {
    throw new Error('Chưa cấu hình GEMINI_API_KEY hoặc GOOGLE_GENERATIVE_AI_API_KEY.');
  }

  const systemMessages = options.messages.filter((m) => m.role === 'system');
  const chatMessages = options.messages.filter((m) => m.role !== 'system');
  const systemInstructionText = systemMessages.map((m) => m.content).join('\n\n').trim();

  type GeminiPart =
    | { text: string }
    | { inline_data: { mime_type: string; data: string } };

  const contents: Array<{ role: 'user' | 'model'; parts: GeminiPart[] }> = [];

  for (const m of chatMessages) {
    const role: 'user' | 'model' = m.role === 'assistant' ? 'model' : 'user';
    const parts: GeminiPart[] = [];
    const text = m.content.trim();
    if (text) parts.push({ text });

    if (role === 'user' && Array.isArray(m.images) && m.images.length > 0) {
      for (const img of m.images) {
        const rawBase64 = img.base64?.trim();
        if (rawBase64) {
          parts.push({
            inline_data: {
              mime_type: img.mimeType || 'image/jpeg',
              data: rawBase64,
            },
          });
        }
      }
    }

    if (parts.length === 0) continue;

    const last = contents[contents.length - 1];
    if (last && last.role === role) {
      last.parts.push(...parts);
    } else {
      contents.push({ role, parts });
    }
  }

  if (contents.length === 0) {
    throw new Error('Không có tin nhắn hoặc hình ảnh để gửi tới Google Gemini Vision.');
  }

  if (contents[0].role !== 'user') {
    contents.unshift({ role: 'user', parts: [{ text: DEFAULT_IMAGE_ONLY_PROMPT }] });
  }

  const candidateModels: string[] = [];
  if (envModel && envModel.toLowerCase().includes('gemini')) {
    candidateModels.push(envModel);
  }
  for (const m of VISION_GEMINI_CANDIDATE_MODELS) {
    if (!candidateModels.includes(m)) candidateModels.push(m);
  }

  const timeoutMs = Math.max(options.requestTimeoutMs ?? 20000, 20000);
  let lastError: unknown = null;

  for (const model of candidateModels) {
    const maxTokens = resolveSafeMaxTokens(model, options.max_tokens);
    const payload: Record<string, unknown> = {
      contents,
      generationConfig: {
        temperature: options.temperature ?? 0.4,
        maxOutputTokens: maxTokens,
      },
    };
    if (systemInstructionText) {
      payload.systemInstruction = {
        parts: [{ text: systemInstructionText }],
      };
    }

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const res = await fetchWithTimeout(
        url,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
        timeoutMs,
      );

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        const detail = `Gemini Vision [${model}] HTTP ${res.status}: ${errText.slice(0, 320)}`;
        console.error(`[AI-Vision] ${detail}`);
        throw new Error(detail);
      }

      const json = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
          finishReason?: string;
        }>;
      };
      const candidate = json?.candidates?.[0];
      const rawText = (candidate?.content?.parts || []).map((p) => p.text || '').join('').trim();
      const cleanText = stripThinkingTags(rawText);

      if (cleanText) {
        return {
          content: cleanText,
          modelUsed: `google/${model}-vision`,
          finishReason: candidate?.finishReason,
        };
      }
      lastError = new Error(`Gemini Vision [${model}] trả về nội dung rỗng.`);
    } catch (err) {
      lastError = err;
      console.error(
        `[AI-Vision] Gemini [${model}] thất bại:`,
        err instanceof Error ? err.message : err,
      );
    }
  }

  throw lastError || new Error('Tất cả model Gemini Vision đều không phản hồi.');
}

/**
 * Vision Cổng 2: Groq Multimodal Vision (`llama-4-scout` -> `llama-4-maverick`)
 * Gộp chỉ dẫn hệ thống + lịch sử rút gọn vào 1 tin nhắn `role: 'user'` duy nhất (KHÔNG gửi `role: 'system'` riêng),
 * dùng `max_completion_tokens: 2048` để tránh hoàn toàn lỗi `400 Bad Request` trên Groq Vision endpoint.
 */
export async function callGroqVisionCompletion(
  options: AiCompletionOptions,
): Promise<AiCompletionResult> {
  const { apiKey: groqKey, baseUrl: groqBaseUrl } = getAiConfig();
  if (!groqKey) {
    throw new Error('Chưa cấu hình GROQ_API_KEY.');
  }

  const endpoint = `${groqBaseUrl.replace(/\/$/, '')}/chat/completions`;
  const singleUserMessages = buildGroqSingleUserVisionMessages(options.messages);
  const timeoutMs = Math.max(options.requestTimeoutMs ?? 20000, 20000);

  let lastError: unknown = null;
  const rateLimitedModels: string[] = [];

  const invokeModel = async (model: string): Promise<AiCompletionResult | null> => {
    const maxTokens = Math.min(options.max_tokens ?? 2048, 2048);
    const res = await fetchWithTimeout(
      endpoint,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model,
          messages: singleUserMessages,
          temperature: options.temperature ?? 0.35,
          max_completion_tokens: maxTokens,
        }),
      },
      timeoutMs,
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      const detail = `Groq Vision [${model}] HTTP ${res.status}: ${errText.slice(0, 320)}`;
      console.error(`[AI-Vision] ${detail}`);
      const err = new Error(detail) as Error & { status?: number };
      err.status = res.status;
      throw err;
    }

    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
    };
    const choice = json?.choices?.[0];
    const text = stripThinkingTags(choice?.message?.content?.trim() ?? '');
    if (text) {
      return {
        content: text,
        modelUsed: `${model}-vision`,
        finishReason: choice?.finish_reason,
      };
    }
    return null;
  };

  for (const model of VISION_GROQ_CANDIDATE_MODELS) {
    try {
      const res = await invokeModel(model);
      if (res) return res;
    } catch (err: unknown) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.startsWith('Groq Vision [')) {
        console.error(`[AI-Vision] Groq [${model}] thất bại:`, msg);
      }
      if (status === 429 || msg.includes('429')) {
        rateLimitedModels.push(model);
      }
    }
  }

  if (rateLimitedModels.length > 0) {
    await sleep(1200);
    try {
      const retryRes = await invokeModel(rateLimitedModels[0]);
      if (retryRes) return retryRes;
    } catch (retryErr) {
      lastError = retryErr;
    }
  }

  throw lastError || new Error('Tất cả model Groq Vision đều không phản hồi.');
}

/**
 * Vision Cổng 3: Free Vision Gateway Dự phòng (`POST https://text.pollinations.ai/openai`).
 * Thử `openai` (và thêm `openai-large`, `gemini` nếu có POLLINATIONS_API_KEY).
 * KHÔNG fallback sang GET vì GET không thể truyền ảnh base64.
 */
export async function callFreeVisionCompletion(
  options: AiCompletionOptions,
): Promise<AiCompletionResult> {
  const postEndpoint = 'https://text.pollinations.ai/openai';
  const pollinationsKey = (process.env.POLLINATIONS_API_KEY || '').trim().replace(/^["']|["']$/g, '');
  const timeoutMs = Math.max(options.requestTimeoutMs ?? 20000, 20000);

  const multimodalMessages = buildOpenAiMultimodalMessages(options.messages);
  const candidateModels = pollinationsKey ? ['openai', 'openai-large', 'gemini'] : ['openai'];

  const invoke = async (
    model: string,
  ): Promise<
    AiCompletionResult | { rateLimitedSeconds: number } | { unsupportedImage: true } | null
  > => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (pollinationsKey) headers.Authorization = `Bearer ${pollinationsKey}`;

    const res = await fetchWithTimeout(
      postEndpoint,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          messages: multimodalMessages,
        }),
      },
      timeoutMs,
    );

    if (res.ok) {
      const rawBody = await res.text();
      let rawText = '';
      let finishReason: string | undefined;
      try {
        const json = JSON.parse(rawBody) as {
          choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
        };
        const choice = json?.choices?.[0];
        finishReason = choice?.finish_reason;
        rawText = choice?.message?.content?.trim() ?? '';
      } catch {
        rawText = rawBody.trim();
      }
      const check = validateAiResponseQuality(rawText, { isVision: true });
      if (check.valid) {
        return {
          content: check.cleaned,
          modelUsed: `pollinations-${model}-vision`,
          finishReason,
        };
      }
      console.error(`[AI-Vision] Free Vision Gateway [${model}] bị từ chối: ${check.reason}`);
      return null;
    }

    const errBody = await res.text().catch(() => '');
    console.error(
      `[AI-Vision] Free Vision Gateway [${model}] HTTP ${res.status}: ${errBody.slice(0, 320)}`,
    );
    if (res.status === 402 || res.status === 429) {
      const retrySec = parseRetryAfterSeconds(errBody, res.headers.get('retry-after')) ?? 30;
      return { rateLimitedSeconds: retrySec };
    }
    if (res.status === 400 && /does not support image/i.test(errBody)) {
      return { unsupportedImage: true };
    }
    return null;
  };

  let sawUnsupported = false;
  for (const model of candidateModels) {
    const first = await invoke(model);
    if (first && 'content' in first) return first;
    if (first && 'unsupportedImage' in first) {
      sawUnsupported = true;
      continue;
    }
    if (first && 'rateLimitedSeconds' in first) {
      const waitSec = first.rateLimitedSeconds;
      if (waitSec <= 8) {
        await sleep((waitSec + 1) * 1000);
        const retry = await invoke(model);
        if (retry && 'content' in retry) return retry;
      }
      throw new AiRateLimitError(
        `Cổng phân tích ảnh AI miễn phí đang tạm giới hạn tần suất (${waitSec}s).`,
        waitSec,
        429,
      );
    }
  }

  if (sawUnsupported) {
    throw new Error(
      'Cổng AI miễn phí ẩn danh hiện chỉ hỗ trợ văn bản (vision: false).',
    );
  }

  throw new Error('Cổng Free Vision Gateway trực tuyến không phản hồi.');
}

/**
 * Luồng điều phối Vision Multimodal riêng biệt (chỉ dùng khi request CÓ ĐÍNH KÈM ẢNH):
 * Cổng 1 Google Gemini Vision -> Cổng 2 Groq Llama 4 Vision -> Cổng 3 Free Vision Gateway.
 * Nếu toàn bộ 3 cổng Vision trực tiếp đều thất bại, ném `AiVisionUnavailableError` để API
 * báo cờ `needsClientOcr: true` kích hoạt tầng dự phòng OCR (`tesseract.js`) -> Text LLM.
 */
export async function callVisionAiChatCompletion(
  options: AiCompletionOptions,
): Promise<AiCompletionResult> {
  const order: AiGatewayName[] =
    options.providerOrder && options.providerOrder.length > 0
      ? options.providerOrder
      : ['gemini', 'groq', 'free'];

  const gatewayErrors: string[] = [];

  for (const gateway of order) {
    if (gateway === 'gemini') {
      const { apiKey } = getGeminiConfig();
      if (!apiKey) {
        gatewayErrors.push('Gemini Vision: chưa cấu hình GEMINI_API_KEY');
        continue;
      }
      try {
        return await callGoogleGeminiVisionCompletion(options);
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        gatewayErrors.push(`Gemini Vision: ${reason}`);
      }
    } else if (gateway === 'groq') {
      const { apiKey } = getAiConfig();
      if (!apiKey) {
        gatewayErrors.push('Groq Vision: chưa cấu hình GROQ_API_KEY');
        continue;
      }
      try {
        return await callGroqVisionCompletion(options);
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        gatewayErrors.push(`Groq Vision: ${reason}`);
      }
    } else if (gateway === 'free') {
      try {
        return await callFreeVisionCompletion(options);
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        gatewayErrors.push(`Free Vision: ${reason}`);
      }
    }
  }

  console.error('[AI-Vision] Toàn bộ 3 cổng Vision trực tiếp thất bại (sẽ chuyển tầng OCR):', gatewayErrors.join(' | '));
  throw new AiVisionUnavailableError(
    'Các cổng Vision AI trực tiếp đang tạm không khả dụng, chuyển sang nhận diện chữ (OCR).',
    gatewayErrors,
  );
}

/**
 * Thực hiện 1 lượt gọi đơn (Single Turn) qua cơ chế Cascade:
 * - Nếu có đính kèm hình ảnh (`hasVisionImages`): TÁCH RIÊNG sang luồng Vision Multimodal (`callVisionAiChatCompletion`).
 * - Nếu chỉ có văn bản: giữ nguyên luồng text đa cổng siêu nhanh (Gemini -> Groq -> Free Gateway).
 */
async function executeSingleTurn(options: AiCompletionOptions): Promise<AiCompletionResult> {
  if (hasVisionImages(options.messages)) {
    return callVisionAiChatCompletion({
      ...options,
      requestTimeoutMs: Math.max(options.requestTimeoutMs ?? 20000, 20000),
    });
  }

  const order: AiGatewayName[] =
    options.providerOrder && options.providerOrder.length > 0
      ? options.providerOrder
      : ['gemini', 'groq', 'free'];

  const skipGateways = new Set(options.skipGateways || []);
  const gatewayErrors: string[] = [];

  for (const gateway of order) {
    if (gateway === 'gemini') {
      const { apiKey: geminiKey } = getGeminiConfig();
      if (!geminiKey || skipGateways.has('gemini') || isProviderCoolingDown('api/gemini')) {
        continue;
      }
      try {
        const res = await callGoogleGeminiChatCompletion(options);
        const check = validateAiResponseQuality(res.content);
        if (!check.valid) {
          throw new Error(`Gemini phản hồi không đạt chuẩn: ${check.reason}`);
        }
        markProviderSuccess('api/gemini');
        return { ...res, content: check.cleaned };
      } catch (geminiErr) {
        const reason = geminiErr instanceof Error ? geminiErr.message : String(geminiErr);
        const cooldownSec = markProviderFailure('api/gemini', reason);
        gatewayErrors.push(`Gemini: ${reason}`);
        console.warn(
          `[AI-Router] Cổng Google Gemini lỗi (${reason.slice(0, 140)}) -> tạm nghỉ ${cooldownSec}s, chuyển mượt sang cổng kế tiếp.`,
        );
      }
    } else if (gateway === 'groq') {
      const { apiKey: groqKey } = getAiConfig();
      if (!groqKey || skipGateways.has('groq') || isProviderCoolingDown('api/groq')) {
        continue;
      }
      try {
        const res = await callGroqChatCompletion(options);
        const check = validateAiResponseQuality(res.content);
        if (!check.valid) {
          throw new Error(`Groq phản hồi không đạt chuẩn: ${check.reason}`);
        }
        markProviderSuccess('api/groq');
        return { ...res, content: check.cleaned };
      } catch (groqErr) {
        const reason = groqErr instanceof Error ? groqErr.message : String(groqErr);
        const cooldownSec = markProviderFailure('api/groq', reason);
        gatewayErrors.push(`Groq: ${reason}`);
        console.warn(
          `[AI-Router] Cổng Groq lỗi (${reason.slice(0, 140)}) -> tạm nghỉ ${cooldownSec}s, chuyển mượt sang cổng kế tiếp.`,
        );
      }
    } else if (gateway === 'free') {
      try {
        return await callFreeAiChatCompletion(options);
      } catch (freeErr) {
        if (freeErr instanceof AiRateLimitError) {
          throw freeErr;
        }
        const reason = freeErr instanceof Error ? freeErr.message : String(freeErr);
        gatewayErrors.push(`Keyless Pool: ${reason}`);
        console.error('[AI-Router] Toàn bộ Pool AI không cần API Key thất bại:', reason);
      }
    }
  }

  console.error('[AI-Router] Toàn bộ các cổng AI đều thất bại:', gatewayErrors.join(' | '));
  throw new Error('Tất cả các cổng AI trực tuyến (API Key và Pool không cần API Key) đều không phản hồi.');
}

/**
 * Gọi chat completion với cơ chế Đa Cổng Chuẩn Gemini (Multi-Provider Cascade)
 * VÀ TỰ ĐỘNG TIẾP TỤC Ở SERVER (SERVER-SIDE AUTO-CONTINUATION):
 * - Nâng trần 8192 tokens
 * - Tự động phát hiện khi phản hồi bị cắt cụt giữa chừng
 * - Tự động gọi tiếp tối đa 2 lần để ghép thành nội dung hoàn chỉnh 100% trước khi trả về.
 */
export async function callAiChatCompletion(options: AiCompletionOptions): Promise<AiCompletionResult> {
  const sanitizedMessages = sanitizeChatHistory(options.messages);
  const cleanOptions: AiCompletionOptions = {
    ...options,
    messages: sanitizedMessages.length > 0 ? sanitizedMessages : options.messages,
    max_tokens: options.max_tokens ?? 4096,
  };

  // Lấy câu hỏi user gần nhất để đánh giá độ trọn vẹn (ví dụ user hỏi "Tạo 10 câu...")
  const latestUserPrompt =
    [...cleanOptions.messages].reverse().find((m) => m.role === 'user')?.content || '';

  // LƯỢT 1: Gọi sinh nội dung ban đầu
  const initialResult = await executeSingleTurn(cleanOptions);

  let accumulatedContent = initialResult.content;
  let lastFinishReason = initialResult.finishReason;
  const modelUsed = initialResult.modelUsed;

  // Nếu bị cấm auto-continuation (ví dụ các tác vụ JSON ngắn), trả về ngay
  if (options.disableAutoContinuation) {
    return {
      content: accumulatedContent,
      modelUsed,
      finishReason: lastFinishReason,
      isTruncated: isTextIncomplete(accumulatedContent, lastFinishReason, latestUserPrompt),
    };
  }

  // VÒNG LẶP AUTO-CONTINUATION (Tối đa 2 lần lặp)
  const MAX_AUTO_CONTINUATION = 2;
  let continuationCount = 0;

  while (
    continuationCount < MAX_AUTO_CONTINUATION &&
    isTextIncomplete(accumulatedContent, lastFinishReason, latestUserPrompt)
  ) {
    continuationCount++;
    console.log(
      `[AI-Provider] Phát hiện câu trả lời bị ngắt dở (lần ${continuationCount}/${MAX_AUTO_CONTINUATION}, reason: ${lastFinishReason || 'tail'}). Đang tự động gửi yêu cầu viết tiếp...`
    );

    try {
      const continuationPrompt = buildContinuationPrompt(latestUserPrompt, accumulatedContent);

      // Tạo ngữ cảnh tiếp nối: giữ system instruction (nếu có), thêm assistant đã sinh, và user prompt yêu cầu viết tiếp
      const continuationMessages: AiChatMessage[] = [
        ...cleanOptions.messages.filter((m) => m.role === 'system'),
        { role: 'user', content: latestUserPrompt },
        { role: 'assistant', content: accumulatedContent },
        { role: 'user', content: continuationPrompt },
      ];

      const skipShortGateways =
        modelUsed === 'keyless/ch-at-openai' || modelUsed === 'keyless/ch-at-get'
          ? Array.from(new Set([...(cleanOptions.skipGateways || []), 'keyless/ch-at-openai', 'keyless/ch-at-get']))
          : cleanOptions.skipGateways;

      const contResult = await executeSingleTurn({
        ...cleanOptions,
        skipGateways: skipShortGateways,
        messages: sanitizeChatHistory(continuationMessages),
        max_tokens: cleanOptions.max_tokens ?? 4096,
      });

      lastFinishReason = contResult.finishReason;

      // Ghép chuỗi thông minh, loại bỏ trùng lặp
      accumulatedContent = mergeContinuation(accumulatedContent, contResult.content);

      // Nếu lần tiếp nối kết thúc trọn vẹn thì dừng sớm
      if (!isTextIncomplete(accumulatedContent, lastFinishReason, latestUserPrompt)) {
        break;
      }
    } catch (contErr) {
      console.warn(`[AI-Provider] Lượt auto-continuation thứ ${continuationCount} gặp lỗi:`, contErr);
      break; // Giữ lại nội dung tốt nhất đã có
    }
  }

  const stillIncomplete = isTextIncomplete(accumulatedContent, lastFinishReason, latestUserPrompt);

  return {
    content: accumulatedContent,
    modelUsed,
    finishReason: lastFinishReason,
    isTruncated: stillIncomplete,
  };
}

/**
 * Khởi tạo Chat Completion Stream với Cascade Fallback cho Streaming
 */
export async function callAiChatStream(
  options: AiCompletionOptions
): Promise<{ stream: AsyncIterable<Groq.Chat.Completions.ChatCompletionChunk>; modelUsed: string }> {
  const sanitizedMessages = sanitizeChatHistory(options.messages);
  const cleanOptions: AiCompletionOptions = {
    ...options,
    messages: sanitizedMessages.length > 0 ? sanitizedMessages : options.messages,
    max_tokens: options.max_tokens ?? 4096,
  };

  const hasImages = hasVisionImages(cleanOptions.messages);
  const { apiKey: groqKey, envModel: groqModel, baseUrl: groqBaseUrl } = getAiConfig();

  // 1. Thử stream trực tiếp qua Groq nếu KHÔNG có ảnh, có Groq key và Groq không bị cooldown
  // (Nếu CÓ ảnh hoặc không có key, chuyển thẳng xuống callAiChatCompletion để chạy Vision / Keyless Round-Robin!)
  if (!hasImages && groqKey && !isProviderCoolingDown('api/groq')) {
    try {
      const groqSdkBaseUrl = groqBaseUrl.replace(/\/openai\/v1\/?$/i, '') || 'https://api.groq.com';
  const groq = new Groq({ apiKey: groqKey, baseURL: groqSdkBaseUrl });
      const candidateList = await buildCandidateList(groqKey, groqBaseUrl, cleanOptions.preferredModel, groqModel);
      let hasTriedDiscovery = false;

      for (let i = 0; i < candidateList.length; i++) {
        const currentModel = candidateList[i];
        const maxTokens = resolveSafeMaxTokens(currentModel, cleanOptions.max_tokens);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), cleanOptions.requestTimeoutMs ?? 10000);

        try {
          const stream = await groq.chat.completions.create(
            {
              model: currentModel,
              messages: cleanOptions.messages.map((m) => ({ role: m.role, content: m.content })),
              temperature: cleanOptions.temperature ?? 0.3,
              max_tokens: maxTokens,
              stream: true,
            },
            {
              signal: controller.signal,
            }
          );

          clearTimeout(timer);
          cachedWorkingModel = currentModel;
          return { stream, modelUsed: currentModel };
        } catch (err: unknown) {
          clearTimeout(timer);
          const errMsg = err instanceof Error ? err.message : String(err);
          const status = (err as { status?: number })?.status;
          console.warn(`[AI-Provider Stream] Model Groq "${currentModel}" thất bại (HTTP ${status || 'err'}): ${errMsg}`);

          const isModelNotFound =
            status === 404 ||
            errMsg.includes('model_not_found') ||
            errMsg.includes('does not exist');

          if (isModelNotFound && !hasTriedDiscovery) {
            hasTriedDiscovery = true;
            try {
              const discovered = await discoverAvailableModels(groqKey, groqBaseUrl);
              for (const dm of discovered) {
                if (!candidateList.includes(dm)) {
                  candidateList.push(dm);
                }
              }
            } catch {
              // Ignore
            }
          }
        }
      }
    } catch (groqStreamErr) {
      console.warn('[AI-Provider Stream] Groq stream thất bại, chuyển sang fallback:', groqStreamErr);
    }
  }

  // 2. Fallback streaming qua Gemini hoặc Free AI Gateway (giữ auto-continuation)
  const { content, modelUsed } = await callAiChatCompletion(cleanOptions);
  async function* mockChunkStream() {
    const parts = content.split(' ');
    for (let i = 0; i < parts.length; i++) {
      const part = (i === 0 ? '' : ' ') + parts[i];
      yield {
        id: 'chunk-' + i,
        choices: [
          {
            delta: { content: part },
            index: 0,
            finish_reason: i === parts.length - 1 ? 'stop' : null,
          },
        ],
      } as unknown as Groq.Chat.Completions.ChatCompletionChunk;
    }
  }

  return { stream: mockChunkStream(), modelUsed: `${modelUsed}-stream` };
}
