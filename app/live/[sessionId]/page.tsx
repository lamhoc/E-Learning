import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AlertCircle, ArrowLeft, History, VideoOff } from 'lucide-react';
import { getCurrentProfile, requireAuth } from '@/lib/auth-cache';
import { getRepo } from '@/lib/db/data-source';
import { LiveClassSchema } from '@/lib/db/entities';
import {
  canUserAccessLiveSession,
  enrichLiveClassSummaries,
  ensureLiveClassTables,
  getLiveClassMessages,
  isValidUuid,
  normalizeUuid,
} from '@/lib/live-classes/server';
import { formatDateTimeVi, formatDurationVietnamese } from '@/lib/live-classes/types';
import { LiveRoomClient } from '@/components/live/live-room-client';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type PageProps = {
  params: Promise<{ sessionId: string }>;
};

export default async function LiveClassroomPage({ params }: PageProps) {
  const { user, role } = await requireAuth();
  if (role !== 'teacher' && role !== 'student') {
    redirect(role === 'admin' ? '/admin' : '/login');
  }

  const { sessionId } = await params;
  const backHref = role === 'teacher' ? '/teacher/live-classes' : '/student/live-classes';

  if (!isValidUuid(sessionId)) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-slate-50 dark:bg-[#070D18] p-4">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] p-6 text-center space-y-4 shadow-sm">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
            <AlertCircle className="size-6" />
          </span>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            Mã phòng học không hợp lệ
          </h1>
          <Link
            href={backHref}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4 py-2.5 transition"
          >
            <ArrowLeft className="size-4" />
            <span>Quay lại Lớp học trực tuyến</span>
          </Link>
        </div>
      </div>
    );
  }

  await ensureLiveClassTables();
  const sid = normalizeUuid(sessionId);
  const liveRepo = await getRepo(LiveClassSchema);
  const session = await liveRepo.findOne({ where: { id: sid } });

  if (!session) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-slate-50 dark:bg-[#070D18] p-4">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] p-6 text-center space-y-4 shadow-sm">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500">
            <VideoOff className="size-6" />
          </span>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            Không tìm thấy phòng học trực tuyến
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Phòng học có thể không tồn tại hoặc đường dẫn đã thay đổi.
          </p>
          <Link
            href={backHref}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4 py-2.5 transition"
          >
            <ArrowLeft className="size-4" />
            <span>Quay lại danh sách</span>
          </Link>
        </div>
      </div>
    );
  }

  const allowed = await canUserAccessLiveSession(session, user.id, role);
  if (!allowed) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-slate-50 dark:bg-[#070D18] p-4">
        <div className="max-w-md w-full rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-[#111C2D] p-6 text-center space-y-4 shadow-sm">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
            <AlertCircle className="size-6" />
          </span>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            Không có quyền truy cập phòng học
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Buổi học này thuộc phạm vi lớp học phần mà tài khoản của bạn không tham gia.
          </p>
          <Link
            href={backHref}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4 py-2.5 transition"
          >
            <ArrowLeft className="size-4" />
            <span>Quay lại Lớp học trực tuyến</span>
          </Link>
        </div>
      </div>
    );
  }

  const [enrichedList, profileInfo, initialMessages] = await Promise.all([
    enrichLiveClassSummaries([session]),
    getCurrentProfile(),
    getLiveClassMessages(sid),
  ]);

  const summary = enrichedList[0];

  if (summary.status === 'ended') {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-slate-50 dark:bg-[#070D18] p-4">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] p-6 text-center space-y-4 shadow-sm">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
            <VideoOff className="size-6" />
          </span>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            Buổi học trực tuyến đã kết thúc
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            <strong className="text-slate-900 dark:text-white">{summary.title}</strong> đã kết thúc lúc{' '}
            {formatDateTimeVi(summary.endedAt, true)} (Thời lượng:{' '}
            {formatDurationVietnamese(summary.durationSeconds)}).
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            {role === 'teacher' ? (
              <Link
                href="/teacher/live-classes?tab=history"
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4 py-2.5 transition"
              >
                <History className="size-4" />
                <span>Xem lịch sử & điểm danh</span>
              </Link>
            ) : (
              <Link
                href="/student/live-classes"
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4 py-2.5 transition"
              >
                <ArrowLeft className="size-4" />
                <span>Quay lại danh sách lớp đang mở</span>
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <LiveRoomClient
      initialSession={summary}
      initialMessages={initialMessages}
      currentUser={{
        id: normalizeUuid(user.id),
        fullName: profileInfo.fullName || user.email,
        email: user.email,
        studentCode: profileInfo.studentCode,
        role,
      }}
    />
  );
}
