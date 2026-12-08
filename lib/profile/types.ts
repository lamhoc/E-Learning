import type { AppRole } from '@/lib/db/entities';

export type UserProfileDto = {
  id: string;
  fullName: string;
  phone: string | null;
  email: string;
  role: AppRole;
  studentCode: string | null;
  createdAt: string;
  updatedAt: string;
};
