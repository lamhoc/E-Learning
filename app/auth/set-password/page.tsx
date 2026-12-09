import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth-cache';
import { PasswordForm } from './password-form';

export default async function SetPasswordPage() {
  const { user } = await getCurrentUser();

  if (!user) redirect('/login?auth=link-error');

  return (
    <main className="min-h-screen bg-background px-4 py-12 text-foreground transition-colors">
      <div className="mx-auto max-w-md">
        <Link href="/" className="text-sm font-semibold text-primary hover:underline">
          E-Learning · Đại học Lạc Hồng
        </Link>
        <section className="mt-5 rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            Hoàn tất tài khoản
          </p>
          <h1 className="mt-2 text-2xl font-semibold text-foreground">Đặt mật khẩu</h1>
          <p className="mb-6 mt-2 text-sm leading-6 text-muted-foreground">
            Tạo mật khẩu riêng cho tài khoản của bạn. Mật khẩu được băm an toàn bằng bcrypt trước khi lưu vào SQL Server.
          </p>
          <PasswordForm />
        </section>
      </div>
    </main>
  );
}
