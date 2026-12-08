import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requireRole } from '@/lib/auth-cache';
import { getUserProfileFromDb } from '@/lib/profile/server';
import { ProfileSettingsClient } from '@/components/profile/ProfileSettingsClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Hồ sơ cá nhân | Giảng viên LHU',
  description: 'Cập nhật thông tin cá nhân và đổi mật khẩu tài khoản giảng viên.',
};

export default async function TeacherProfilePage() {
  const { user, role } = await requireRole('teacher');
  const profile = await getUserProfileFromDb(user.id, role);

  if (!profile) {
    redirect('/login');
  }

  return <ProfileSettingsClient initialProfile={profile} />;
}
