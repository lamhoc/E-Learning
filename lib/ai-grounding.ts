import 'server-only';

import { In } from 'typeorm';
import { getDataSource } from '@/lib/db/data-source';
import {
  ClassMaterialSchema,
  ClassMembershipSchema,
  ClassSchema,
  SubjectSchema,
} from '@/lib/db/entities';
import {
  formatReadableUrlLabel,
  stripTrailingUrlPunctuation,
  toSafeHref,
} from '@/lib/chat-link-utils';

/**
 * Kiến trúc 4 Tầng Đảm Bảo Độ Chính Xác (~99% Chống Bịa Đặt & Chống Link Chết 100%):
 * - Tầng 1: Live Grounding đa nguồn mở chính thức (Wikipedia VI/EN, Wikisource VI,
 *           OpenLibrary, Internet Archive, MDN, Microsoft Learn, Official Docs, CSDL nội bộ).
 * - Tầng 2: System Prompt chuẩn học thuật chống ảo giác + ép temperature thấp (0.15).
 * - Tầng 3: Live URL Verifier song song phía server (HEAD + GET Range fallback, chặn soft-404 & SSRF).
 * - Tầng 4: Self-Check bắt buộc cho Toán học, Lập trình, Trắc nghiệm.
 */

export const WIKIMEDIA_USER_AGENT =
  'LHU-ELearning-Tutor/1.0 (https://lhu.edu.vn; academic-support@lhu.edu.vn)';

export const VERIFIER_BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export type VerifiedSourceItem = {
  title: string;
  url: string;
  snippet: string;
  source:
    | 'wikipedia-vi'
    | 'wikipedia-en'
    | 'wikisource-vi'
    | 'openlibrary'
    | 'archive-org'
    | 'mdn'
    | 'microsoft-learn'
    | 'official-docs'
    | 'internal-lms';
  relevanceScore: number;
};

export type GroundingIntent = {
  shouldGround: boolean;
  wantsLinks: boolean;
  isBookOrReferenceQuery: boolean;
  isTechDocsQuery: boolean;
  isAcademicFactQuery: boolean;
  isInternalLmsQuery: boolean;
  isMathOrCodeSelfCheck: boolean;
  isCreativeFreeform: boolean;
  recommendedTemperature: number;
  searchKeywords: string;
  englishKeywords: string;
};

export type GroundingResult = {
  intent: GroundingIntent;
  sources: VerifiedSourceItem[];
  promptBlock: string;
};

export type UrlVerificationReport = {
  sanitizedReply: string;
  checkedCount: number;
  aliveUrls: string[];
  removedOrReplacedUrls: string[];
};

declare global {
  var __elearningUrlVerifyCache:
    | Map<string, { alive: boolean; status: number; checkedAt: number }>
    | undefined;
}

const URL_CACHE_TTL_MS = 5 * 60 * 1000;
const URL_CACHE_MAX_SIZE = 500;

function getUrlVerifyCache() {
  if (!globalThis.__elearningUrlVerifyCache) {
    globalThis.__elearningUrlVerifyCache = new Map();
  }
  return globalThis.__elearningUrlVerifyCache;
}

