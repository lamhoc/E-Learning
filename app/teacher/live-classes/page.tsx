import { Suspense } from 'react';
import { requireRole } from '@/lib/auth-cache';
import { getTeacherLiveClassesDashboardData } from '@/lib/live-classes/server';
import { TeacherLiveClassesClient } from '@/components/teacher/teacher-live-classes-client';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata = {
  title: 'Lớp học trực tuyến | Giảng viên LHU',
  description: 'Mở phòng học video trực tuyến, giảng dạy WebRTC và quản lý lịch sử điểm danh.',
};

export default async function TeacherLiveClassesPage() {
  const { user } = await requireRole('teacher');
  const data = await getTeacherLiveClassesDashboardData(user.id);

  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Đang tải Lớp học trực tuyến...</div>}>
      <TeacherLiveClassesClient
        initialActiveSessions={data.activeSessions}
        initialHistorySessions={data.historySessions}
        teacherClasses={data.teacherClasses}
      />
    </Suspense>
  );
}
