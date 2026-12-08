import { NextResponse } from 'next/server';
import { getCurrentUserWithRole } from '@/lib/auth-cache';
import { buildSessionCookieOptions, signSessionToken } from '@/lib/auth/session';
import { getDataSource } from '@/lib/db/data-source';
import { ProfileSchema } from '@/lib/db/entities';
import { getUserProfileFromDb, revalidateProfilePaths } from '@/lib/profile/server';
import { validateAndNormalizePhone, validateFullName } from '@/lib/profile/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

/**
 * GET /api/profile
 * Trả về hồ sơ mới nhất của người dùng đang đăng nhập trực tiếp từ SQL Server AutoBankELearning.
 * Tuyệt đối không trả về cột password_hash.
 */
export async function GET() {
  try {
    const { user, role } = await getCurrentUserWithRole();
    if (!user || !role) {
      return NextResponse.json(
        { error: 'Bạn chưa đăng nhập hoặc phiên đăng nhập đã hết hạn.' },
        { status: 401, headers: NO_STORE_HEADERS },
      );
    }

    const profile = await getUserProfileFromDb(user.id, role);
    if (!profile) {
      return NextResponse.json(
        { error: 'Không tìm thấy thông tin tài khoản người dùng.' },
        { status: 404, headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json({ profile }, { status: 200, headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error('[GET /api/profile] Error:', err);
    return NextResponse.json(
      { error: 'Không thể tải thông tin hồ sơ lúc này. Vui lòng thử lại.' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}

/**
 * PATCH /api/profile
 * Cập nhật riêng Họ và tên + Số điện thoại trên bảng dbo.profiles theo currentUser.id.
 * TUYỆT ĐỐI KHÔNG chạm vào dbo.users (password_hash, email) hay dbo.user_roles (role).
 * Đồng bộ lại JWT Cookie phiên đăng nhập và revalidatePath ngay lập tức.
 */
export async function PATCH(request: Request) {
  try {
    const { user, role } = await getCurrentUserWithRole();
    if (!user || !role) {
      return NextResponse.json(
        { error: 'Bạn chưa đăng nhập hoặc phiên đăng nhập đã hết hạn.' },
        { status: 401, headers: NO_STORE_HEADERS },
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Dữ liệu gửi lên không hợp lệ (JSON không đúng định dạng).' },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
      return NextResponse.json(
        { error: 'Dữ liệu cập nhật hồ sơ không hợp lệ.' },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    const body = rawBody as { fullName?: unknown; phone?: unknown };
    const fullNameCheck = validateFullName(body.fullName);
    const phoneCheck = validateAndNormalizePhone(body.phone);

    const fieldErrors: { fullName?: string; phone?: string } = {};
    if (!fullNameCheck.valid) {
      fieldErrors.fullName = fullNameCheck.error;
    }
    if (!phoneCheck.valid) {
      fieldErrors.phone = phoneCheck.error;
    }

    if (!fullNameCheck.valid || !phoneCheck.valid) {
      const firstError = fieldErrors.fullName || fieldErrors.phone || 'Thông tin nhập chưa hợp lệ.';
      return NextResponse.json(
        { error: firstError, fieldErrors },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    const ds = await getDataSource();
    const profileRepo = ds.getRepository(ProfileSchema);
    const existingProfile = await profileRepo.findOne({ where: { id: user.id } });

    // Chỉ cập nhật đúng 2 cột full_name và phone (+ updated_at) trên dbo.profiles
    if (existingProfile) {
      await profileRepo.update(
        { id: user.id },
        {
          full_name: fullNameCheck.value,
          phone: phoneCheck.value,
        },
      );
    } else {
      await profileRepo.save(
        profileRepo.create({
          id: user.id,
          full_name: fullNameCheck.value,
          phone: phoneCheck.value,
          student_code: null,
        }),
      );
    }

    const updatedProfile = await getUserProfileFromDb(user.id, role);
    if (!updatedProfile) {
      return NextResponse.json(
        { error: 'Không thể đọc lại thông tin hồ sơ sau khi cập nhật.' },
        { status: 500, headers: NO_STORE_HEADERS },
      );
    }

    // Ký lại JWT Session Cookie mới với fullName vừa cập nhật để đồng bộ ngay lập tức
    const refreshedToken = await signSessionToken({
      sub: user.id,
      email: user.email,
      role,
      fullName: updatedProfile.fullName,
    });

    revalidateProfilePaths();

    const response = NextResponse.json(
      {
        success: true,
        message: 'Đã lưu thay đổi thông tin cá nhân thành công.',
        profile: updatedProfile,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );

    const cookieOpts = buildSessionCookieOptions();
    response.cookies.set(cookieOpts.name, refreshedToken, {
      httpOnly: cookieOpts.httpOnly,
      sameSite: cookieOpts.sameSite,
      secure: cookieOpts.secure,
      path: cookieOpts.path,
      maxAge: cookieOpts.maxAge,
    });

    return response;
  } catch (err) {
    console.error('[PATCH /api/profile] Error:', err);
    return NextResponse.json(
      { error: 'Không thể cập nhật thông tin cá nhân lúc này. Vui lòng thử lại.' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
