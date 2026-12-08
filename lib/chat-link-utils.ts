/**
 * Bộ tiện ích chuẩn hóa, kiểm duyệt an toàn XSS và trích xuất liên kết HTTP/HTTPS
 * cho toàn bộ hệ thống AI Chat (Isomorphic — dùng chung Client & Server).
 */

const SAFE_PROTOCOL_RE = /^https?:\/\//i;
const SIMPLE_TRAILING_PUNCT = new Set(['.', ',', ';', ':', '!', '?', "'", '"', '”', '’', '»', '…', '。', '，']);

/**
 * Kiểm tra chuỗi URL có sử dụng giao thức an toàn (chỉ cho phép http:// hoặc https://).
 * Chặn tuyệt đối javascript:, data:, vbscript:, file:, blob:...
 */
export function isSafeHttpUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const cleaned = rawUrl.trim().replace(/^<+|>+$/g, '').trim();
  if (!SAFE_PROTOCOL_RE.test(cleaned)) return false;

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      // Cho phép localhost ở dev nếu cần, còn lại yêu cầu tên miền hợp lệ có dấu chấm
      if (parsed.hostname !== 'localhost') return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Chuyển đổi URL thô (kể cả chứa ký tự tiếng Việt Unicode) thành href chuẩn RFC-3986 an toàn.
 * Trả về null nếu protocol không an toàn hoặc URL hỏng.
 */
export function toSafeHref(rawUrl: string): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  let cleaned = rawUrl
    .trim()
    .replace(/^<+|>+$/g, '')
    .replace(/&amp;/gi, '&')
    .trim();

  if (!SAFE_PROTOCOL_RE.test(cleaned)) return null;

  try {
    // `new URL()` tự encode ký tự Unicode tiếng Việt mà KHÔNG double-encode chuỗi %XX đã có
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname || (!parsed.hostname.includes('.') && parsed.hostname !== 'localhost')) {
      return null;
    }
    return parsed.href;
  } catch {
    try {
      const encoded = encodeURI(cleaned);
      const parsed = new URL(encoded);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
      return parsed.href;
    } catch {
      return null;
    }
  }
}

/**
 * Tách thông minh dấu câu đứng cuối URL trần để không dính vào href
 * (vd: "Xem tại https://nextjs.org/docs." -> url: "https://nextjs.org/docs", trailing: ".").
 * Giữ nguyên ngoặc đơn cân bằng bên trong URL Wikipedia như ".../Tư_bản_(sách)".
 */
export function stripTrailingUrlPunctuation(rawUrl: string): {
  url: string;
  trailing: string;
} {
  let url = rawUrl;
  let trailing = '';

  while (url.length > 0) {
    const lastChar = url[url.length - 1];

    if (SIMPLE_TRAILING_PUNCT.has(lastChar)) {
      url = url.slice(0, -1);
      trailing = lastChar + trailing;
      continue;
    }

    if (lastChar === ')') {
      const openCount = (url.match(/\(/g) || []).length;
      const closeCount = (url.match(/\)/g) || []).length;
      if (closeCount > openCount) {
        url = url.slice(0, -1);
        trailing = lastChar + trailing;
        continue;
      }
    }

    if (lastChar === ']') {
      const openCount = (url.match(/\[/g) || []).length;
      const closeCount = (url.match(/\]/g) || []).length;
      if (closeCount > openCount) {
        url = url.slice(0, -1);
        trailing = lastChar + trailing;
        continue;
      }
    }

    if (lastChar === '}') {
      const openCount = (url.match(/\{/g) || []).length;
      const closeCount = (url.match(/\}/g) || []).length;
      if (closeCount > openCount) {
        url = url.slice(0, -1);
        trailing = lastChar + trailing;
        continue;
      }
    }

    break;
  }

  return { url, trailing };
}

/**
 * Tạo nhãn hiển thị gọn đẹp dễ đọc cho URL trần (giải mã ký tự tiếng Việt để thân thiện người đọc).
 */
export function formatReadableUrlLabel(rawUrl: string): string {
  const cleaned = rawUrl.trim().replace(/^<+|>+$/g, '').trim();
  try {
    const decoded = decodeURI(cleaned);
    return decoded;
  } catch {
    return cleaned;
  }
}

export type PlainLinkSegment =
  | { type: 'text'; value: string }
  | { type: 'link'; label: string; href: string };

/**
 * Tách một đoạn văn bản thuần (đã tách riêng khỏi KaTeX và Code Block) thành text + link an toàn.
 * Hỗ trợ đủ 3 định dạng: [Nhãn](https://...), <https://...>, và URL trần https://...
 */
export function splitPlainTextWithLinks(text: string): PlainLinkSegment[] {
  const segments: PlainLinkSegment[] = [];
  if (!text) return segments;

  const linkRegex =
    /\[([^\]\n]+?)\]\(\s*<?([^\s<>()]+(?:\([^\s<>()]*\)[^\s<>()]*)*)>?\s*\)|<(https?:\/\/[^<>\s]+)>|(https?:\/\/[^\s<>'"]+)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = linkRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }

    if (match[1] !== undefined && match[2] !== undefined) {
      // 1. Markdown Link [label](url)
      const label = match[1].trim();
      const safeHref = toSafeHref(match[2]);
      if (safeHref) {
        segments.push({ type: 'link', label: label || formatReadableUrlLabel(safeHref), href: safeHref });
      } else {
        // Chặn protocol nguy hiểm (javascript:, data:...) -> chỉ hiện nhãn text vô hại
        segments.push({ type: 'text', value: label });
      }
    } else if (match[3] !== undefined) {
      // 2. Autolink <https://...>
      const { url, trailing } = stripTrailingUrlPunctuation(match[3]);
      const safeHref = toSafeHref(url);
      if (safeHref) {
        segments.push({ type: 'link', label: formatReadableUrlLabel(url), href: safeHref });
      } else {
        segments.push({ type: 'text', value: match[0] });
      }
      if (trailing) {
        segments.push({ type: 'text', value: trailing });
      }
    } else if (match[4] !== undefined) {
      // 3. Bare URL https://...
      const { url, trailing } = stripTrailingUrlPunctuation(match[4]);
      const safeHref = toSafeHref(url);
      if (safeHref) {
        segments.push({ type: 'link', label: formatReadableUrlLabel(url), href: safeHref });
      } else {
        segments.push({ type: 'text', value: match[4] });
      }
      if (trailing) {
        segments.push({ type: 'text', value: trailing });
      }
    }

    lastIndex = linkRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return segments;
}
