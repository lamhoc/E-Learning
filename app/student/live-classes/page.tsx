import { Suspense } from 'react';
import { requireRole } from '@/lib/auth-cache';
import { getStudentActiveLiveClasses } from '@/lib/live-classes/server';
import { StudentLiveClassesClient } from '@/components/student/student-live-classes-client';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata = {
  title: 'Lớp học trực tuyến | Sinh viên LHU',
  description: 'Theo dõi và tham gia ngay các lớp học trực tuyến đang diễn ra.',
};

export default async function StudentLiveClassesPage() {
  const { user } = await requireRole('student');
  const activeSessions = await getStudentActiveLiveClasses(user.id);

  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Đang tải Lớp học trực tuyến...</div>}>
      <StudentLiveClassesClient initialActiveSessions={activeSessions} />
    </Suspense>
  );
}