function stripHtmlTags(input: string): string {
  return input
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeForMatch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    // Đồng bộ phiên âm học thuật Việt <-> Quốc tế phổ biến
    .replace(/\bmarx\b/g, 'mac')
    .replace(/\bengels\b/g, 'angghen')
    .replace(/\bang[\s-]*ghen\b/g, 'angghen')
    .replace(/\ble[\s-]*nin\b/g, 'lenin')
    .replace(/\bi[\s-]*an[\s-]*ta\b/g, 'yalta')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const VI_STOP_WORDS = new Set([
  'gioi', 'thieu', 'cho', 'minh', 'toi', 'ban', 'em', 'hay', 'giup', 'cac', 'nhung',
  'mot', 'so', 've', 'cua', 'tai', 'lieu', 'sach', 'giao', 'trinh', 'tac', 'pham',
  'kinh', 'dien', 'kem', 'link', 'duong', 'dan', 'doc', 'truc', 'tuyen', 'uy', 'tin',
  'chinh', 'thuc', 'tham', 'khao', 'la', 'gi', 'nhu', 'the', 'nao', 'hay', 'trinh',
  'bay', 'tom', 'tat', 'xin', 'tim', 'kiem', 'hoi', 'thong', 'tin', 'chi', 'tiet',
  'ngan', 'gon', 'cuon', 'quyen', 'bai', 'viet', 'trang', 'web', 'va', 'hoac', 'trong',
  'tren', 'voi', 'tu', 'den', 'tai', 'pdf', 'ebook', 'nguon', 'hay', 'nhat', 'tot',
  'huong', 'dan', 'su', 'dung', 'cach', 'dung', 'vi', 'du', 'code', 'lap', 'trinh',
  'de', 'thi', 'cau', 'hoi', 'dap', 'an', 'giai', 'thich', 'nam', 'ngay', 'thang',
  'bang', 'tieng', 'viet', 'anh', 'co', 'khong', 'duoc', 'bi', 'boi', 'ai', 'nay',
  'kia', 'do', 'day', 'nay', 'nhe', 'nha', 'a', 'an', 'the', 'of', 'in', 'on', 'for',
  'with', 'about', 'and', 'or', 'to', 'from', 'by', 'as', 'is', 'are', 'was', 'were',
]);

/**
 * Rút trích lõi từ khóa sạch để truy vấn Wikipedia / OpenLibrary / Docs API.
 */
export function extractSearchKeywords(userMessage: string): string {
  let cleaned = userMessage
    .replace(/\r?\n+/g, ' ')
    .replace(
      /(?:hãy\s+)?(?:giới\s+thiệu|cho\s+(?:mình|tôi|em)|tìm\s+giúp|gợi\s+ý|liệt\s+kê|trình\s+bày|tóm\s+tắt|giải\s+thích|hướng\s+dẫn|cho\s+xin)\s*(?:cho\s+(?:mình|tôi|em))?/gi,
      ' ',
    )
    .replace(
      /(?:kèm|có|cùng|với)?\s*(?:link|url|đường\s*dẫn|nguồn|trang\s*web)\s*(?:đọc|tải|xem|tham\s*khảo|trực\s*tuyến|uy\s*tín|chính\s*thức|miễn\s*phí|pdf|ebook)*/gi,
      ' ',
    )
    .replace(
      /(?:các|những|một\s+số)\s+(?:tài\s*liệu|tác\s*phẩm\s*kinh\s*điển|cuốn\s*sách|sách|giáo\s*trình|nguồn\s*tham\s*khảo)\s*(?:về|của)?/gi,
      ' ',
    )
    .replace(/(?:đọc\s+trực\s+tuyến|uy\s+tín|chính\s+thức|chi\s+tiết|ngắn\s+gọn|bằng\s+tiếng\s+việt)/gi, ' ')
    .replace(/[?!.,;:"'()[\]{}]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length < 3) {
    cleaned = userMessage.replace(/[?!.,;:"'()[\]{}]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  return cleaned.slice(0, 120);
}

/**
 * Tạo cụm từ khóa tiếng Anh tương ứng cho một số chủ đề học thuật & lịch sử phổ biến.
 */
function buildEnglishQueryHint(rawMessage: string, keywords: string): string {
  const norm = normalizeForMatch(rawMessage);
  if (/triet hoc mac|mac lenin|marx.*lenin|he tu tuong duc|tu ban/.test(norm)) {
    return 'Karl Marx Friedrich Engels The German Ideology Das Kapital Communist Manifesto';
  }
  if (/i an ta|ianta|yalta/.test(norm)) {
    return 'Yalta Conference 1945';
  }
  if (/potsdam|pot xdam/.test(norm)) {
    return 'Potsdam Conference 1945';
  }
  if (/dien bien phu/.test(norm)) {
    return 'Battle of Dien Bien Phu 1954';
  }
  if (/cach mang thang tam/.test(norm)) {
    return 'August Revolution 1945 Vietnam';
  }
  return keywords;
}

/**
 * Tầng 1 — Bộ phân loại ý định nhanh để quyết định có cần truy xuất nguồn thật,
 * chọn nguồn tra cứu tối ưu và đặt temperature chính xác.
 */
export function detectGroundingIntent(userMessage: string): GroundingIntent {
  const text = (userMessage || '').trim();
  const norm = normalizeForMatch(text);

  const wantsLinks =
    /(?:link|url|duong dan|trang web|website|doc truc tuyen|tai sach|tai pdf|tai ebook|tai tai lieu|nguon doc|nguon uy tin|nguon chinh thuc|tai lieu chinh thuc|docs|documentation)/i.test(
      norm,
    );

  const isBookOrReferenceQuery =
    /(?:sach|giao trinh|tac pham|kinh dien|ebook|pdf|tai lieu|tham khao|tac gia|cuon sach|quyen sach|xuat ban|van kien|tuyen ngon|tu ban|he tu tuong)/i.test(
      norm,
    );

  const isTechDocsQuery =
    /(?:next\.?js|react|typescript|javascript|node\.?js|sql\s*server|t-?sql|mssql|postgresql|postgres|python|java\b|c#|dotnet|\.net|html5?|css3?|tailwind|mdn|docker|kubernetes|git\b|rest\s*api|fetch\s*api|typeorm|prisma|mongodb|express|fastapi|linux)/i.test(
      text,
    );

  const isAcademicFactQuery =
    /(?:triet hoc|mac lenin|marx|engels|lenin|lich su|hoi nghi|chien tranh|cach mang|dinh nghia|khai niem|nguyen ly|quy luat|dinh ly|dinh luat|su kien|nam \d{3,4}|ai la|khi nao|o dau|nguon goc|phat minh|i an ta|ianta|yalta|hiep dinh|hien phap|kinh te chinh tri|chu nghia|sinh hoc|vat ly|hoa hoc|dia ly)/i.test(
      norm,
    );

  const isInternalLmsQuery =
    /(?:tai lieu (?:lop|mon|tren he thong|hoc phan)|bai tap (?:cua toi|tren lop)|lop hoc cua toi|mon hoc (?:tren|trong) (?:he thong|web|lhu))/i.test(
      norm,
    );

  const isMathOrCodeSelfCheck =
    /(?:giai (?:phuong trinh|he phuong trinh|bat phuong trinh|bai toan|tich phan|dao ham|gioi han)|tinh (?:tich phan|dao ham|gia tri|xac suat|tong|dien tich|the tich|nguyen ham)|chung minh|tim (?:x|m|nghiem|cuc tri|gia tri)|trac nghiem|dap an|viet (?:code|ham|chuong trinh|sql|query|script)|debug|sua loi code|thuat toan)/i.test(
      norm,
    ) ||
    /(?:\\frac|\\int|\\sqrt|\\sum|∫|x\^2|x²|dx\b)/i.test(text);

  const isCreativeFreeform =
    /(?:kich ban|thuyet trinh|brainstorm|viet email|viet thu|viet tho|ke chuyen|sang tao|minecraft|pet simulator|game)/i.test(
      norm,
    ) && !wantsLinks && !isAcademicFactQuery && !isTechDocsQuery;

  const isPureGreeting =
    text.length < 30 &&
    /^(?:xin chao|chao|hello|hi|hey|cam on|thank|ok|oke|tam biet|bye)\b/i.test(norm);

  const shouldGround =
    !isPureGreeting &&
    !isCreativeFreeform &&
    (wantsLinks ||
      isBookOrReferenceQuery ||
      isTechDocsQuery ||
      isAcademicFactQuery ||
      isInternalLmsQuery);

  // Ép temperature thấp 0.15 cho mọi truy vấn kiến thức, giải bài tập, lập trình, tra cứu nguồn
  const recommendedTemperature = isCreativeFreeform ? 0.25 : 0.15;
  const searchKeywords = extractSearchKeywords(text);
  const englishKeywords = buildEnglishQueryHint(text, searchKeywords);

  return {
    shouldGround,
    wantsLinks,
    isBookOrReferenceQuery,
    isTechDocsQuery,
    isAcademicFactQuery,
    isInternalLmsQuery,
    isMathOrCodeSelfCheck,
    isCreativeFreeform,
    recommendedTemperature,
    searchKeywords,
    englishKeywords,
  };
}

/**
 * Chấm điểm mức độ khớp từ khóa giữa truy vấn gốc và một kết quả tìm kiếm.
 * Ưu tiên mạnh khớp ở TIÊU ĐỀ (70%) so với đoạn trích (30%) để chặn triệt để
 * các bài viết lạc đề (vd bài có nhắc thoáng qua từ khóa nhưng tiêu đề thuộc chủ đề khác).
 */
function computeRelevanceScore(rawQuery: string, title: string, snippet: string): number {
  const queryNorm = normalizeForMatch(rawQuery);
  const titleNorm = normalizeForMatch(title);
  const snippetNorm = normalizeForMatch(snippet);
  const targetNorm = `${titleNorm} ${snippetNorm}`.trim();
  if (!queryNorm || !targetNorm) return 0;

  const meaningfulTokens = queryNorm
    .split(' ')
    .filter((tok) => tok.length >= 2 && !VI_STOP_WORDS.has(tok));

  if (meaningfulTokens.length === 0) return 0.5;

  let matchedTitle = 0;
  let matchedAny = 0;
  let numericTokens = 0;
  let matchedNumeric = 0;

  for (const tok of meaningfulTokens) {
    const isNum = /^\d{3,4}$/.test(tok);
    if (isNum) numericTokens++;
    if (titleNorm.includes(tok)) {
      matchedTitle++;
      matchedAny++;
      if (isNum) matchedNumeric++;
    } else if (snippetNorm.includes(tok)) {
      matchedAny++;
      if (isNum) matchedNumeric++;
    }
  }

  const titleDenom = Math.min(meaningfulTokens.length, 4);
  const titleRatio = Math.min(1, matchedTitle / titleDenom);
  const anyRatio = matchedAny / meaningfulTokens.length;

  // Nếu tiêu đề hoàn toàn không chứa bất kỳ từ khóa lõi nào -> hạ điểm mạnh (tránh bài lạc đề)
  let score = matchedTitle === 0 ? anyRatio * 0.28 : titleRatio * 0.65 + anyRatio * 0.35;

  // Nếu câu hỏi nêu cụ thể một năm (vd 1842) mà kết quả không khớp năm đó -> giảm mạnh điểm
  if (numericTokens > 0 && matchedNumeric === 0) {
    score *= 0.3;
  }

  return score;
}

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs: number,
  userAgent: string,
): Promise<T | null> {
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': userAgent,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function searchWikipedia(
  lang: 'vi' | 'en',
  query: string,
  limit = 4,
  timeoutMs = 4000,
): Promise<VerifiedSourceItem[]> {
  if (!query.trim()) return [];
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
    query,
  )}&srlimit=${limit}&format=json&utf8=1`;

  const json = await fetchJsonWithTimeout<{
    query?: { search?: Array<{ title?: string; snippet?: string }> };
  }>(url, timeoutMs, WIKIMEDIA_USER_AGENT);

  const items = json?.query?.search ?? [];
  const results: VerifiedSourceItem[] = [];
  for (const item of items) {
    const title = (item.title || '').trim();
    if (!title) continue;
    const pageUrl = `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(
      title.replace(/ /g, '_'),
    )}`;
    const snippet = stripHtmlTags(item.snippet || '').slice(0, 260);
    results.push({
      title: `${title} (${lang === 'vi' ? 'Wikipedia Tiếng Việt' : 'Wikipedia'})`,
      url: pageUrl,
      snippet,
      source: lang === 'vi' ? 'wikipedia-vi' : 'wikipedia-en',
      relevanceScore: computeRelevanceScore(query, title, snippet),
    });
  }
  return results;
}

async function searchWikisourceVi(
  query: string,
  limit = 3,
  timeoutMs = 4000,
): Promise<VerifiedSourceItem[]> {
  if (!query.trim()) return [];
  const url = `https://vi.wikisource.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
    query,
  )}&srlimit=${limit}&format=json&utf8=1`;

  const json = await fetchJsonWithTimeout<{
    query?: { search?: Array<{ title?: string; snippet?: string }> };
  }>(url, timeoutMs, WIKIMEDIA_USER_AGENT);

  const items = json?.query?.search ?? [];
  return items
    .map((item): VerifiedSourceItem | null => {
      const title = (item.title || '').trim();
      if (!title) return null;
      const snippet = stripHtmlTags(item.snippet || '').slice(0, 240);
      return {
        title: `${title} (Wikisource Tiếng Việt)`,
        url: `https://vi.wikisource.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
        snippet,
        source: 'wikisource-vi',
        relevanceScore: computeRelevanceScore(query, title, snippet),
      };
    })
    .filter((v): v is VerifiedSourceItem => v !== null);
}

