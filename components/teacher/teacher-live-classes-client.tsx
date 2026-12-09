'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  CalendarClock,
  Clock3,
  Download,
  ExternalLink,
  History,
  LoaderCircle,
  Play,
  Radio,
  RefreshCw,
  Search,
  Square,
  Users,
  Video,
  X,
} from 'lucide-react';
import { NotificationBell } from '@/components/layout/notification-bell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  buildAttendanceCsvContent,
  formatDateTimeVi,
  formatDurationVietnamese,
  formatTimeOnlyVi,
  triggerCsvDownload,
  type LiveClassHistoryDetail,
  type LiveClassOptionItem,
  type LiveClassSummary,
} from '@/lib/live-classes/types';

type TeacherLiveClassesClientProps = {
  initialActiveSessions: LiveClassSummary[];
  initialHistorySessions: LiveClassSummary[];
  teacherClasses: LiveClassOptionItem[];
};

export function TeacherLiveClassesClient({
  initialActiveSessions,
  initialHistorySessions,
  teacherClasses,
}: TeacherLiveClassesClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab') === 'history' ? 'history' : 'live';

  const [activeTab, setActiveTab] = useState<'live' | 'history'>(initialTab);
  const [activeSessions, setActiveSessions] = useState<LiveClassSummary[]>(initialActiveSessions);
  const [historySessions, setHistorySessions] = useState<LiveClassSummary[]>(initialHistorySessions);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Form tạo & mở lớp mới
  const [title, setTitle] = useState('');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [formError, setFormError] = useState('');
  const [bannerMessage, setBannerMessage] = useState('');

  // Kết thúc lớp từ danh sách
  const [endingSessionId, setEndingSessionId] = useState<string | null>(null);
  const [confirmEndSession, setConfirmEndSession] = useState<LiveClassSummary | null>(null);

  // Tìm kiếm & Chi tiết lịch sử điểm danh
  const [searchQuery, setSearchQuery] = useState('');
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [selectedHistoryDetail, setSelectedHistoryDetail] =
    useState<LiveClassHistoryDetail | null>(null);
  const [exportingSessionId, setExportingSessionId] = useState<string | null>(null);

  // Bộ đếm đồng hồ trực tiếp cho các phòng đang mở (Client-only sau mount, chống Hydration Mismatch)
  const [nowMs, setNowMs] = useState<number | null>(null);
  useEffect(() => {
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Đồng bộ tab nếu query ?tab=history thay đổi
  useEffect(() => {
    if (searchParams.get('tab') === 'history') {
      setActiveTab('history');
    }
  }, [searchParams]);

  const refreshData = useCallback(async (silent = false) => {
    if (!silent) setIsRefreshing(true);
    try {
      const res = await fetch('/api/live-classes', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as {
        activeSessions?: LiveClassSummary[];
        historySessions?: LiveClassSummary[];
      };
      if (Array.isArray(data.activeSessions)) setActiveSessions(data.activeSessions);
      if (Array.isArray(data.historySessions)) setHistorySessions(data.historySessions);
    } catch {
      // Giữ nguyên dữ liệu hiện có nếu lỗi mạng tạm thời
    } finally {
      if (!silent) setIsRefreshing(false);
    }
  }, []);

  // Tự động cập nhật nhẹ mỗi 10s khi đang có phòng live
  useEffect(() => {
    if (activeSessions.length === 0) return;
    const interval = window.setInterval(() => {
      void refreshData(true);
    }, 10000);
    return () => window.clearInterval(interval);
  }, [activeSessions.length, refreshData]);

  async function handleCreateAndOpen(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (trimmed.length < 2) {
      setFormError('Vui lòng nhập tên buổi học trực tuyến (tối thiểu 2 ký tự).');
      return;
    }

    setFormError('');
    setBannerMessage('');
    setIsCreating(true);
    try {
      const res = await fetch('/api/live-classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: trimmed,
          classId: selectedClassId || null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        session?: LiveClassSummary;
        error?: string;
      };
      if (!res.ok || !data.session) {
        setFormError(data.error || 'Không thể mở lớp học trực tuyến.');
        return;
      }

      setTitle('');
      router.push(`/live/${data.session.id}`);
    } catch {
      setFormError('Không thể kết nối tới máy chủ. Vui lòng thử lại.');
    } finally {
      setIsCreating(false);
    }
  }

  async function handleConfirmEndSession() {
    if (!confirmEndSession || endingSessionId) return;
    const target = confirmEndSession;
    setEndingSessionId(target.id);
    setConfirmEndSession(null);

    try {
      const res = await fetch(`/api/live-classes/${target.id}/end`, { method: 'POST' });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFormError(data.error || 'Không thể kết thúc buổi học.');
        return;
      }
      setBannerMessage(`Đã kết thúc buổi học "${target.title}" và lưu lịch sử điểm danh thành công.`);
      await refreshData(false);
      setActiveTab('history');
    } catch {
      setFormError('Lỗi kết nối khi kết thúc lớp học.');
    } finally {
      setEndingSessionId(null);
    }
  }

  async function handleOpenHistoryDetail(sessionId: string) {
    setDetailModalOpen(true);
    setIsLoadingDetail(true);
    setDetailError('');
    setSelectedHistoryDetail(null);

    try {
      const res = await fetch(`/api/live-classes/${sessionId}/history`, { cache: 'no-store' });
      const data = (await res.json().catch(() => ({}))) as {
        history?: LiveClassHistoryDetail;
        error?: string;
      };
      if (!res.ok || !data.history) {
        setDetailError(data.error || 'Không thể tải danh sách điểm danh.');
        return;
      }
      setSelectedHistoryDetail(data.history);
    } catch {
      setDetailError('Không thể kết nối tới máy chủ để lấy dữ liệu điểm danh.');
    } finally {
      setIsLoadingDetail(false);
    }
  }

  async function handleExportCsv(session: LiveClassSummary, existingDetail?: LiveClassHistoryDetail | null) {
    if (exportingSessionId) return;
    setExportingSessionId(session.id);
    try {
      let detail = existingDetail ?? null;
      if (!detail || detail.id !== session.id) {
        const res = await fetch(`/api/live-classes/${session.id}/history`, { cache: 'no-store' });
        const data = (await res.json().catch(() => ({}))) as { history?: LiveClassHistoryDetail };
        if (res.ok && data.history) {
          detail = data.history;
        }
      }
      if (!detail) return;
      const csv = buildAttendanceCsvContent(detail);
      triggerCsvDownload(csv, `diem_danh_${detail.title}`);
    } finally {
      setExportingSessionId(null);
    }
  }

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return historySessions;
    return historySessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        (s.className || '').toLowerCase().includes(q) ||
        s.roomCode.toLowerCase().includes(q),
    );
  }, [historySessions, searchQuery]);

  const totalHistoryDuration = useMemo(
    () => historySessions.reduce((sum, s) => sum + (s.durationSeconds || 0), 0),
    [historySessions],
  );

  const totalHistoryParticipants = useMemo(
    () => historySessions.reduce((sum, s) => sum + (s.participantCount || 0), 0),
    [historySessions],
  );

  return (
    <div className="min-w-0 w-full">
      {/* Topbar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0B1628]/95 backdrop-blur px-4 sm:px-6 lg:px-8 py-3.5">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-600 text-white shadow-sm shadow-blue-600/30">
              <Video className="size-5" />
            </span>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                Lớp học trực tuyến
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                Mở phòng giảng dạy WebRTC trực tiếp & quản lý lịch sử điểm danh
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void refreshData(false)}
              disabled={isRefreshing}
              className="gap-1.5 border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C2D] text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <RefreshCw className={`size-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Làm mới</span>
            </Button>
            <NotificationBell />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Thanh chuyển Tab chuẩn đồng bộ xanh dương */}
        <div className="max-w-full overflow-x-auto no-scrollbar">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-200/80 dark:bg-[#111C2D] p-1.5 border border-slate-300/80 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab('live')}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs sm:text-sm whitespace-nowrap shrink-0 transition cursor-pointer ${
                activeTab === 'live'
                  ? '!bg-blue-600 !text-white font-semibold shadow-md shadow-blue-600/30 ring-1 ring-blue-400/40'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/70 font-medium'
              }`}
            >
              <Radio className={`size-4 ${activeTab === 'live' ? 'text-white' : 'text-rose-500'}`} />
              <span>Mở lớp & Phòng đang diễn ra</span>
              {activeSessions.length > 0 && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    activeTab === 'live'
                      ? 'bg-white text-blue-700'
                      : 'bg-rose-500 text-white'
                  }`}
                >
                  {activeSessions.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs sm:text-sm whitespace-nowrap shrink-0 transition cursor-pointer ${
                activeTab === 'history'
                  ? '!bg-blue-600 !text-white font-semibold shadow-md shadow-blue-600/30 ring-1 ring-blue-400/40'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800/70 font-medium'
              }`}
            >
              <History className={`size-4 ${activeTab === 'history' ? 'text-white' : 'text-blue-600 dark:text-blue-400'}`} />
              <span>Lịch sử lớp học trực tuyến</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  activeTab === 'history'
                    ? 'bg-white text-blue-700'
                    : 'bg-slate-300/80 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                }`}
              >
                {historySessions.length}
              </span>
            </button>
          </div>
        </div>

        {/* Thông báo phản hồi */}
        {bannerMessage && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/35 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
            <span>{bannerMessage}</span>
            <button
              type="button"
              onClick={() => setBannerMessage('')}
              className="text-emerald-600 hover:text-emerald-800 dark:text-emerald-400 cursor-pointer"
              aria-label="Đóng thông báo"
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        {formError && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/35 px-4 py-3 text-sm text-rose-800 dark:text-rose-200">
            <span>{formError}</span>
            <button
              type="button"
              onClick={() => setFormError('')}
              className="text-rose-600 hover:text-rose-800 dark:text-rose-400 cursor-pointer"
              aria-label="Đóng lỗi"
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        {/* ═══════════════════════ TAB 1: MỞ LỚP & PHÒNG ĐANG DIỄN RA ═══════════════════════ */}
        {activeTab === 'live' && (
          <div className="space-y-6">
            {/* Khung tạo & mở lớp học trực tuyến mới */}
            <Card className="w-full min-w-0 rounded-2xl border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] shadow-sm overflow-hidden">
              <CardHeader className="border-b border-slate-100 dark:border-slate-800 bg-gradient-to-r from-blue-50/80 via-indigo-50/60 to-white dark:from-[#13223A] dark:via-[#111C2D] dark:to-[#111C2D]">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-600 text-white shadow-sm">
                    <Play className="size-5 fill-current" />
                  </span>
                  <div>
                    <CardTitle className="text-base font-bold text-slate-900 dark:text-white">
                      Mở lớp học trực tuyến mới
                    </CardTitle>
                    <CardDescription className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      Đặt tên buổi học, chọn lớp học phần áp dụng và bắt đầu giảng dạy trực tiếp kèm camera, micro, trình chiếu & điểm danh tự động.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-5 sm:p-6">
                <form onSubmit={handleCreateAndOpen} className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
                  <div className="lg:col-span-5 space-y-1.5">
                    <label
                      htmlFor="live-class-title"
                      className="block text-sm font-semibold text-slate-800 dark:text-slate-100"
                    >
                      Tên lớp học trực tuyến <span className="text-rose-600">*</span>
                    </label>
                    <Input
                      id="live-class-title"
                      type="text"
                      required
                      maxLength={250}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="VD: Ôn tập giữa kỳ Nhập môn Lập trình — Tuần 5"
                      className="h-10 bg-white dark:bg-[#162235] border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="lg:col-span-4 space-y-1.5">
                    <label
                      htmlFor="live-class-scope"
                      className="block text-sm font-semibold text-slate-800 dark:text-slate-100"
                    >
                      Lớp học phần áp dụng
                    </label>
                    <select
                      id="live-class-scope"
                      value={selectedClassId}
                      onChange={(e) => setSelectedClassId(e.target.value)}
                      className="h-10 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#162235] px-3 text-sm text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    >
                      <option value="">Mở cho tất cả sinh viên (Chuyên đề chung)</option>
                      {teacherClasses.map((cls) => (
                        <option key={cls.id} value={cls.id}>
                          {cls.name} ({cls.classCode}) — {cls.subjectName}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="lg:col-span-3">
                    <Button
                      type="submit"
                      disabled={isCreating}
                      className="h-10 w-full gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-sm shadow-blue-600/25 cursor-pointer"
                    >
                      {isCreating ? (
                        <>
                          <LoaderCircle className="size-4 animate-spin" />
                          <span>Đang mở phòng...</span>
                        </>
                      ) : (
                        <>
                          <Video className="size-4" />
                          <span>Mở lớp học trực tuyến ngay</span>
                        </>
                      )}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            {/* Danh sách phòng đang mở LIVE */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="inline-flex size-2.5 rounded-full bg-rose-500 animate-pulse" />
                  <span>Phòng học đang mở ({activeSessions.length})</span>
                </h2>
              </div>

              {activeSessions.length === 0 ? (
                <Card className="w-full rounded-2xl border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111C2D]">
                  <CardContent className="flex flex-col items-center justify-center py-12 text-center px-4">
                    <span className="grid size-12 place-items-center rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400">
                      <Video className="size-6" />
                    </span>
                    <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                      Chưa có lớp học trực tuyến nào đang mở
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md">
                      Nhập tên buổi học ở khung trên và nhấn &ldquo;Mở lớp học trực tuyến ngay&rdquo; để bắt đầu phòng giảng dạy trực tiếp.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch w-full min-w-0">
                  {activeSessions.map((session) => {
                    const liveSec =
                      nowMs !== null
                        ? Math.max(
                            session.durationSeconds,
                            Math.floor((nowMs - Date.parse(session.startedAt)) / 1000),
                          )
                        : session.durationSeconds;

                    return (
                      <Card
                        key={session.id}
                        className="w-full min-w-0 h-full flex flex-col justify-between rounded-2xl border-rose-200 dark:border-rose-900/60 bg-white dark:bg-[#111C2D] shadow-sm"
                      >
                        <CardContent className="p-5 flex flex-col justify-between h-full gap-4">
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <Badge className="gap-1.5 bg-rose-600 text-white border-0 font-bold text-[11px] px-2.5 py-0.5">
                                <span className="size-2 rounded-full bg-white animate-ping" />
                                <span>ĐANG MỞ</span>
                              </Badge>
                              <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md">
                                {session.roomCode}
                              </span>
                            </div>

                            <div>
                              <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                                {session.title}
                              </h3>
                              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                                {session.className
                                  ? `Lớp: ${session.className}`
                                  : 'Phạm vi: Mở cho tất cả sinh viên'}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                              <span className="inline-flex items-center gap-1.5">
                                <Clock3 className="size-3.5 text-blue-600 dark:text-blue-400" />
                                <span suppressHydrationWarning>
                                  Đã mở: {formatDurationVietnamese(liveSec)}
                                </span>
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <Users className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                                <span>
                                  {session.onlineCount} đang trong phòng ({session.participantCount} lượt vào)
                                </span>
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                            <Link
                              href={`/live/${session.id}`}
                              prefetch={false}
                              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold px-4 py-2.5 transition shadow-xs whitespace-nowrap"
                            >
                              <ExternalLink className="size-4" />
                              <span>Vào lại phòng</span>
                            </Link>
                            <Button
                              type="button"
                              variant="outline"
                              disabled={endingSessionId === session.id}
                              onClick={() => setConfirmEndSession(session)}
                              className="gap-1.5 rounded-xl border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-xs sm:text-sm font-semibold px-4 py-2.5 h-auto cursor-pointer whitespace-nowrap"
                            >
                              {endingSessionId === session.id ? (
                                <LoaderCircle className="size-4 animate-spin" />
                              ) : (
                                <Square className="size-3.5 fill-current" />
                              )}
                              <span>Kết thúc lớp</span>
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ═══════════════════════ TAB 2: LỊCH SỬ LỚP HỌC TRỰC TUYẾN & ĐIỂM DANH ═══════════════════════ */}
        {activeTab === 'history' && (
          <div className="space-y-5">
            {/* 3 Thẻ KPI Lịch sử */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch justify-items-stretch w-full min-w-0">
              <Card className="w-full min-w-0 rounded-2xl border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D]">
                <CardContent className="p-4 flex items-center gap-3.5">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-blue-500/15 text-blue-600 dark:text-blue-400">
                    <History className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Buổi học đã kết thúc
                    </p>
                    <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                      {historySessions.length}
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card className="w-full min-w-0 rounded-2xl border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D]">
                <CardContent className="p-4 flex items-center gap-3.5">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                    <Clock3 className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Tổng thời lượng giảng dạy
                    </p>
                    <p className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white truncate">
                      {formatDurationVietnamese(totalHistoryDuration)}
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card className="w-full min-w-0 rounded-2xl border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D]">
                <CardContent className="p-4 flex items-center gap-3.5">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                    <Users className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Tổng lượt người tham gia
                    </p>
                    <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                      {totalHistoryParticipants}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Thanh tìm kiếm + Bảng Lịch sử */}
            <Card className="w-full min-w-0 rounded-2xl border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] overflow-hidden">
              <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 dark:border-slate-800 p-5">
                <div>
                  <CardTitle className="text-base font-bold text-slate-900 dark:text-white">
                    Lịch sử các buổi học trực tuyến & Điểm danh
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Toàn bộ dữ liệu được lưu bền vững trong SQL Server AutoBankELearning.
                  </CardDescription>
                </div>

                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
                  <Input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm theo tên buổi học, lớp..."
                    className="h-9 pl-9 bg-white dark:bg-[#162235] border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </CardHeader>

              <CardContent className="p-0">
                {filteredHistory.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
                    <History className="size-10 text-slate-300 dark:text-slate-600" />
                    <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
                      {searchQuery.trim()
                        ? 'Không tìm thấy buổi học phù hợp'
                        : 'Chưa có buổi học trực tuyến nào đã kết thúc'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Sau khi bạn kết thúc một buổi học trực tuyến, thời lượng và danh sách điểm danh sẽ tự động hiển thị tại đây.
                    </p>
                  </div>
                ) : (
                  <div className="w-full max-w-full overflow-x-auto">
                    <Table className="min-w-[760px]">
                      <TableHeader className="bg-slate-50 dark:bg-[#0E1726]">
                        <TableRow>
                          <TableHead className="pl-5 font-semibold text-slate-700 dark:text-slate-200">
                            Tên lớp học trực tuyến
                          </TableHead>
                          <TableHead className="font-semibold text-slate-700 dark:text-slate-200">
                            Thời gian diễn ra
                          </TableHead>
                          <TableHead className="font-semibold text-slate-700 dark:text-slate-200">
                            Tổng thời lượng
                          </TableHead>
                          <TableHead className="font-semibold text-slate-700 dark:text-slate-200">
                            Số lượng người tham gia
                          </TableHead>
                          <TableHead className="pr-5 text-right font-semibold text-slate-700 dark:text-slate-200">
                            Hành động
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {filteredHistory.map((item) => (
                          <TableRow
                            key={item.id}
                            className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                          >
                            <TableCell className="pl-5 py-3.5 align-middle">
                              <p className="font-bold text-sm text-slate-900 dark:text-white">
                                {item.title}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                {item.className || 'Mở chung tất cả sinh viên'} ·{' '}
                                <span className="font-mono">{item.roomCode}</span>
                              </p>
                            </TableCell>

                            <TableCell className="py-3.5 align-middle text-xs text-slate-700 dark:text-slate-200 whitespace-nowrap">
                              <div className="flex items-center gap-1.5 font-medium">
                                <CalendarClock className="size-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                                <span>{formatDateTimeVi(item.startedAt)}</span>
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 pl-5">
                                Kết thúc: {formatTimeOnlyVi(item.endedAt, true)}
                              </p>
                            </TableCell>

                            <TableCell className="py-3.5 align-middle whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-800 dark:text-slate-200">
                                <Clock3 className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                                {formatDurationVietnamese(item.durationSeconds)}
                              </span>
                            </TableCell>

                            <TableCell className="py-3.5 align-middle whitespace-nowrap">
                              <Badge className="bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-semibold text-xs px-2.5 py-1">
                                {item.participantCount} người tham gia
                              </Badge>
                              {item.studentCount > 0 && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                                  ({item.studentCount} sinh viên)
                                </p>
                              )}
                            </TableCell>

                            <TableCell className="pr-5 py-3.5 text-right align-middle whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={() => void handleOpenHistoryDetail(item.id)}
                                  className="h-8 gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                                >
                                  <Users className="size-3.5" />
                                  <span>Xem danh sách tham gia</span>
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={exportingSessionId === item.id}
                                  onClick={() => void handleExportCsv(item)}
                                  className="h-8 gap-1.5 border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-xs font-semibold cursor-pointer whitespace-nowrap"
                                >
                                  {exportingSessionId === item.id ? (
                                    <LoaderCircle className="size-3.5 animate-spin" />
                                  ) : (
                                    <Download className="size-3.5" />
                                  )}
                                  <span>Xuất Excel (.csv)</span>
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </main>

      {/* ── MODAL XÁC NHẬN KẾT THÚC LỚP HỌC ── */}
      {confirmEndSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] p-6 shadow-2xl space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Xác nhận kết thúc lớp học trực tuyến?
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Kết thúc buổi học <strong className="text-slate-900 dark:text-white">{confirmEndSession.title}</strong> cho tất cả mọi người và lưu lịch sử điểm danh vào hệ thống?
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmEndSession(null)}
                className="cursor-pointer"
              >
                Hủy bỏ
              </Button>
              <Button
                type="button"
                onClick={() => void handleConfirmEndSession()}
                className="bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
              >
                Kết thúc lớp & Lưu điểm danh
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL CHI TIẾT LỊCH SỬ BUỔI HỌC & DANH SÁCH ĐIỂM DANH ── */}
      {detailModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/65 backdrop-blur-xs">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Chi tiết danh sách tham gia buổi học trực tuyến"
            className="flex max-h-[90dvh] w-[calc(100vw-1.5rem)] max-w-4xl flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-[#0A275C] px-5 py-4 text-white shrink-0">
              <div className="min-w-0">
                <h2 className="text-base font-bold truncate">
                  {selectedHistoryDetail?.title || 'Chi tiết điểm danh buổi học trực tuyến'}
                </h2>
                <p className="text-xs text-white/80 truncate mt-0.5">
                  {selectedHistoryDetail?.className || 'Báo cáo thời lượng & danh sách người tham gia'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailModalOpen(false)}
                aria-label="Đóng"
                className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white cursor-pointer shrink-0"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">
              {isLoadingDetail ? (
                <div className="flex items-center justify-center py-12 gap-2 text-sm text-slate-500 dark:text-slate-400">
                  <LoaderCircle className="size-5 animate-spin text-blue-600" />
                  <span>Đang tải danh sách điểm danh từ SQL Server...</span>
                </div>
              ) : detailError ? (
                <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 text-sm text-rose-700 dark:text-rose-300">
                  {detailError}
                </div>
              ) : selectedHistoryDetail ? (
                <>
                  {/* Tổng quan buổi học */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#162235] p-3">
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Bắt đầu
                      </p>
                      <p className="mt-1 text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                        {formatDateTimeVi(selectedHistoryDetail.startedAt, true)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#162235] p-3">
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Kết thúc
                      </p>
                      <p className="mt-1 text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                        {formatDateTimeVi(selectedHistoryDetail.endedAt, true)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#162235] p-3">
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Tổng thời lượng
                      </p>
                      <p className="mt-1 text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-400">
                        {formatDurationVietnamese(selectedHistoryDetail.durationSeconds)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#162235] p-3">
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Tổng người tham gia
                      </p>
                      <p className="mt-1 text-xs sm:text-sm font-bold text-blue-700 dark:text-blue-400">
                        {selectedHistoryDetail.participantCount} người ({selectedHistoryDetail.studentCount} SV)
                      </p>
                    </div>
                  </div>

                  {/* Bảng chi tiết những ai đã tham gia */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                    <div className="w-full max-w-full overflow-x-auto">
                      <Table className="min-w-[680px]">
                        <TableHeader className="bg-slate-50 dark:bg-[#0E1726]">
                          <TableRow>
                            <TableHead className="w-12 text-center font-semibold">STT</TableHead>
                            <TableHead className="font-semibold">Họ và tên</TableHead>
                            <TableHead className="font-semibold">MSSV</TableHead>
                            <TableHead className="font-semibold">Email</TableHead>
                            <TableHead className="font-semibold">Vai trò</TableHead>
                            <TableHead className="font-semibold">Giờ vào</TableHead>
                            <TableHead className="font-semibold">Giờ ra</TableHead>
                            <TableHead className="text-right font-semibold">Thời lượng</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {selectedHistoryDetail.participants.map((p, idx) => (
                            <TableRow key={p.id}>
                              <TableCell className="text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
                                {idx + 1}
                              </TableCell>
                              <TableCell className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                                {p.fullName}
                              </TableCell>
                              <TableCell className="font-mono text-xs text-slate-700 dark:text-slate-300">
                                {p.studentCode || '—'}
                              </TableCell>
                              <TableCell className="text-xs text-slate-600 dark:text-slate-300">
                                {p.email}
                              </TableCell>
                              <TableCell>
                                {p.role === 'teacher' ? (
                                  <Badge className="bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 text-[11px]">
                                    Giảng viên
                                  </Badge>
                                ) : (
                                  <Badge className="bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-blue-300 dark:border-blue-800 text-[11px]">
                                    Sinh viên
                                  </Badge>
                                )}
                              </TableCell>
                              <TableCell className="text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {formatTimeOnlyVi(p.joinedAt, true)}
                              </TableCell>
                              <TableCell className="text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {formatTimeOnlyVi(p.leftAt, true)}
                              </TableCell>
                              <TableCell className="text-right text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                                {formatDurationVietnamese(p.durationSeconds)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                </>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1726] px-5 py-3.5 shrink-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDetailModalOpen(false)}
                className="cursor-pointer"
              >
                Đóng
              </Button>
              {selectedHistoryDetail && (
                <Button
                  type="button"
                  onClick={() => void handleExportCsv(selectedHistoryDetail, selectedHistoryDetail)}
                  className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                >
                  <Download className="size-4" />
                  <span>Xuất Excel điểm danh (.csv)</span>
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
