'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  IdCard,
  Info,
  KeyRound,
  LoaderCircle,
  Lock,
  Mail,
  Phone,
  RotateCcw,
  Save,
  ShieldCheck,
  User,
  UserCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import type { UserProfileDto } from '@/lib/profile/types';
import {
  evaluatePasswordStrength,
  getNameInitials,
  normalizeFullName,
  validateAndNormalizePhone,
  validateChangePasswordInput,
  validateFullName,
} from '@/lib/profile/validation';
import { cn } from '@/lib/utils';

type ProfileSettingsClientProps = {
  initialProfile: UserProfileDto;
};

type RoleMeta = {
  label: string;
  dashboardHref: string;
  fallbackInitials: string;
  badgeClassName: string;
  avatarGradient: string;
  icon: typeof ShieldCheck;
};

const ROLE_META: Record<UserProfileDto['role'], RoleMeta> = {
  admin: {
    label: 'Quản trị viên',
    dashboardHref: '/admin',
    fallbackInitials: 'QT',
    badgeClassName:
      'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800/80 dark:bg-indigo-950/60 dark:text-indigo-300',
    avatarGradient: 'from-[#0A275C] via-[#154C99] to-indigo-600',
    icon: ShieldCheck,
  },
  teacher: {
    label: 'Giảng viên',
    dashboardHref: '/teacher/dashboard',
    fallbackInitials: 'GV',
    badgeClassName:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/80 dark:bg-emerald-950/60 dark:text-emerald-300',
    avatarGradient: 'from-[#0A275C] via-[#154C99] to-blue-600',
    icon: GraduationCap,
  },
  student: {
    label: 'Sinh viên',
    dashboardHref: '/student/dashboard',
    fallbackInitials: 'SV',
    badgeClassName:
      'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800/80 dark:bg-sky-950/60 dark:text-sky-300',
    avatarGradient: 'from-[#0A275C] via-[#154C99] to-sky-600',
    icon: UserCheck,
  },
};

function formatJoinDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

