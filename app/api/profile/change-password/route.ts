import { NextResponse } from 'next/server';
import { getCurrentUserWithRole } from '@/lib/auth-cache';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import { getDataSource } from '@/lib/db/data-source';
import { UserSchema } from '@/lib/db/entities';
import { validateChangePasswordInput } from '@/lib/profile/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

/**
 * POST /api/profile/change-password
 * Luồng đổi mật khẩu hoàn toàn độc lập với cập nhật Tên / SĐT.
 * Dùng đồng nhất 100% verifyPassword & hashPassword (bcryptjs 10 rounds) của hệ thống login.
 */
export async function POST(request: Request) {
  try {
    const { user } = await getCurrentUserWithRole();
    if (!user) {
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
        { error: 'Dữ liệu đổi mật khẩu không hợp lệ.' },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    const body = rawBody as {
      currentPassword?: unknown;
      newPassword?: unknown;
      confirmPassword?: unknown;
    };

    // 1 & 2. Kiểm tra đầy đủ 3 trường, khớp mật khẩu xác nhận và độ dài hợp lệ
    const validation = validateChangePasswordInput(body);
    if (!validation.valid) {
      return NextResponse.json(
        { error: validation.error, field: validation.field },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    const ds = await getDataSource();
    const userRepo = ds.getRepository(UserSchema);

    // 3. Truy vấn password_hash hiện tại từ SQL Server AutoBankELearning và xác minh
    const dbUser = await userRepo.findOne({
      select: { id: true, password_hash: true },
      where: { id: user.id },
    });

    if (!dbUser) {
      return NextResponse.json(
        { error: 'Không tìm thấy tài khoản người dùng.' },
        { status: 404, headers: NO_STORE_HEADERS },
      );
    }

    const isCurrentPasswordValid = await verifyPassword(
      validation.currentPassword,
      dbUser.password_hash,
    );
    if (!isCurrentPasswordValid) {
      return NextResponse.json(
        {
          error: 'Mật khẩu hiện tại không chính xác.',
          field: 'currentPassword',
        },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    // 4. Kiểm tra mật khẩu mới phải khác mật khẩu hiện tại
    const isSameAsCurrent = await verifyPassword(validation.newPassword, dbUser.password_hash);
    if (isSameAsCurrent) {
      return NextResponse.json(
        {
          error: 'Mật khẩu mới phải khác mật khẩu hiện tại.',
          field: 'newPassword',
        },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    // 5. Băm mật khẩu mới bằng đúng hashPassword (bcryptjs 10 rounds) và chỉ cập nhật cột password_hash
    const nextPasswordHash = await hashPassword(validation.newPassword);
    await userRepo.update(
      { id: user.id },
      {
        password_hash: nextPasswordHash,
      },
    );

    return NextResponse.json(
      {
        success: true,
        message: 'Đổi mật khẩu thành công! Vui lòng sử dụng mật khẩu mới cho lần đăng nhập tiếp theo.',
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (err) {
    console.error('[POST /api/profile/change-password] Error:', err);
    return NextResponse.json(
      { error: 'Không thể cập nhật mật khẩu lúc này. Vui lòng thử lại.' },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
