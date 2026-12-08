import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requireRole } from '@/lib/auth-cache';
import { getUserProfileFromDb } from '@/lib/profile/server';
import { ProfileSettingsClient } from '@/components/profile/ProfileSettingsClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata: Metadata = {
  title: 'Hồ sơ cá nhân | Sinh viên LHU',
  description: 'Cập nhật thông tin cá nhân và đổi mật khẩu tài khoản sinh viên.',
};

export default async function StudentProfilePage() {
  const { user, role } = await requireRole('student');
  const profile = await getUserProfileFromDb(user.id, role);

  if (!profile) {
    redirect('/login');
  }

  return <ProfileSettingsClient initialProfile={profile} />;
}
