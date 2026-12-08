import 'server-only';

import { revalidatePath } from 'next/cache';
import { getDataSource } from '@/lib/db/data-source';
import {
  ProfileSchema,
  UserRoleSchema,
  UserSchema,
  type AppRole,
} from '@/lib/db/entities';
import { sanitizeVietnameseText } from '@/lib/utils';
import type { UserProfileDto } from './types';

export type { UserProfileDto };

/**
 * Truy vấn trực tiếp hồ sơ mới nhất của người dùng từ SQL Server AutoBankELearning.
 * Tuyệt đối không truy vấn hoặc trả về cột password_hash.
 */
export async function getUserProfileFromDb(
  userId: string,
  fallbackRole?: AppRole | null,
): Promise<UserProfileDto | null> {
  const ds = await getDataSource();

  const [dbUser, profileRow, roleRow] = await Promise.all([
    ds.getRepository(UserSchema).findOne({
      select: {
        id: true,
        email: true,
        created_at: true,
        updated_at: true,
      },
      where: { id: userId },
    }),
    ds.getRepository(ProfileSchema).findOne({
      where: { id: userId },
    }),
    ds.getRepository(UserRoleSchema).findOne({
      where: { user_id: userId },
    }),
  ]);

  if (!dbUser) return null;

  const resolvedRole: AppRole = roleRow?.role ?? fallbackRole ?? 'student';
  const fallbackName = dbUser.email.split('@')[0] || 'Người dùng';
  const fullName = sanitizeVietnameseText(profileRow?.full_name || fallbackName) || fallbackName;

  return {
    id: dbUser.id,
    fullName,
    phone: profileRow?.phone ? profileRow.phone.trim() : null,
    email: dbUser.email,
    role: resolvedRole,
    studentCode: profileRow?.student_code ?? null,
    createdAt: profileRow?.created_at || dbUser.created_at,
    updatedAt: profileRow?.updated_at || dbUser.updated_at,
  };
}

/**
 * Đồng bộ lại bộ nhớ đệm Next.js trên toàn bộ layout/route hiển thị Tên & SĐT của 3 vai trò.
 */
export function revalidateProfilePaths(): void {
  const paths: Array<[string, ('layout' | 'page')?]> = [
    ['/admin', 'layout'],
    ['/teacher', 'layout'],
    ['/student', 'layout'],
    ['/admin/profile', 'page'],
    ['/teacher/profile', 'page'],
    ['/student/profile', 'page'],
    ['/admin/student-management', 'page'],
    ['/admin/teacher-access', 'page'],
    ['/teacher/dashboard', 'page'],
    ['/teacher/classes', 'page'],
    ['/student/dashboard', 'page'],
    ['/student/classes', 'page'],
  ];

  for (const [path, type] of paths) {
    try {
      revalidatePath(path, type);
    } catch {
      // Bỏ qua an toàn nếu gọi ngoài request context
    }
  }
}
