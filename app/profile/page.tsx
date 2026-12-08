import { redirect } from 'next/navigation';
import { getCurrentUserWithRole } from '@/lib/auth-cache';

export const dynamic = 'force-dynamic';

/**
 * Route điều hướng nhanh /profile -> trang hồ sơ đúng phân hệ (giữ đúng Sidebar/Layout theo vai trò).
 */
export default async function ProfileRedirectPage() {
  const { user, role } = await getCurrentUserWithRole();

  if (!user || !role) {
    redirect('/login');
  }

  if (role === 'admin') redirect('/admin/profile');
  if (role === 'teacher') redirect('/teacher/profile');
  redirect('/student/profile');
}
