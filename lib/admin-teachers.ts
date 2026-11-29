import 'server-only';

import { In } from 'typeorm';
import { getDataSource } from '@/lib/db/data-source';
import { ProfileSchema, UserRoleSchema, UserSchema } from '@/lib/db/entities';
import { sanitizeVietnameseText } from '@/lib/utils';

export type TeacherAccount = {
  id: string;
  fullName: string;
  email: string;
  createdAt: string;
  isBlocked: boolean;
  bannedUntil: string | null;
};

/**
 * Danh sách tài khoản giảng viên (role = 'teacher') kèm trạng thái khóa,
 * dùng chung cơ chế `is_blocked` / `banned_until` với trang Sinh viên.
 */
export async function getAdminTeachersList(): Promise<TeacherAccount[]> {
  try {
    const ds = await getDataSource();

    const teacherRoles = await ds.getRepository(UserRoleSchema).find({
      select: { user_id: true },
      where: { role: 'teacher' },
    });

    const teacherIds = teacherRoles.map((r) => r.user_id);
    if (teacherIds.length === 0) return [];

    const [profiles, users] = await Promise.all([
      ds.getRepository(ProfileSchema).find({
        where: { id: In(teacherIds) },
        order: { created_at: 'DESC' },
      }),
      ds.getRepository(UserSchema).find({
        where: { id: In(teacherIds) },
      }),
    ]);

    const userMap = new Map(users.map((u) => [u.id, u]));

    return profiles.map((profile) => {
      const authUser = userMap.get(profile.id);
      const isBannedByDuration = Boolean(
        authUser?.banned_until && new Date(authUser.banned_until) > new Date(),
      );
      const isBlocked = Boolean(authUser?.is_blocked) || isBannedByDuration;

      return {
        id: profile.id,
        fullName: sanitizeVietnameseText(profile.full_name || 'Giảng viên'),
        email: authUser?.email ?? 'Chưa xác thực email',
        createdAt: profile.created_at || authUser?.created_at || new Date().toISOString(),
        isBlocked,
        bannedUntil: authUser?.banned_until ?? null,
      };
    });
  } catch (error) {
    console.error('Unexpected error loading teacher list:', error);
    return [];
  }
}
