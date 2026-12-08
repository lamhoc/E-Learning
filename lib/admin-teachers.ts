import 'server-only';

import { In } from 'typeorm';
import { getDataSource } from '@/lib/db/data-source';
import {
  ProfileSchema,
  TeacherApplicationSchema,
  UserRoleSchema,
  UserSchema,
} from '@/lib/db/entities';
import { sanitizeVietnameseText } from '@/lib/utils';

export type TeacherAccount = {
  id: string;
  fullName: string;
  phone: string | null;
  email: string;
  createdAt: string;
  isBlocked: boolean;
  bannedUntil: string | null;
};

/**
 * Danh sách tài khoản giảng viên (role = 'teacher') kèm Email/Gmail & trạng thái khóa,
 * dùng chung cơ chế `is_blocked` / `banned_until` với trang Quản lý Sinh viên.
 * Duyệt đầy đủ theo `teacherIds` và đối chiếu cả `users`, `profiles`, `teacher_applications`
 * để 100% giảng viên đều hiện đầy đủ họ tên và địa chỉ Email/Gmail.
 */
export async function getAdminTeachersList(): Promise<TeacherAccount[]> {
  try {
    const ds = await getDataSource();

    const teacherRoles = await ds.getRepository(UserRoleSchema).find({
      select: { user_id: true, created_at: true },
      where: { role: 'teacher' },
    });

    const teacherIds = teacherRoles.map((r) => r.user_id);
    if (teacherIds.length === 0) return [];

    const [profiles, users, applications] = await Promise.all([
      ds.getRepository(ProfileSchema).find({
        where: { id: In(teacherIds) },
      }),
      ds.getRepository(UserSchema).find({
        where: { id: In(teacherIds) },
      }),
      ds.getRepository(TeacherApplicationSchema).find({
        select: { user_id: true, email: true },
        where: { user_id: In(teacherIds) },
      }),
    ]);

    const normId = (val: string) => String(val ?? '').trim().toLowerCase();
    const roleMap = new Map(teacherRoles.map((r) => [normId(r.user_id), r]));
    const profileMap = new Map(profiles.map((p) => [normId(p.id), p]));
    const userMap = new Map(users.map((u) => [normId(u.id), u]));
    const appMap = new Map(applications.map((a) => [normId(a.user_id), a]));

    const accounts: TeacherAccount[] = teacherIds.map((id) => {
      const key = normId(id);
      const profile = profileMap.get(key);
      const authUser = userMap.get(key);
      const appRecord = appMap.get(key);
      const roleRecord = roleMap.get(key);

      const isBannedByDuration = Boolean(
        authUser?.banned_until && new Date(authUser.banned_until) > new Date(),
      );
      const isBlocked = Boolean(authUser?.is_blocked) || isBannedByDuration;

      const resolvedEmail =
        authUser?.email?.trim() || appRecord?.email?.trim() || 'Chưa cập nhật email';

      const fallbackNameFromEmail =
        resolvedEmail.includes('@') ? resolvedEmail.split('@')[0] : 'Giảng viên';

      const createdAt =
        profile?.created_at ||
        authUser?.created_at ||
        roleRecord?.created_at ||
        new Date().toISOString();

      return {
        id,
        fullName: sanitizeVietnameseText(profile?.full_name || fallbackNameFromEmail || 'Giảng viên'),
        phone: profile?.phone ?? null,
        email: resolvedEmail,
        createdAt,
        isBlocked,
        bannedUntil: authUser?.banned_until ?? null,
      };
    });

    return accounts.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  } catch (error) {
    console.error('Unexpected error loading teacher list:', error);
    return [];
  }
}