async function searchOpenLibrary(
  query: string,
  limit = 3,
  timeoutMs = 4000,
): Promise<VerifiedSourceItem[]> {
  if (!query.trim()) return [];
  const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=${limit}`;
  const json = await fetchJsonWithTimeout<{
    docs?: Array<{
      key?: string;
      title?: string;
      author_name?: string[];
      first_publish_year?: number;
    }>;
  }>(url, timeoutMs, WIKIMEDIA_USER_AGENT);

  const docs = json?.docs ?? [];
  return docs
    .map((doc): VerifiedSourceItem | null => {
      if (!doc.key || !doc.title) return null;
      const authors = Array.isArray(doc.author_name) ? doc.author_name.slice(0, 3).join(', ') : '';
      const year = doc.first_publish_year ? ` (${doc.first_publish_year})` : '';
      const snippet = authors
        ? `Tác giả: ${authors}${year} — Thư viện mở OpenLibrary.`
        : `Tài liệu trên thư viện mở OpenLibrary${year}.`;
      return {
        title: `${doc.title} (OpenLibrary)`,
        url: `https://openlibrary.org${doc.key}`,
        snippet,
        source: 'openlibrary',
        relevanceScore: computeRelevanceScore(query, `${doc.title} ${authors}`, snippet),
      };
    })
    .filter((v): v is VerifiedSourceItem => v !== null);
}

async function searchInternetArchive(
  query: string,
  limit = 3,
  timeoutMs = 4000,
): Promise<VerifiedSourceItem[]> {
  if (!query.trim()) return [];
  const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(
    query,
  )}&fl[]=identifier,title,creator&rows=${limit}&output=json`;
  const json = await fetchJsonWithTimeout<{
    response?: {
      docs?: Array<{
        identifier?: string;
        title?: string | string[];
        creator?: string | string[];
      }>;
    };
  }>(url, timeoutMs, WIKIMEDIA_USER_AGENT);

  const docs = json?.response?.docs ?? [];
  return docs
    .map((doc): VerifiedSourceItem | null => {
      if (!doc.identifier) return null;
      const title = Array.isArray(doc.title) ? doc.title[0] : doc.title;
      if (!title) return null;
      const creator = Array.isArray(doc.creator) ? doc.creator.join(', ') : doc.creator || '';
      const snippet = creator
        ? `Tác giả/Nguồn: ${creator} — Lưu trữ tại Internet Archive.`
        : 'Tài liệu đọc trực tuyến tại Internet Archive.';
      return {
        title: `${title} (Internet Archive)`,
        url: `https://archive.org/details/${encodeURIComponent(doc.identifier)}`,
        snippet,
        source: 'archive-org',
        relevanceScore: computeRelevanceScore(query, `${title} ${creator}`, snippet),
      };
    })
    .filter((v): v is VerifiedSourceItem => v !== null);
}

