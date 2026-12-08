import { sanitizeVietnameseText } from '@/lib/utils';

export const PROFILE_FULL_NAME_MIN = 2;
export const PROFILE_FULL_NAME_MAX = 100;
export const PROFILE_PASSWORD_MIN = 6;
export const PROFILE_PASSWORD_MAX = 128;

export type FieldValidationResult<T> =
  | { valid: true; value: T }
  | { valid: false; error: string };

/**
 * Chuẩn hóa Họ và tên: loại bỏ khoảng trắng thừa đầu/cuối và gộp khoảng trắng liên tiếp.
 */
export function normalizeFullName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return sanitizeVietnameseText(raw).trim().replace(/\s+/g, ' ');
}

/**
 * Kiểm tra hợp lệ Họ và tên (bắt buộc 2–100 ký tự sau chuẩn hóa).
 */
export function validateFullName(raw: unknown): FieldValidationResult<string> {
  const normalized = normalizeFullName(raw);
  if (!normalized) {
    return { valid: false, error: 'Vui lòng nhập Họ và tên.' };
  }
  if (normalized.length < PROFILE_FULL_NAME_MIN) {
    return {
      valid: false,
      error: `Họ và tên phải có ít nhất ${PROFILE_FULL_NAME_MIN} ký tự.`,
    };
  }
  if (normalized.length > PROFILE_FULL_NAME_MAX) {
    return {
      valid: false,
      error: `Họ và tên không được vượt quá ${PROFILE_FULL_NAME_MAX} ký tự.`,
    };
  }
  return { valid: true, value: normalized };
}

/**
 * Kiểm tra & chuẩn hóa Số điện thoại Việt Nam (cho phép rỗng để xóa SĐT).
 * Hỗ trợ 10–11 chữ số với đầu số `0...` hoặc `+84...`, tự lọc khoảng trắng / dấu gạch nối / dấu chấm / ngoặc.
 */
export function validateAndNormalizePhone(raw: unknown): FieldValidationResult<string | null> {
  if (raw === null || raw === undefined) {
    return { valid: true, value: null };
  }
  if (typeof raw !== 'string') {
    return {
      valid: false,
      error: 'Số điện thoại không hợp lệ. Vui lòng nhập 10–11 chữ số (đầu số 0... hoặc +84...).',
    };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, value: null };
  }

  // Chỉ cho phép chữ số, dấu + ở đầu và các ký tự phân tách thông dụng
  if (!/^[+\d\s\-().]+$/.test(trimmed)) {
    return {
      valid: false,
      error: 'Số điện thoại chỉ được chứa chữ số (hỗ trợ đầu số 0... hoặc +84...).',
    };
  }

  // Không cho phép dấu + xuất hiện ngoài vị trí đầu tiên
  if (trimmed.indexOf('+', 1) !== -1) {
    return {
      valid: false,
      error: 'Định dạng số điện thoại không hợp lệ (VD: 0912345678 hoặc +84912345678).',
    };
  }

  const cleaned = trimmed.replace(/[\s\-().]+/g, '');
  if (!/^(?:0\d{9,10}|\+84\d{9,10})$/.test(cleaned)) {
    return {
      valid: false,
      error:
        'Số điện thoại không hợp lệ. Vui lòng nhập 10–11 chữ số bắt đầu bằng 0 hoặc +84 (VD: 0912345678).',
    };
  }

  return { valid: true, value: cleaned };
}

export type ChangePasswordValidationError = {
  valid: false;
  error: string;
  field?: 'currentPassword' | 'newPassword' | 'confirmPassword';
};

export type ChangePasswordValidationSuccess = {
  valid: true;
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
};

/**
 * Kiểm tra hợp lệ payload đổi mật khẩu (client + server dùng chung).
 */
export function validateChangePasswordInput(input: {
  currentPassword?: unknown;
  newPassword?: unknown;
  confirmPassword?: unknown;
}): ChangePasswordValidationSuccess | ChangePasswordValidationError {
  const currentPassword = typeof input.currentPassword === 'string' ? input.currentPassword : '';
  const newPassword = typeof input.newPassword === 'string' ? input.newPassword : '';
  const confirmPassword = typeof input.confirmPassword === 'string' ? input.confirmPassword : '';

  if (!currentPassword) {
    return {
      valid: false,
      error: 'Vui lòng nhập mật khẩu hiện tại.',
      field: 'currentPassword',
    };
  }

  if (!newPassword) {
    return {
      valid: false,
      error: 'Vui lòng nhập mật khẩu mới.',
      field: 'newPassword',
    };
  }

  if (!confirmPassword) {
    return {
      valid: false,
      error: 'Vui lòng xác nhận mật khẩu mới.',
      field: 'confirmPassword',
    };
  }

  if (newPassword !== confirmPassword) {
    return {
      valid: false,
      error: 'Mật khẩu xác nhận không khớp.',
      field: 'confirmPassword',
    };
  }

  if (newPassword.trim().length === 0) {
    return {
      valid: false,
      error: 'Mật khẩu mới không được chỉ chứa khoảng trắng.',
      field: 'newPassword',
    };
  }

  if (newPassword.length < PROFILE_PASSWORD_MIN) {
    return {
      valid: false,
      error: `Mật khẩu mới phải có ít nhất ${PROFILE_PASSWORD_MIN} ký tự.`,
      field: 'newPassword',
    };
  }

  if (newPassword.length > PROFILE_PASSWORD_MAX) {
    return {
      valid: false,
      error: `Mật khẩu mới không được vượt quá ${PROFILE_PASSWORD_MAX} ký tự.`,
      field: 'newPassword',
    };
  }

  return {
    valid: true,
    currentPassword,
    newPassword,
    confirmPassword,
  };
}

/**
 * Đánh giá nhanh độ mạnh mật khẩu phục vụ hiển thị gợi ý trên giao diện.
 */
export function evaluatePasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
} {
  if (!password) return { score: 0, label: '' };

  let points = 0;
  if (password.length >= 6) points += 1;
  if (password.length >= 10) points += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points += 1;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) points += 1;

  if (password.length < PROFILE_PASSWORD_MIN) {
    return { score: 1, label: 'Quá ngắn (cần tối thiểu 6 ký tự)' };
  }
  if (points <= 1) return { score: 1, label: 'Yếu' };
  if (points === 2) return { score: 2, label: 'Trung bình' };
  if (points === 3) return { score: 3, label: 'Tốt' };
  return { score: 4, label: 'Rất mạnh' };
}

/**
 * Lấy chữ cái viết tắt Avatar từ Họ và tên (đồng bộ giữa Sidebar, Topbar & Trang Profile).
 */
export function getNameInitials(name?: string | null, fallback = 'LH'): string {
  const clean = sanitizeVietnameseText(name).trim();
  if (!clean) return fallback;
  const initials = clean
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase('vi-VN') ?? '')
    .join('');
  return initials || fallback;
}
