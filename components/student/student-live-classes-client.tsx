'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Clock3,
  GraduationCap,
  Info,
  Radio,
  RefreshCw,
  Users,
  Video,
  X,
} from 'lucide-react';
import { NotificationBell } from '@/components/layout/notification-bell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  formatDateTimeVi,
  type LiveClassSummary,
} from '@/lib/live-classes/types';

type StudentLiveClassesClientProps = {
  initialActiveSessions: LiveClassSummary[];
};

export function StudentLiveClassesClient({
  initialActiveSessions,
}: StudentLiveClassesClientProps) {
  const searchParams = useSearchParams();
  const [activeSessions, setActiveSessions] = useState<LiveClassSummary[]>(initialActiveSessions);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [endedNotice, setEndedNotice] = useState<string>(
    searchParams.get('ended') === '1'
      ? 'Giảng viên đã kết thúc buổi học trực tuyến vừa rồi.'
      : '',
  );

  const fetchActiveSessions = useCallback(async (silent = false) => {
    if (!silent) setIsRefreshing(true);
    try {
      const res = await fetch('/api/live-classes', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { activeSessions?: LiveClassSummary[] };
      if (Array.isArray(data.activeSessions)) {
        setActiveSessions(data.activeSessions);
      }
    } catch {
      // Bỏ qua lỗi mạng thoáng qua
    } finally {
      if (!silent) setIsRefreshing(false);
    }
  }, []);

  // Tự động làm mới danh sách lớp đang mở mỗi 6 giây & khi quay lại tab
  useEffect(() => {
    const interval = window.setInterval(() => {
      void fetchActiveSessions(true);
    }, 6000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void fetchActiveSessions(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [fetchActiveSessions]);

  return (
    <div className="min-w-0 w-full">
      {/* Topbar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0B1628]/95 backdrop-blur px-4 sm:px-6 lg:px-8 py-3.5">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-rose-600 text-white shadow-sm shadow-rose-600/25">
              <Video className="size-5" />
            </span>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                Lớp học trực tuyến
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                Hiển thị các buổi học trực tuyến đang diễn ra — tự động cập nhật
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void fetchActiveSessions(false)}
              disabled={isRefreshing}
              className="gap-1.5 border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C2D] text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <RefreshCw className={`size-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </Button>
            <NotificationBell />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {endedNotice && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50 dark:bg-blue-950/40 px-4 py-3 text-sm text-blue-900 dark:text-blue-200">
            <div className="flex items-center gap-2">
              <Info className="size-4 shrink-0 text-blue-600 dark:text-blue-400" />
              <span>{endedNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setEndedNotice('')}
              className="text-blue-600 hover:text-blue-800 dark:text-blue-400 cursor-pointer"
              aria-label="Đóng thông báo"
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Radio className={`size-4 ${activeSessions.length > 0 ? 'text-rose-500 animate-pulse' : 'text-slate-400'}`} />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Phòng học đang mở ({activeSessions.length})
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Tự động làm mới mỗi 6 giây
          </span>
        </div>

        {activeSessions.length === 0 ? (
          <Card className="w-full rounded-2xl border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111C2D]">
            <CardContent className="flex flex-col items-center justify-center py-16 px-4 text-center">
              <span className="grid size-14 place-items-center rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400">
                <Video className="size-7" />
              </span>
              <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-white">
                Hiện chưa có lớp học trực tuyến nào đang mở
              </h3>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md leading-relaxed">
                Khi giảng viên mở lớp, phòng học sẽ xuất hiện ngay tại đây để bạn tham gia chỉ với một chạm.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch justify-items-stretch w-full min-w-0">
            {activeSessions.map((session) => (
              <Card
                key={session.id}
                className="w-full min-w-0 h-full flex flex-col justify-between rounded-2xl border-rose-200 dark:border-rose-900/60 bg-white dark:bg-[#111C2D] shadow-sm hover:shadow-md transition-all"
              >
                <CardContent className="p-5 flex flex-col justify-between h-full gap-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <Badge className="gap-1.5 bg-rose-600 text-white border-0 font-bold text-[11px] px-2.5 py-0.5">
                        <span className="size-2 rounded-full bg-white animate-ping" />
                        <span>ĐANG DIỄN RA</span>
                      </Badge>
                      <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md">
                        {session.roomCode}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                        {session.title}
                      </h3>
                      <p className="mt-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                        <GraduationCap className="size-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                        <span className="truncate">Giảng viên: {session.teacherName}</span>
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                        {session.className ? `Lớp: ${session.className}` : 'Mở chung toàn trường'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300 pt-1">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock3 className="size-3.5 text-amber-600 dark:text-amber-400" />
                        <span>Bắt đầu: {formatDateTimeVi(session.startedAt)}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>{session.onlineCount} đang tham gia</span>
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                    <Link
                      href={`/live/${session.id}`}
                      prefetch={false}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4 py-2.5 shadow-sm shadow-blue-600/25 transition"
                    >
                      <Video className="size-4" />
                      <span>Tham gia lớp học</span>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