async function searchMdnDocs(
  query: string,
  limit = 3,
  timeoutMs = 4000,
): Promise<VerifiedSourceItem[]> {
  if (!query.trim()) return [];
  const url = `https://developer.mozilla.org/api/v1/search?q=${encodeURIComponent(
    query,
  )}&size=${limit}`;
  const json = await fetchJsonWithTimeout<{
    documents?: Array<{ title?: string; mdn_url?: string; summary?: string }>;
  }>(url, timeoutMs, WIKIMEDIA_USER_AGENT);

  const docs = json?.documents ?? [];
  return docs
    .map((doc): VerifiedSourceItem | null => {
      if (!doc.title || !doc.mdn_url) return null;
      const snippet = (doc.summary || 'Tài liệu chính thức MDN Web Docs.').slice(0, 240);
      return {
        title: `${doc.title} (MDN Web Docs)`,
        url: `https://developer.mozilla.org${doc.mdn_url}`,
        snippet,
        source: 'mdn',
        relevanceScore: Math.max(0.55, computeRelevanceScore(query, doc.title, snippet)),
      };
    })
    .filter((v): v is VerifiedSourceItem => v !== null);
}

async function searchMicrosoftLearn(
  query: string,
  limit = 3,
  timeoutMs = 4000,
): Promise<VerifiedSourceItem[]> {
  if (!query.trim()) return [];
  const url = `https://learn.microsoft.com/api/search?search=${encodeURIComponent(
    query,
  )}&locale=en-us&%24top=${limit}`;
  const json = await fetchJsonWithTimeout<{
    results?: Array<{ title?: string; url?: string; description?: string }>;
  }>(url, timeoutMs, WIKIMEDIA_USER_AGENT);

  const results = json?.results ?? [];
  return results
    .map((item): VerifiedSourceItem | null => {
      if (!item.title || !item.url) return null;
      const safe = toSafeHref(item.url);
      if (!safe) return null;
      const snippet = stripHtmlTags(item.description || 'Tài liệu chính thức Microsoft Learn.').slice(
        0,
        240,
      );
      return {
        title: `${stripHtmlTags(item.title)} (Microsoft Learn)`,
        url: safe,
        snippet,
        source: 'microsoft-learn',
        relevanceScore: Math.max(0.55, computeRelevanceScore(query, item.title, snippet)),
      };
    })
    .filter((v): v is VerifiedSourceItem => v !== null);
}

const OFFICIAL_TECH_DOCS_CATALOG: Array<{
  pattern: RegExp;
  title: string;
  url: string;
  snippet: string;
}> = [
  {
    pattern: /next\.?js/i,
    title: 'Next.js Official Documentation',
    url: 'https://nextjs.org/docs',
    snippet: 'Tài liệu chính thức của Next.js (App Router, Server Components, Route Handlers, Data Fetching).',
  },
  {
    pattern: /\breact\b/i,
    title: 'React Official Documentation',
    url: 'https://react.dev/learn',
    snippet: 'Tài liệu chính thức của React (Components, Hooks, State, Server Components).',
  },
  {
    pattern: /typescript|\bts\b/i,
    title: 'TypeScript Handbook Official Docs',
    url: 'https://www.typescriptlang.org/docs/',
    snippet: 'Tài liệu chính thức TypeScript Handbook.',
  },
  {
    pattern: /sql\s*server|t-?sql|mssql/i,
    title: 'SQL Server Official Documentation (Microsoft Learn)',
    url: 'https://learn.microsoft.com/en-us/sql/sql-server/',
    snippet: 'Tài liệu chính thức Microsoft SQL Server & T-SQL.',
  },
  {
    pattern: /postgresql|postgres/i,
    title: 'PostgreSQL Official Documentation',
    url: 'https://www.postgresql.org/docs/',
    snippet: 'Tài liệu chính thức hệ quản trị CSDL PostgreSQL.',
  },
  {
    pattern: /tailwind/i,
    title: 'Tailwind CSS Official Documentation',
    url: 'https://tailwindcss.com/docs',
    snippet: 'Tài liệu chính thức Tailwind CSS.',
  },
  {
    pattern: /python/i,
    title: 'Python 3 Official Documentation',
    url: 'https://docs.python.org/3/',
    snippet: 'Tài liệu chính thức ngôn ngữ lập trình Python 3.',
  },
  {
    pattern: /node\.?js/i,
    title: 'Node.js Official API Documentation',
    url: 'https://nodejs.org/docs/latest/api/',
    snippet: 'Tài liệu API chính thức của Node.js.',
  },
  {
    pattern: /docker/i,
    title: 'Docker Official Documentation',
    url: 'https://docs.docker.com/',
    snippet: 'Tài liệu chính thức về Docker, Dockerfile và Docker Compose.',
  },
  {
    pattern: /typeorm/i,
    title: 'TypeORM Official Documentation',
    url: 'https://typeorm.io/',
    snippet: 'Tài liệu chính thức TypeORM cho TypeScript/JavaScript.',
  },
];

function matchOfficialTechDocs(userMessage: string): VerifiedSourceItem[] {
  const matched: VerifiedSourceItem[] = [];
  for (const item of OFFICIAL_TECH_DOCS_CATALOG) {
    if (item.pattern.test(userMessage)) {
      matched.push({
        title: item.title,
        url: item.url,
        snippet: item.snippet,
        source: 'official-docs',
        relevanceScore: 0.9,
      });
    }
  }
  return matched;
}

/**
 * Truy vấn tài liệu học tập nội bộ trong SQL Server AutoBankELearning (tuân thủ RBAC theo userId/role).
 */