export function ProfileSettingsClient({ initialProfile }: ProfileSettingsClientProps) {
  const router = useRouter();
  const roleMeta = ROLE_META[initialProfile.role];
  const RoleIcon = roleMeta.icon;

  // ── State Thẻ 1: Thông tin cá nhân (hoàn toàn độc lập với Đổi mật khẩu) ──
  const [savedProfile, setSavedProfile] = useState<UserProfileDto>(initialProfile);
  const [fullNameInput, setFullNameInput] = useState<string>(initialProfile.fullName);
  const [phoneInput, setPhoneInput] = useState<string>(initialProfile.phone ?? '');
  const [profileTouched, setProfileTouched] = useState<{ fullName: boolean; phone: boolean }>({
    fullName: false,
    phone: false,
  });
  const [profileServerFieldErrors, setProfileServerFieldErrors] = useState<{
    fullName?: string;
    phone?: string;
  }>({});
  const [profileStatus, setProfileStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Đồng bộ nếu initialProfile thay đổi từ Server Component
  useEffect(() => {
    setSavedProfile(initialProfile);
    setFullNameInput(initialProfile.fullName);
    setPhoneInput(initialProfile.phone ?? '');
  }, [initialProfile]);

  const fullNameValidation = useMemo(() => validateFullName(fullNameInput), [fullNameInput]);
  const phoneValidation = useMemo(() => validateAndNormalizePhone(phoneInput), [phoneInput]);

  const hasProfileChanges = useMemo(() => {
    const normalizedCurrentName = normalizeFullName(fullNameInput);
    const normalizedSavedName = normalizeFullName(savedProfile.fullName);
    const trimmedCurrentPhone = phoneInput.trim();
    const savedPhone = (savedProfile.phone ?? '').trim();

    if (normalizedCurrentName !== normalizedSavedName) return true;
    if (phoneValidation.valid) {
      return (phoneValidation.value ?? '') !== savedPhone;
    }
    return trimmedCurrentPhone !== savedPhone;
  }, [fullNameInput, phoneInput, phoneValidation, savedProfile.fullName, savedProfile.phone]);

  const canSaveProfile =
    hasProfileChanges &&
    fullNameValidation.valid &&
    phoneValidation.valid &&
    !isSavingProfile;

  const fullNameError =
    profileServerFieldErrors.fullName ||
    (profileTouched.fullName && !fullNameValidation.valid ? fullNameValidation.error : undefined);

  const phoneError =
    profileServerFieldErrors.phone ||
    (profileTouched.phone && !phoneValidation.valid ? phoneValidation.error : undefined);

  const avatarInitials = useMemo(
    () => getNameInitials(savedProfile.fullName, roleMeta.fallbackInitials),
    [savedProfile.fullName, roleMeta.fallbackInitials],
  );

  // ── State Thẻ 2: Đổi mật khẩu (hoàn toàn độc lập với Thẻ 1) ──
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordFieldErrors, setPasswordFieldErrors] = useState<{
    currentPassword?: string;
    newPassword?: string;
    confirmPassword?: string;
  }>({});
  const [passwordStatus, setPasswordStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const passwordStrength = useMemo(
    () => evaluatePasswordStrength(newPassword),
    [newPassword],
  );

  const confirmMatchState = useMemo<'idle' | 'match' | 'mismatch'>(() => {
    if (!confirmPassword) return 'idle';
    return newPassword === confirmPassword ? 'match' : 'mismatch';
  }, [newPassword, confirmPassword]);

  // ── Handler Thẻ 1: Lưu thông tin cá nhân ──
  const handleSaveProfile = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setProfileTouched({ fullName: true, phone: true });
    setProfileServerFieldErrors({});
    setProfileStatus(null);

    if (!fullNameValidation.valid || !phoneValidation.valid) {
      setProfileStatus({
        type: 'error',
        message:
          (!fullNameValidation.valid && fullNameValidation.error) ||
          (!phoneValidation.valid && phoneValidation.error) ||
          'Vui lòng kiểm tra lại thông tin đã nhập.',
      });
      return;
    }

    if (!hasProfileChanges || isSavingProfile) return;

    setIsSavingProfile(true);
    try {
      const response = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          fullName: fullNameValidation.value,
          phone: phoneValidation.value ?? '',
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        error?: string;
        fieldErrors?: { fullName?: string; phone?: string };
        profile?: UserProfileDto;
      };

      if (!response.ok || !payload.profile) {
        if (payload.fieldErrors) {
          setProfileServerFieldErrors(payload.fieldErrors);
        }
        setProfileStatus({
          type: 'error',
          message: payload.error || 'Không thể lưu thông tin cá nhân. Vui lòng thử lại.',
        });
        return;
      }

      // Giữ nguyên giá trị mới trong form sau khi lưu thành công
      setSavedProfile(payload.profile);
      setFullNameInput(payload.profile.fullName);
      setPhoneInput(payload.profile.phone ?? '');
      setProfileTouched({ fullName: false, phone: false });
      setProfileServerFieldErrors({});
      setProfileStatus({
        type: 'success',
        message: payload.message || 'Đã lưu thay đổi thông tin cá nhân thành công.',
      });

      // Đồng bộ tức thì Sidebar & Topbar mà không cần chờ reload
      window.dispatchEvent(
        new CustomEvent('profile-updated', {
          detail: {
            fullName: payload.profile.fullName,
            phone: payload.profile.phone,
          },
        }),
      );

      // Làm mới Server Components (Layout, Dashboard, bảng quản trị...)
      router.refresh();
    } catch {
      setProfileStatus({
        type: 'error',
        message: 'Lỗi kết nối máy chủ. Vui lòng thử lại sau ít phút.',
      });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleResetProfile = () => {
    setFullNameInput(savedProfile.fullName);
    setPhoneInput(savedProfile.phone ?? '');
    setProfileTouched({ fullName: false, phone: false });
    setProfileServerFieldErrors({});
    setProfileStatus(null);
  };

  // ── Handler Thẻ 2: Đổi mật khẩu độc lập ──
  const handleChangePassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPasswordFieldErrors({});
    setPasswordStatus(null);

    const validation = validateChangePasswordInput({
      currentPassword,
      newPassword,
      confirmPassword,
    });

    if (!validation.valid) {
      if (validation.field) {
        setPasswordFieldErrors({ [validation.field]: validation.error });
      }
      setPasswordStatus({
        type: 'error',
        message: validation.error,
      });
      return;
    }

    if (isChangingPassword) return;

    setIsChangingPassword(true);
    try {
      const response = await fetch('/api/profile/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          currentPassword: validation.currentPassword,
          newPassword: validation.newPassword,
          confirmPassword: validation.confirmPassword,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        error?: string;
        field?: 'currentPassword' | 'newPassword' | 'confirmPassword';
      };

      if (!response.ok || !payload.success) {
        if (payload.field) {
          setPasswordFieldErrors({
            [payload.field]: payload.error || 'Giá trị không hợp lệ.',
          });
        }
        setPasswordStatus({
          type: 'error',
          message: payload.error || 'Không thể đổi mật khẩu. Vui lòng kiểm tra lại.',
        });
        return;
      }

      // Tự xóa trắng 3 ô mật khẩu và đặt lại trạng thái ẩn sau khi đổi thành công
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      setPasswordFieldErrors({});
      setPasswordStatus({
        type: 'success',
        message:
          payload.message ||
          'Đổi mật khẩu thành công! Vui lòng sử dụng mật khẩu mới cho lần đăng nhập tiếp theo.',
      });
    } catch {
      setPasswordStatus({
        type: 'error',
        message: 'Lỗi kết nối máy chủ khi đổi mật khẩu. Vui lòng thử lại.',
      });
    } finally {
      setIsChangingPassword(false);
    }
  };

  return (
    <div className="w-full max-w-5xl min-w-0 mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6">
      {/* ── Đầu trang Profile ── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between min-w-0">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={roleMeta.dashboardHref}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 transition"
            >
              <ArrowLeft className="size-3.5" />
              <span>Quay lại Tổng quan</span>
            </Link>
          </div>
          <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Hồ sơ cá nhân
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Cập nhật thông tin liên hệ và quản lý mật khẩu đăng nhập tài khoản của bạn.
          </p>
        </div>

        <Badge
          variant="outline"
          className={cn(
            'w-fit shrink-0 gap-1.5 px-3 py-1 text-xs font-semibold',
            roleMeta.badgeClassName,
          )}
        >
          <RoleIcon className="size-3.5 shrink-0" />
          <span>{roleMeta.label}</span>
        </Badge>
      </div>

      {/* ── 2 Thẻ độc lập: Thông tin cá nhân & Đổi mật khẩu ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start w-full min-w-0">
        {/* ══════════════════════════════════════════════════════════════
            THẺ 1: THÔNG TIN CÁ NHÂN
           ══════════════════════════════════════════════════════════════ */}
        <Card className="lg:col-span-7 w-full min-w-0 rounded-2xl border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] shadow-xs overflow-hidden">
          <CardHeader className="border-b border-slate-100 dark:border-slate-800/80 pb-5">
            {/* Avatar + Tên hiện tại + Vai trò */}
            <div className="flex items-center gap-4 min-w-0">
              <div
                aria-label={`Ảnh đại diện viết tắt ${avatarInitials}`}
                className={cn(
                  'grid size-14 sm:size-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white font-extrabold text-lg sm:text-xl shadow-md ring-2 ring-blue-500/20',
                  roleMeta.avatarGradient,
                )}
              >
                {avatarInitials}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white break-words">
                    {savedProfile.fullName}
                  </CardTitle>
                </div>
                <CardDescription className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1 break-all font-mono">
                    <Mail className="size-3.5 shrink-0 text-slate-400" />
                    {savedProfile.email}
                  </span>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <CalendarDays className="size-3.5 shrink-0 text-slate-400" />
                    Tham gia: {formatJoinDate(savedProfile.createdAt)}
                  </span>
                </CardDescription>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-5 sm:p-6">
            <form onSubmit={handleSaveProfile} noValidate className="space-y-5">
              {/* Thông tin cố định (Read-only) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div
                  className={cn(
                    'space-y-1.5',
                    !(savedProfile.role === 'student' || savedProfile.studentCode) &&
                      'sm:col-span-2',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Label
                      htmlFor="profile-email"
                      className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      <Mail className="size-3.5 text-slate-400" />
                      <span>Email đăng nhập</span>
                    </Label>
                    <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 whitespace-nowrap">
                      Không thể thay đổi
                    </span>
                  </div>
                  <Input
                    id="profile-email"
                    type="email"
                    value={savedProfile.email}
                    readOnly
                    disabled
                    className="h-10 rounded-xl bg-slate-100/90 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-mono text-xs sm:text-sm cursor-not-allowed opacity-100"
                  />
                </div>

                {(savedProfile.role === 'student' || savedProfile.studentCode) && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label
                        htmlFor="profile-student-code"
                        className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        <IdCard className="size-3.5 text-slate-400" />
                        <span>Mã số sinh viên (MSSV)</span>
                      </Label>
                      <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500 whitespace-nowrap">
                        Không thể thay đổi
                      </span>
                    </div>
                    <Input
                      id="profile-student-code"
                      type="text"
                      value={savedProfile.studentCode || 'Chưa cấp mã'}
                      readOnly
                      disabled
                      className="h-10 rounded-xl bg-slate-100/90 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-mono text-xs sm:text-sm cursor-not-allowed opacity-100"
                    />
                  </div>
                )}
              </div>

              <Separator className="bg-slate-100 dark:bg-slate-800" />

              {/* Các trường chỉnh sửa: Họ tên & SĐT */}
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="profile-full-name"
                    className="text-sm font-semibold text-slate-800 dark:text-slate-100"
                  >
                    <User className="size-4 text-blue-600 dark:text-blue-400" />
                    <span>Họ và tên</span>
                    <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="profile-full-name"
                    name="fullName"
                    type="text"
                    required
                    maxLength={100}
                    autoComplete="name"
                    placeholder="Nhập họ và tên đầy đủ..."
                    value={fullNameInput}
                    aria-invalid={Boolean(fullNameError)}
                    onChange={(e) => {
                      setFullNameInput(e.target.value);
                      setProfileTouched((prev) => ({ ...prev, fullName: true }));
                      setProfileServerFieldErrors((prev) => ({ ...prev, fullName: undefined }));
                      if (profileStatus) setProfileStatus(null);
                    }}
                    onBlur={() => setProfileTouched((prev) => ({ ...prev, fullName: true }))}
                    className={cn(
                      'h-11 rounded-xl bg-white dark:bg-slate-900/60 border-slate-300 dark:border-slate-700 px-3.5 text-sm',
                      fullNameError &&
                        'border-rose-500 dark:border-rose-500 focus-visible:border-rose-500 focus-visible:ring-rose-500/20',
                    )}
                  />
                  {fullNameError ? (
                    <p
                      role="alert"
                      className="flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400"
                    >
                      <AlertCircle className="size-3.5 shrink-0" />
                      <span>{fullNameError}</span>
                    </p>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Tên này sẽ hiển thị trên thanh điều hướng, lớp học và danh sách tài khoản.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="profile-phone"
                    className="text-sm font-semibold text-slate-800 dark:text-slate-100"
                  >
                    <Phone className="size-4 text-blue-600 dark:text-blue-400" />
                    <span>Số điện thoại</span>
                    <span className="text-xs font-normal text-slate-400 dark:text-slate-500">
                      (Tùy chọn)
                    </span>
                  </Label>
                  <Input
                    id="profile-phone"
                    name="phone"
                    type="tel"
                    inputMode="tel"
                    maxLength={20}
                    autoComplete="tel"
                    placeholder="VD: 0912345678"
                    value={phoneInput}
                    aria-invalid={Boolean(phoneError)}
                    onChange={(e) => {
                      setPhoneInput(e.target.value);
                      setProfileTouched((prev) => ({ ...prev, phone: true }));
                      setProfileServerFieldErrors((prev) => ({ ...prev, phone: undefined }));
                      if (profileStatus) setProfileStatus(null);
                    }}
                    onBlur={() => setProfileTouched((prev) => ({ ...prev, phone: true }))}
                    className={cn(
                      'h-11 rounded-xl bg-white dark:bg-slate-900/60 border-slate-300 dark:border-slate-700 px-3.5 text-sm font-mono',
                      phoneError &&
                        'border-rose-500 dark:border-rose-500 focus-visible:border-rose-500 focus-visible:ring-rose-500/20',
                    )}
                  />
                  {phoneError ? (
                    <p
                      role="alert"
                      className="flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400"
                    >
                      <AlertCircle className="size-3.5 shrink-0" />
                      <span>{phoneError}</span>
                    </p>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Hỗ trợ số điện thoại Việt Nam 10–11 chữ số (0... hoặc +84...). Để trống nếu muốn xóa SĐT.
                    </p>
                  )}
                </div>
              </div>

              {/* Thông báo kết quả lưu thông tin cá nhân */}
              {profileStatus && (
                <div
                  role={profileStatus.type === 'error' ? 'alert' : 'status'}
                  className={cn(
                    'flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs sm:text-sm font-medium',
                    profileStatus.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/80 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/80 dark:bg-rose-950/50 dark:text-rose-300',
                  )}
                >
                  {profileStatus.type === 'success' ? (
                    <CheckCircle2 className="size-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <AlertCircle className="size-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                  )}
                  <span className="leading-relaxed">{profileStatus.message}</span>
                </div>
              )}

              {/* Thanh nút lưu */}
              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                {hasProfileChanges && !isSavingProfile && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleResetProfile}
                    className="h-10 px-4 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    <RotateCcw className="size-4" />
                    <span>Hoàn tác</span>
                  </Button>
                )}

                <Button
                  type="submit"
                  disabled={!canSaveProfile}
                  className="h-10 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold shadow-sm cursor-pointer disabled:cursor-not-allowed"
                >
                  {isSavingProfile ? (
                    <>
                      <LoaderCircle className="size-4 animate-spin" />
                      <span>Đang lưu...</span>
                    </>
                  ) : (
                    <>
                      <Save className="size-4" />
                      <span>Lưu thay đổi</span>
                    </>
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* ══════════════════════════════════════════════════════════════
            THẺ 2: ĐỔI MẬT KHẨU (HOÀN TOÀN ĐỘC LẬP VỚI THẺ 1)
           ══════════════════════════════════════════════════════════════ */}
        <Card className="lg:col-span-5 w-full min-w-0 rounded-2xl border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] shadow-xs overflow-hidden">
          <CardHeader className="border-b border-slate-100 dark:border-slate-800/80 pb-4">
            <div className="flex items-center gap-3">
              <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400 ring-1 ring-amber-500/25">
                <KeyRound className="size-5" />
              </div>
              <div className="min-w-0">
                <CardTitle className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  Đổi mật khẩu
                </CardTitle>
                <CardDescription className="text-xs text-slate-500 dark:text-slate-400">
                  Bảo vệ tài khoản bằng mật khẩu an toàn
                </CardDescription>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-5 sm:p-6 space-y-5">
            {/* Ghi chú rõ ràng tách biệt với Thẻ 1 */}
            <div className="flex items-start gap-2.5 rounded-xl border border-blue-200/80 bg-blue-50/70 dark:border-blue-900/60 dark:bg-blue-950/35 px-3.5 py-3 text-xs leading-relaxed text-blue-900 dark:text-blue-200">
              <Info className="size-4 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
              <p>
                Chỉ điền mục này khi bạn muốn thay đổi mật khẩu đăng nhập. Nếu không đổi, mật khẩu
                hiện tại vẫn giữ nguyên.
              </p>
            </div>

            <form onSubmit={handleChangePassword} noValidate className="space-y-4">
              {/* 1. Mật khẩu hiện tại */}
              <div className="space-y-1.5">
                <Label
                  htmlFor="current-password"
                  className="text-sm font-semibold text-slate-800 dark:text-slate-100"
                >
                  <Lock className="size-3.5 text-slate-400" />
                  <span>Mật khẩu hiện tại</span>
                </Label>
                <div className="relative">
                  <Input
                    id="current-password"
                    name="currentPassword"
                    type={showCurrentPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Nhập mật khẩu đang dùng..."
                    value={currentPassword}
                    aria-invalid={Boolean(passwordFieldErrors.currentPassword)}
                    onChange={(e) => {
                      setCurrentPassword(e.target.value);
                      setPasswordFieldErrors((prev) => ({ ...prev, currentPassword: undefined }));
                      if (passwordStatus) setPasswordStatus(null);
                    }}
                    className={cn(
                      'h-11 rounded-xl bg-white dark:bg-slate-900/60 border-slate-300 dark:border-slate-700 pl-3.5 pr-11 text-sm',
                      passwordFieldErrors.currentPassword &&
                        'border-rose-500 dark:border-rose-500 focus-visible:border-rose-500 focus-visible:ring-rose-500/20',
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPassword((prev) => !prev)}
                    aria-label={showCurrentPassword ? 'Ẩn mật khẩu hiện tại' : 'Hiện mật khẩu hiện tại'}
                    title={showCurrentPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 grid size-8 place-items-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                  >
                    {showCurrentPassword ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>
                {passwordFieldErrors.currentPassword && (
                  <p
                    role="alert"
                    className="flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400"
                  >
                    <AlertCircle className="size-3.5 shrink-0" />
                    <span>{passwordFieldErrors.currentPassword}</span>
                  </p>
                )}
              </div>

              {/* 2. Mật khẩu mới */}
              <div className="space-y-1.5">
                <Label
                  htmlFor="new-password"
                  className="text-sm font-semibold text-slate-800 dark:text-slate-100"
                >
                  <KeyRound className="size-3.5 text-slate-400" />
                  <span>Mật khẩu mới</span>
                </Label>
                <div className="relative">
                  <Input
                    id="new-password"
                    name="newPassword"
                    type={showNewPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Tối thiểu 6 ký tự..."
                    value={newPassword}
                    aria-invalid={Boolean(passwordFieldErrors.newPassword)}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      setPasswordFieldErrors((prev) => ({
                        ...prev,
                        newPassword: undefined,
                        confirmPassword: undefined,
                      }));
                      if (passwordStatus) setPasswordStatus(null);
                    }}
                    className={cn(
                      'h-11 rounded-xl bg-white dark:bg-slate-900/60 border-slate-300 dark:border-slate-700 pl-3.5 pr-11 text-sm',
                      passwordFieldErrors.newPassword &&
                        'border-rose-500 dark:border-rose-500 focus-visible:border-rose-500 focus-visible:ring-rose-500/20',
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
                    title={showNewPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 grid size-8 place-items-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                  >
                    {showNewPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>

                {/* Thanh hiển thị độ mạnh mật khẩu */}
                {newPassword.length > 0 && (
                  <div className="space-y-1 pt-0.5">
                    <div className="grid grid-cols-4 gap-1.5">
                      {[1, 2, 3, 4].map((step) => {
                        const active = passwordStrength.score >= step;
                        const barColor =
                          passwordStrength.score <= 1
                            ? 'bg-rose-500'
                            : passwordStrength.score === 2
                              ? 'bg-amber-500'
                              : passwordStrength.score === 3
                                ? 'bg-blue-500'
                                : 'bg-emerald-500';
                        return (
                          <div
                            key={step}
                            className={cn(
                              'h-1.5 rounded-full transition-colors',
                              active ? barColor : 'bg-slate-200 dark:bg-slate-800',
                            )}
                          />
                        );
                      })}
                    </div>
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Độ mạnh:{' '}
                      <span
                        className={cn(
                          'font-semibold',
                          passwordStrength.score <= 1
                            ? 'text-rose-600 dark:text-rose-400'
                            : passwordStrength.score === 2
                              ? 'text-amber-600 dark:text-amber-400'
                              : passwordStrength.score === 3
                                ? 'text-blue-600 dark:text-blue-400'
                                : 'text-emerald-600 dark:text-emerald-400',
                        )}
                      >
                        {passwordStrength.label}
                      </span>
                    </p>
                  </div>
                )}

                {passwordFieldErrors.newPassword && (
                  <p
                    role="alert"
                    className="flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400"
                  >
                    <AlertCircle className="size-3.5 shrink-0" />
                    <span>{passwordFieldErrors.newPassword}</span>
                  </p>
                )}
              </div>

              {/* 3. Xác nhận mật khẩu mới */}
              <div className="space-y-1.5">
                <Label
                  htmlFor="confirm-password"
                  className="text-sm font-semibold text-slate-800 dark:text-slate-100"
                >
                  <ShieldCheck className="size-3.5 text-slate-400" />
                  <span>Xác nhận mật khẩu mới</span>
                </Label>
                <div className="relative">
                  <Input
                    id="confirm-password"
                    name="confirmPassword"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Nhập lại mật khẩu mới..."
                    value={confirmPassword}
                    aria-invalid={
                      Boolean(passwordFieldErrors.confirmPassword) ||
                      confirmMatchState === 'mismatch'
                    }
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      setPasswordFieldErrors((prev) => ({
                        ...prev,
                        confirmPassword: undefined,
                      }));
                      if (passwordStatus) setPasswordStatus(null);
                    }}
                    className={cn(
                      'h-11 rounded-xl bg-white dark:bg-slate-900/60 border-slate-300 dark:border-slate-700 pl-3.5 pr-11 text-sm',
                      (passwordFieldErrors.confirmPassword ||
                        confirmMatchState === 'mismatch') &&
                        'border-rose-500 dark:border-rose-500 focus-visible:border-rose-500 focus-visible:ring-rose-500/20',
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={
                      showConfirmPassword
                        ? 'Ẩn xác nhận mật khẩu mới'
                        : 'Hiện xác nhận mật khẩu mới'
                    }
                    title={showConfirmPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 grid size-8 place-items-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>

                {passwordFieldErrors.confirmPassword ? (
                  <p
                    role="alert"
                    className="flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400"
                  >
                    <AlertCircle className="size-3.5 shrink-0" />
                    <span>{passwordFieldErrors.confirmPassword}</span>
                  </p>
                ) : confirmMatchState === 'mismatch' ? (
                  <p
                    role="alert"
                    className="flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400"
                  >
                    <AlertCircle className="size-3.5 shrink-0" />
                    <span>Mật khẩu xác nhận không khớp.</span>
                  </p>
                ) : confirmMatchState === 'match' && newPassword.length >= 6 ? (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                    <CheckCircle2 className="size-3.5 shrink-0" />
                    <span>Mật khẩu xác nhận trùng khớp.</span>
                  </p>
                ) : null}
              </div>

              {/* Thông báo kết quả đổi mật khẩu */}
              {passwordStatus && (
                <div
                  role={passwordStatus.type === 'error' ? 'alert' : 'status'}
                  className={cn(
                    'flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs sm:text-sm font-medium',
                    passwordStatus.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/80 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/80 dark:bg-rose-950/50 dark:text-rose-300',
                  )}
                >
                  {passwordStatus.type === 'success' ? (
                    <CheckCircle2 className="size-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <AlertCircle className="size-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                  )}
                  <span className="leading-relaxed">{passwordStatus.message}</span>
                </div>
              )}

              <Button
                type="submit"
                disabled={isChangingPassword}
                className="w-full h-11 rounded-xl bg-[#0A275C] hover:bg-[#154C99] dark:bg-blue-600 dark:hover:bg-blue-700 text-white text-sm font-semibold shadow-sm cursor-pointer disabled:cursor-not-allowed"
              >
                {isChangingPassword ? (
                  <>
                    <LoaderCircle className="size-4 animate-spin" />
                    <span>Đang cập nhật mật khẩu...</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="size-4" />
                    <span>Cập nhật mật khẩu</span>
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
