/**
 * Re-export module tương thích ngược từ `@/lib/math-utils`.
 * Toàn bộ hàm chuẩn hóa văn bản + LaTeX (isomorphic Server/Client) đặt tập trung tại `lib/math-utils.ts`.
 */
export {
  cleanExtractedText,
  cleanInternalConfigTags,
  decodeHtmlEntities,
  isKnownLatexCommand,
  normalizeMathInput,
  parseSegments,
  repairLatexAndText,
  stripLeadingQuestionPrefix,
  type Segment,
} from './math-utils';