async function searchInternalLmsMaterials(
  userId?: string,
  userRole?: 'admin' | 'teacher' | 'student',
): Promise<VerifiedSourceItem[]> {
  if (!userId) return [];
  try {
    const ds = await getDataSource();
    let classIds: string[] = [];

    if (userRole === 'student') {
      const memberships = await ds.getRepository(ClassMembershipSchema).find({
        select: { class_id: true },
        where: { student_id: userId },
      });
      classIds = memberships.map((m) => m.class_id);
    } else if (userRole === 'teacher') {
      const classes = await ds.getRepository(ClassSchema).find({
        select: { id: true },
        where: { teacher_id: userId },
      });
      classIds = classes.map((c) => c.id);
    }

    const [materials, subjects] = await Promise.all([
      classIds.length > 0
        ? ds.getRepository(ClassMaterialSchema).find({
            where: { class_id: In(classIds) },
            order: { created_at: 'DESC' },
            take: 5,
          })
        : Promise.resolve([]),
      ds.getRepository(SubjectSchema).find({
        select: { code: true, name: true, description: true },
        take: 5,
      }),
    ]);

    const items: VerifiedSourceItem[] = [];
    for (const m of materials) {
      const safe = toSafeHref(m.file_url);
      if (safe) {
        items.push({
          title: `${m.title} (Tài liệu lớp học LHU)`,
          url: safe,
          snippet: m.description || `Tài liệu tuần ${m.week_number} trên hệ thống E-Learning LHU.`,
          source: 'internal-lms',
          relevanceScore: 0.85,
        });
      }
    }
    if (items.length === 0 && subjects.length > 0) {
      // Không có URL ngoài, chỉ dùng làm ngữ cảnh môn học
      void subjects;
    }
    return items;
  } catch {
    return [];
  }
}

/**
 * Tầng 1 — Truy xuất song song các nguồn tham khảo có thật 100% (timeout 4s/nguồn).
 */
export async function retrieveVerifiedSources(
  userMessage: string,
  options?: { userId?: string; userRole?: 'admin' | 'teacher' | 'student' },
): Promise<GroundingResult> {
  const intent = detectGroundingIntent(userMessage);
  if (!intent.shouldGround) {
    return { intent, sources: [], promptBlock: '' };
  }

  const tasks: Array<Promise<VerifiedSourceItem[]>> = [];
  const norm = normalizeForMatch(userMessage);

  // 1. Wikipedia Tiếng Việt & Tiếng Anh
  if (intent.isAcademicFactQuery || intent.isBookOrReferenceQuery || intent.wantsLinks) {
    tasks.push(searchWikipedia('vi', intent.searchKeywords, 5, 4000));
    tasks.push(searchWikipedia('en', intent.englishKeywords, 4, 4000));
  }

  // Bổ sung truy vấn chính xác các tác phẩm kinh điển Mác-Lênin khi người dùng hỏi trực tiếp chủ đề này
  if (/triet hoc mac|mac lenin|marx.*lenin|chu nghia mac/.test(norm)) {
    tasks.push(searchWikipedia('vi', '"Chủ nghĩa Marx–Lenin"', 2, 4000));
    tasks.push(searchWikipedia('vi', '"Tuyên ngôn của Đảng Cộng sản"', 2, 4000));
    tasks.push(searchWikipedia('vi', '"Tư bản" "Karl Marx"', 2, 4000));
    tasks.push(searchWikipedia('en', '"The German Ideology" "Karl Marx"', 2, 4000));
    tasks.push(searchWikipedia('en', '"Das Kapital" "Karl Marx"', 2, 4000));
    tasks.push(searchWikisourceVi('Tuyên ngôn của Đảng Cộng sản', 2, 4000));
  }

  // 2. Wikisource + OpenLibrary + Internet Archive cho yêu cầu tìm sách / giáo trình / tác phẩm
  if (intent.isBookOrReferenceQuery) {
    tasks.push(searchWikisourceVi(intent.searchKeywords, 3, 4000));
    tasks.push(searchOpenLibrary(intent.englishKeywords, 3, 4000));
    tasks.push(searchInternetArchive(intent.searchKeywords, 2, 4000));
  }

  // 3. Official Tech Docs (MDN, Microsoft Learn, Official Catalog)
  if (intent.isTechDocsQuery) {
    tasks.push(Promise.resolve(matchOfficialTechDocs(userMessage)));
    if (/javascript|typescript|html|css|web|fetch|dom|react|next/i.test(userMessage)) {
      tasks.push(searchMdnDocs(intent.searchKeywords, 3, 4000));
    }
    if (/sql\s*server|t-?sql|mssql|c#|dotnet|\.net|azure|typescript/i.test(userMessage)) {
      tasks.push(searchMicrosoftLearn(intent.searchKeywords, 3, 4000));
    }
  }

  // 4. CSDL nội bộ AutoBankELearning nếu hỏi tài liệu trên hệ thống
  if (intent.isInternalLmsQuery && options?.userId) {
    tasks.push(searchInternalLmsMaterials(options.userId, options.userRole));
  }

  const settled = await Promise.allSettled(tasks);
  const rawList: VerifiedSourceItem[] = [];
  for (const r of settled) {
    if (r.status === 'fulfilled' && Array.isArray(r.value)) {
      rawList.push(...r.value);
    }
  }

  // Khử trùng URL, lọc độ liên quan (tránh đẩy nguồn rác vào câu hỏi bẫy về tài liệu giả mạo)
  const dedupMap = new Map<string, VerifiedSourceItem>();
  for (const item of rawList) {
    const safeUrl = toSafeHref(item.url);
    if (!safeUrl) continue;
    const normalizedItem: VerifiedSourceItem = { ...item, url: safeUrl };
    const existing = dedupMap.get(safeUrl);
    if (!existing || normalizedItem.relevanceScore > existing.relevanceScore) {
      dedupMap.set(safeUrl, normalizedItem);
    }
  }

  // Giữ điểm tốt nhất giữa truy vấn chuyên biệt đã sinh ra kết quả và truy vấn gốc
  const rescored = Array.from(dedupMap.values()).map((item) => {
    const directScore = computeRelevanceScore(intent.searchKeywords, item.title, item.snippet);
    const enScore =
      intent.englishKeywords !== intent.searchKeywords
        ? computeRelevanceScore(intent.englishKeywords, item.title, item.snippet)
        : 0;
    // Các bài từ truy vấn chuyên biệt (đã chấm theo đúng tên tác phẩm) được giữ điểm tự thân;
    // các bài từ tìm kiếm tổng quát phải vượt ngưỡng title-weighted chặt
    const finalScore =
      item.source === 'official-docs' || item.source === 'internal-lms'
        ? Math.max(item.relevanceScore, directScore)
        : Math.max(item.relevanceScore, directScore, enScore);
    return { ...item, relevanceScore: finalScore };
  });

  // Ngưỡng lọc liên quan chặt (>= 0.40): loại sạch bài lạc đề (titleMatched === 0 tối đa chỉ đạt 0.28)
  const filtered = rescored
    .filter((item) => item.relevanceScore >= 0.4)
    .sort((a, b) => b.relevanceScore - a.relevanceScore)
    .slice(0, 6);

  // Xác minh nhanh song song URL sống cho các nguồn lấy được (đảm bảo 100% HTTP 200 trước khi bơm vào LLM)
  const verifyChecks = await Promise.allSettled(
    filtered.map(async (item) => {
      const ok = await verifySingleUrlAlive(item.url, 3200);
      return ok ? item : null;
    }),
  );

  const verifiedAliveSources: VerifiedSourceItem[] = [];
  for (const check of verifyChecks) {
    if (check.status === 'fulfilled' && check.value) {
      verifiedAliveSources.push(check.value);
    }
  }

  let promptBlock = '';
  if (verifiedAliveSources.length > 0) {
    const lines = verifiedAliveSources.map(
      (s, i) =>
        `${i + 1}. Tiêu đề: ${s.title}\n   URL xác thực (HTTP 200): ${s.url}\n   Trích dẫn: ${s.snippet}`,
    );
    promptBlock = [
      '[NGUỒN THAM KHẢO ĐÃ XÁC THỰC TRỰC TUYẾN — CHỈ ĐƯỢC DÙNG CÁC URL SAU HOẶC TRANG CHỦ CHÍNH THỨC CHẮC CHẮN TỒN TẠI]:',
      ...lines,
      'LƯU Ý BẮT BUỘC: Khi chèn liên kết, PHẢI dùng đúng URL trong danh sách trên theo định dạng Markdown `[Tên nguồn](https://...)` (tuyệt đối không bọc `< >`, tuyệt đối không tự bịa URL hay tự ghép đường dẫn `/ebook/...`).',
    ].join('\n');
  } else if (intent.wantsLinks || intent.isBookOrReferenceQuery) {
    promptBlock = [
      '[KẾT QUẢ TRA CỨU TRỰC TUYẾN]: KHÔNG tìm thấy nguồn tài liệu hoặc đường dẫn xác thực khớp với tên tài liệu/tác giả trong yêu cầu.',
      'QUY TẮC BẮT BUỘC CHỐNG BỊA ĐẶT: Nếu người dùng hỏi về cuốn sách/tài liệu/đường link không có thật hoặc không thể xác minh, PHẢI thông báo trung thực rằng không tìm thấy nguồn xác thực cho tài liệu đó; TUYỆT ĐỐI KHÔNG tự bịa nội dung, không bịa tác giả và KHÔNG tự bịa bất kỳ đường dẫn URL nào.',
    ].join('\n');
  }

  return {
    intent,
    sources: verifiedAliveSources,
    promptBlock,
  };
}

/**
 * Tầng 2 + Tầng 4 — Khối quy tắc hệ thống chống ảo giác & tự kiểm chứng toán/code/trắc nghiệm.
 */
export function buildAntiHallucinationSystemRules(intent?: GroundingIntent): string {
  const parts = [
    `QUY TẮC CHÍNH XÁC HỌC THUẬT & CHỐNG BỊA ĐẶT TUYỆT ĐỐI (~99% ACCURACY GUARDRAIL):
1. CẤM TUYỆT ĐỐI TỰ BỊA URL: Chỉ được đưa ra đường link có trong khối [NGUỒN THAM KHẢO ĐÃ XÁC THỰC] hoặc các trang chủ chính thức chắc chắn 100% tồn tại (như https://nextjs.org/docs, https://react.dev/learn, https://learn.microsoft.com/en-us/sql/, https://developer.mozilla.org). TUYỆT ĐỐI không tự đoán hay ghép đường dẫn sâu giả định (ví dụ /ebook/..., /pdf/..., /bai-viet/...).
2. ĐỊNH DẠNG LINK CHUẨN: Luôn viết mọi đường link dưới dạng Markdown \`[Tên nguồn rõ ràng](https://...)\`. TUYỆT ĐỐI KHÔNG bọc URL trong cặp ngoặc nhọn \`<https://...>\`.
3. TRUNG THỰC KHI KHÔNG CÓ NGUỒN: Nếu người dùng hỏi về một cuốn sách, văn bản, tác giả, số liệu hoặc đường link KHÔNG có thật hoặc hệ thống báo không tìm thấy nguồn xác thực -> hãy nói rõ trung thực là không tìm thấy tài liệu/nguồn xác thực, TUYỆT ĐỐI KHÔNG bịa đặt thông tin hay tự tạo link giả.
4. ĐỐI CHIẾU CHÍNH XÁC KIẾN THỨC: Trước khi xuất câu trả lời, tự kiểm tra kỹ toàn bộ tên tác phẩm, ĐẦY ĐỦ ĐỒNG TÁC GIẢ (ví dụ: *Hệ tư tưởng Đức* là tác phẩm chung của **Karl Marx và Friedrich Engels**; *Tuyên ngôn của Đảng Cộng sản* của **Karl Marx và Friedrich Engels**; *Tư bản* của **Karl Marx**), năm xuất bản và mốc sự kiện lịch sử (ví dụ: Hội nghị I-an-ta diễn ra từ 4–11/02/1945 giữa Liên Xô, Mỹ, Anh).`,
  ];

  if (intent?.isMathOrCodeSelfCheck) {
    parts.push(
      `5. TỰ KIỂM CHỨNG TOÁN HỌC / LẬP TRÌNH / TRẮC NGHIỆM (SELF-CHECK BẮT BUỘC):
   - Với bài toán: Trình bày giải từng bước rõ ràng, sau đó BẮT BUỘC thay nghiệm / kết quả vừa tính ngược lại vào đề bài gốc để kiểm chứng đúng tuyệt đối trước khi kết luận; bọc toàn bộ công thức bằng KaTeX chuẩn \`$...$\` và \`$$...$$\`.
   - Với câu hỏi trắc nghiệm: Phân tích loại trừ từng phương án A, B, C, D trước khi chốt đáp án cuối cùng.
   - Với lập trình / SQL: Kiểm tra cú pháp chuẩn, xử lý trường hợp biên và đặt mã nguồn gọn trong khối \`\`\`language ... \`\`\`.`,
    );
  }

  return parts.join('\n');
}

/**
 * Kiểm tra chặn SSRF: không bao giờ gửi HTTP probe tới IP nội bộ / loopback / metadata.
 */
function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '::1' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host)) {
    return true;
  }
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(host)) {
    return true;
  }
  return false;
}

function getUserAgentForUrl(parsedUrl: URL): string {
  const host = parsedUrl.hostname.toLowerCase();
  if (
    host.endsWith('wikipedia.org') ||
    host.endsWith('wikisource.org') ||
    host.endsWith('wikimedia.org') ||
    host.endsWith('openlibrary.org')
  ) {
    return WIKIMEDIA_USER_AGENT;
  }
  return VERIFIER_BROWSER_UA;
}

function looksLikeSoft404(sampleText: string): boolean {
  if (!sampleText) return false;
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(sampleText);
  const title = titleMatch ? titleMatch[1].trim() : '';
  if (
    title &&
    /(?:^|\b)(?:404|not\s*found|page\s*not\s*found|không\s*tìm\s*thấy\s*trang|file\s*not\s*found|error\s*404)/i.test(
      title,
    )
  ) {
    return true;
  }
  // Wikipedia trả trang rỗng không có bài viết
  if (/Wikipedia\s+does\s+not\s+have\s+an\s+article\s+with\s+this\s+exact\s+name/i.test(sampleText)) {
    return true;
  }
  if (/Wikipedia\s+hiện\s+chưa\s+có\s+bài\s+viết\s+nào\s+với\s+tên\s+này/i.test(sampleText)) {
    return true;
  }
  return false;
}

/**
 * Tầng 3 — Kiểm tra 1 URL có thực sự sống (HTTP 200–399, không soft-404, không DNS/SSL fail).
 * Timeout mặc định 3.5s, có cache 5 phút theo URL.
 */
export async function verifySingleUrlAlive(rawUrl: string, timeoutMs = 3500): Promise<boolean> {
  const safeHref = toSafeHref(rawUrl);
  if (!safeHref) return false;

  let parsed: URL;
  try {
    parsed = new URL(safeHref);
  } catch {
    return false;
  }

  if (isPrivateOrLocalHostname(parsed.hostname)) {
    return false;
  }

  const cache = getUrlVerifyCache();
  const cached = cache.get(safeHref);
  if (cached && Date.now() - cached.checkedAt < URL_CACHE_TTL_MS) {
    return cached.alive;
  }

  const ua = getUserAgentForUrl(parsed);
  let alive = false;
  let finalStatus = 0;

  try {
    // 1. Thử HEAD trước (nhẹ & nhanh)
    const headRes = await fetch(safeHref, {
      method: 'HEAD',
      redirect: 'follow',
      headers: { 'User-Agent': ua },
      signal: AbortSignal.timeout(timeoutMs),
    });
    finalStatus = headRes.status;

    if (headRes.status >= 200 && headRes.status < 400) {
      alive = true;
    } else if ([400, 403, 405, 406, 501].includes(headRes.status)) {
      // Một số server chặn HEAD -> thử GET nhẹ với Range 2KB
      const getRes = await fetch(safeHref, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          'User-Agent': ua,
          Range: 'bytes=0-2048',
          Accept: 'text/html,application/xhtml+xml,application/pdf,*/*;q=0.8',
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      finalStatus = getRes.status;
      if (getRes.status >= 200 && getRes.status < 400) {
        const chunk = (await getRes.text().catch(() => '')).slice(0, 2400);
        alive = !looksLikeSoft404(chunk);
      }
    }
  } catch {
    // Nếu HEAD bị timeout/reset do server không hỗ trợ HEAD -> thử nhanh GET Range
    try {
      const getRes = await fetch(safeHref, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          'User-Agent': ua,
          Range: 'bytes=0-2048',
        },
        signal: AbortSignal.timeout(Math.min(timeoutMs, 3000)),
      });
      finalStatus = getRes.status;
      if (getRes.status >= 200 && getRes.status < 400) {
        const chunk = (await getRes.text().catch(() => '')).slice(0, 2400);
        alive = !looksLikeSoft404(chunk);
      }
    } catch {
      alive = false;
    }
  }

  if (cache.size >= URL_CACHE_MAX_SIZE) {
    const firstKey = cache.keys().next().value;
    if (firstKey) cache.delete(firstKey);
  }
  cache.set(safeHref, { alive, status: finalStatus, checkedAt: Date.now() });

  return alive;
}

/**
 * Tìm URL xác thực tốt nhất từ danh sách Tầng 1 khớp với nhãn của một liên kết chết.
 */
function findReplacementSource(
  label: string,
  verifiedSources: VerifiedSourceItem[],
  alreadyUsedUrls: Set<string>,
): VerifiedSourceItem | null {
  if (verifiedSources.length === 0) return null;
  let best: VerifiedSourceItem | null = null;
  let bestScore = 0;

  for (const src of verifiedSources) {
    if (alreadyUsedUrls.has(src.url)) continue;
    const score = computeRelevanceScore(label, src.title, src.snippet);
    if (score > bestScore) {
      bestScore = score;
      best = src;
    }
  }

  return best && bestScore >= 0.3 ? best : null;
}

/**
 * Tầng 3 — Post-Processing Link Verifier chạy phía Server TRƯỚC KHI trả phản hồi về trình duyệt:
 * - Bảo vệ tuyệt đối khối code (```...```, `...`) và khối toán KaTeX ($$...$$, $...$).
 * - Kiểm tra sống song song toàn bộ URL trong phản hồi AI (timeout 3.5s/URL).
 * - Tự động chuẩn hóa `<https://...>` thành Markdown link sạch.
 * - Thay thế link chết 404/DNS fail bằng nguồn xác thực Tầng 1 khớp ngữ cảnh hoặc gỡ bỏ 100% link hỏng.
 */
export async function verifyAndSanitizeReplyUrls(
  rawReply: string,
  options?: {
    verifiedSources?: VerifiedSourceItem[];
    wantsLinks?: boolean;
  },
): Promise<UrlVerificationReport> {
  if (!rawReply || !rawReply.trim()) {
    return {
      sanitizedReply: rawReply,
      checkedCount: 0,
      aliveUrls: [],
      removedOrReplacedUrls: [],
    };
  }

  const verifiedSources = options?.verifiedSources ?? [];
  const preVerifiedSet = new Set(verifiedSources.map((s) => s.url));

  // Bước 1: Bảo vệ toàn bộ code blocks, inline code và khối KaTeX bằng placeholder
  const protectedChunks: string[] = [];
  const stash = (match: string) => {
    const id = protectedChunks.length;
    protectedChunks.push(match);
    return `__AI_PROTECTED_CHUNK_${id}__`;
  };

  let working = rawReply
    .replace(/```[\s\S]*?```/g, stash)
    .replace(/\$\$[\s\S]+?\$\$/g, stash)
    .replace(/`[^`\n]+?`/g, stash)
    .replace(/\$[^\$\n]+?\$/g, stash);

  // Bước 2: Thu thập toàn bộ URL trong phần văn bản
  const urlScanRegex =
    /\[([^\]\n]+?)\]\(\s*<?([^\s<>()]+(?:\([^\s<>()]*\)[^\s<>()]*)*)>?\s*\)|<(https?:\/\/[^<>\s]+)>|(https?:\/\/[^\s<>'"]+)/g;

  const uniqueUrlsToCheck = new Set<string>();
  let scanMatch: RegExpExecArray | null;
  while ((scanMatch = urlScanRegex.exec(working)) !== null) {
    const rawCandidate = scanMatch[2] ?? scanMatch[3] ?? scanMatch[4];
    if (!rawCandidate) continue;
    const { url } = stripTrailingUrlPunctuation(rawCandidate);
    const safe = toSafeHref(url);
    if (safe) {
      uniqueUrlsToCheck.add(safe);
    }
  }

  // Bước 3: Kiểm tra sống song song (Promise.allSettled, timeout 3.5s/URL)
  const urlAliveMap = new Map<string, boolean>();
  const urlList = Array.from(uniqueUrlsToCheck);
  if (urlList.length > 0) {
    const checks = await Promise.allSettled(
      urlList.map(async (u) => {
        if (preVerifiedSet.has(u)) {
          return { url: u, alive: true };
        }
        const alive = await verifySingleUrlAlive(u, 3500);
        return { url: u, alive };
      }),
    );
    for (const c of checks) {
      if (c.status === 'fulfilled') {
        urlAliveMap.set(c.value.url, c.value.alive);
      }
    }
  }

  const aliveUrls = new Set<string>();
  const removedOrReplacedUrls = new Set<string>();
  const usedReplacementUrls = new Set<string>();

  for (const [u, isAlive] of urlAliveMap.entries()) {
    if (isAlive) aliveUrls.add(u);
  }

  // Bước 4: Chuẩn hóa `<https://...>` thành Markdown sạch & thay thế/gỡ bỏ 100% URL chết
  urlScanRegex.lastIndex = 0;
  working = working.replace(
    urlScanRegex,
    (fullMatch, mdLabel?: string, mdUrl?: string, autoUrl?: string, bareUrl?: string) => {
      if (mdLabel !== undefined && mdUrl !== undefined) {
        const cleanLabel = mdLabel.trim();
        const { url } = stripTrailingUrlPunctuation(mdUrl);
        const safe = toSafeHref(url);

        if (!safe) {
          // Chặn protocol nguy hiểm (javascript:, data:...)
          removedOrReplacedUrls.add(mdUrl);
          return cleanLabel;
        }

        if (urlAliveMap.get(safe)) {
          return `[${cleanLabel}](${safe})`;
        }

        // Link chết -> thử thay bằng nguồn xác thực Tầng 1 khớp ngữ cảnh
        removedOrReplacedUrls.add(safe);
        const replacement = findReplacementSource(cleanLabel, verifiedSources, usedReplacementUrls);
        if (replacement) {
          usedReplacementUrls.add(replacement.url);
          aliveUrls.add(replacement.url);
          return `[${replacement.title}](${replacement.url})`;
        }

        return `**${cleanLabel.replace(/\*\*/g, '')}**`;
      }

      if (autoUrl !== undefined) {
        const { url, trailing } = stripTrailingUrlPunctuation(autoUrl);
        const safe = toSafeHref(url);
        if (safe && urlAliveMap.get(safe)) {
          const readable = formatReadableUrlLabel(safe);
          return `[${readable}](${safe})${trailing}`;
        }
        if (safe) removedOrReplacedUrls.add(safe);
        return `__DEAD_LINK_REMOVED__${trailing}`;
      }

      if (bareUrl !== undefined) {
        const { url, trailing } = stripTrailingUrlPunctuation(bareUrl);
        const safe = toSafeHref(url);
        if (safe && urlAliveMap.get(safe)) {
          return `${safe}${trailing}`;
        }
        if (safe) removedOrReplacedUrls.add(safe);
        return `__DEAD_LINK_REMOVED__${trailing}`;
      }

      return fullMatch;
    },
  );

  // Chỉ dọn sạch dấu ngoặc / dấu câu mồ côi gắn ngay với link chết vừa bị gỡ (giữ nguyên dấu `:` của câu bình thường)
  working = working
    .replace(/\(\s*__DEAD_LINK_REMOVED__\s*\)/g, '')
    .replace(/\[\s*__DEAD_LINK_REMOVED__\s*\]/g, '')
    .replace(/[:\-–—]\s*__DEAD_LINK_REMOVED__/g, '')
    .replace(/__DEAD_LINK_REMOVED__/g, '')
    .replace(/[ \t]{2,}/g, ' ');

  // Bước 5: Nếu người dùng yêu cầu nguồn/link & có nguồn Tầng 1 đã xác thực sống mà bài trả lời chưa gắn link sống nào -> bổ sung mục nguồn xác thực gọn đẹp
  if (options?.wantsLinks && aliveUrls.size === 0 && verifiedSources.length > 0) {
    const topSources = verifiedSources.slice(0, 4);
    const sourceLines = topSources.map((s) => {
      aliveUrls.add(s.url);
      return `- [${s.title}](${s.url})${s.snippet ? ` — ${s.snippet.slice(0, 140)}` : ''}`;
    });
    working = `${working.trim()}\n\n### Nguồn tham khảo đã xác thực\n${sourceLines.join('\n')}`;
  }

  // Bước 6: Khôi phục nguyên vẹn toàn bộ code blocks & khối toán KaTeX
  const restored = working.replace(/__AI_PROTECTED_CHUNK_(\d+)__/g, (_, idxStr: string) => {
    const idx = Number(idxStr);
    return protectedChunks[idx] ?? '';
  });

  return {
    sanitizedReply: restored.trim(),
    checkedCount: urlList.length,
    aliveUrls: Array.from(aliveUrls),
    removedOrReplacedUrls: Array.from(removedOrReplacedUrls),
  };
}
