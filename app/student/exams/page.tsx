import Link from 'next/link';
import {
  ArrowRight,
  Award,
  CalendarClock,
  Camera,
  CheckCircle2,
  Clock3,
  Eye,
  Lock,
  PenLine,
  Trophy,
  Zap,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  getStudentDashboardData,
  type StudentExam,
} from '@/lib/student-dashboard';
import type { ExamFinalSummary, ExamResultRecord } from '@/lib/student-results-types';
import { NotificationBell } from '@/components/layout/notification-bell';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata = {
  title: 'Đề thi & Kết quả | Đại học Lạc Hồng',
  description: 'Danh sách đề thi trực tuyến đang mở và lịch sử thi của sinh viên',
};

function getRelatedName(relation: { name: string } | { name: string }[] | null | undefined): string {
  if (!relation) return '';
  if (Array.isArray(relation)) return relation[0]?.name ?? '';
  return relation.name;
}

function formatDate(dateString: string | null, options?: Intl.DateTimeFormatOptions) {
  if (!dateString) return '—';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...options,
  }).format(date);
}

function getResultStatus(item: ExamResultRecord): { label: string; className: string } {
  switch (item.status) {
    case 'in_progress':
      return {
        label: 'Đang làm bài',
        className:
          'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300',
      };
    case 'pending_grading':
      return {
        label: 'Chờ chấm tự luận',
        className:
          'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300',
      };
    case 'completed':
      return {
        label: 'Đã chấm điểm',
        className:
          'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300',
      };
    case 'voided':
      return {
        label: 'Đã hủy',
        className:
          'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300',
      };
    default:
      return {
        label: 'Không xác định',
        className:
          'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300',
      };
  }
}

function ExamCard({
  exam,
  progress,
}: {
  exam: StudentExam;
  progress?: ExamFinalSummary;
}) {
  const usedAttempts = progress?.usedAttempts ?? 0;
  const maxAttempts = progress?.maxAttempts ?? exam.max_attempts;
  const isCompletedAll = Boolean(progress?.isCompletedAllAttempts);
  const hasActive = Boolean(progress?.hasActiveAttempt);
  const finalScore = progress?.finalScore ?? null;

  return (
    <Card
      className={`h-full flex flex-col justify-between rounded-2xl transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md bg-white dark:bg-[#111C2D] ${
        isCompletedAll
          ? 'border-slate-200 dark:border-slate-700/80'
          : 'border-emerald-200 dark:border-emerald-800/60'
      }`}
    >
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 p-5 pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {isCompletedAll ? (
            <Badge className="gap-1 border-emerald-200 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 font-semibold">
              <CheckCircle2 className="size-3" />
              <span>Đã hoàn thành ({usedAttempts}/{maxAttempts} lượt)</span>
            </Badge>
          ) : hasActive ? (
            <Badge className="border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold">
              Đang làm dở
            </Badge>
          ) : (
            <Badge className="border-primary/20 bg-primary/10 text-primary hover:bg-emerald-50">
              Đang mở thi
            </Badge>
          )}

          {!isCompletedAll && usedAttempts > 0 && (
            <Badge
              variant="outline"
              className="border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-[10px] font-semibold"
            >
              Đã làm {usedAttempts}/{maxAttempts} lượt
            </Badge>
          )}

          {exam.require_camera ? (
            <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30 text-[10px] font-semibold gap-1">
              <Camera className="size-3" />
              <span>Bắt buộc Camera</span>
            </Badge>
          ) : (
            <Badge variant="outline" className="border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 text-[10px]">
              Không yêu cầu Camera
            </Badge>
          )}
          {exam.auto_grade_essay ? (
            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px] font-semibold gap-1 whitespace-nowrap shrink-0">
              <Zap className="size-3 shrink-0" />
              <span>Tự chấm tự luận</span>
            </Badge>
          ) : (
            <Badge variant="outline" className="border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 text-[10px] gap-1 whitespace-nowrap shrink-0">
              <PenLine className="size-3 shrink-0" />
              <span>GV chấm tự luận</span>
            </Badge>
          )}
          {exam.show_answers_after_submit !== false ? (
            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px] font-semibold gap-1">
              <Eye className="size-3" />
              <span>Cho xem đáp án</span>
            </Badge>
          ) : (
            <Badge variant="outline" className="border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] gap-1">
              <Lock className="size-3 text-slate-400" />
              <span>Ẩn đáp án</span>
            </Badge>
          )}
        </div>
        {exam.available_until && (
          <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
            <Clock3 aria-hidden="true" className="size-3.5" />
            Đóng {formatDate(exam.available_until, { hour: '2-digit', minute: '2-digit' })}
          </span>
        )}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col justify-between p-5 pt-0">
        <div>
          <div className="min-h-[3rem]">
            <h3 className="text-base font-bold leading-snug text-slate-900 dark:text-white line-clamp-2">
              {exam.title}
            </h3>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 font-medium">
            {getRelatedName(exam.subject) || 'Môn học'}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Clock3 aria-hidden="true" className="size-3.5" />
              {exam.duration_minutes} phút
            </span>
            <span>
              Đã làm: <strong className="text-slate-800 dark:text-slate-200">{usedAttempts}/{maxAttempts}</strong> lượt
            </span>
          </div>

          {progress && progress.submittedAttemptsCount > 0 && (
            <div className="mt-3 flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 px-3 py-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
                <Trophy className="size-3.5 text-amber-500" />
                <span>Điểm chính thức</span>
              </span>
              {finalScore !== null ? (
                <span
                  className={`font-bold tabular-nums ${
                    finalScore >= 5.0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {finalScore.toLocaleString('vi-VN')} / 10
                </span>
              ) : (
                <span className="font-medium text-amber-700 dark:text-amber-300">Chờ GV chấm</span>
              )}
            </div>
          )}
        </div>
        <Link
          href={`/student/exams/${exam.id}`}
          className={`mt-4 flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold shadow-xs transition ${
            isCompletedAll
              ? 'border border-slate-200 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 text-slate-900 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-white'
              : 'bg-[#17372e] text-white hover:bg-[#20493e]'
          }`}
        >
          <span>
            {isCompletedAll
              ? 'Xem kết quả & Đáp án'
              : hasActive
                ? 'Tiếp tục làm bài'
                : 'Vào phòng thi'}
          </span>
          <ArrowRight className="size-4" />
        </Link>
      </CardContent>
    </Card>
  );
}

export default async function StudentExamsPage() {
  const data = await getStudentDashboardData();
  const initials = data.studentName
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase())
    .join('');

  const today = new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());

  return (
    <div className="min-w-0">
      <div className="min-w-0">
        <header className="hidden lg:block sticky top-0 z-20 border-b border-border bg-card/90 dark:bg-[#0B1628]/95 px-5 py-3 backdrop-blur sm:px-8 lg:px-10">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4">
            <p className="hidden text-xs font-medium capitalize text-slate-500 sm:block">{today}</p>

            <div className="ml-auto flex items-center gap-3">
              <NotificationBell userId={data.studentId} initialNotifications={data.notifications} />
              <Badge variant="outline" className="hidden gap-1.5 border-primary/20 bg-primary/10 text-primary sm:inline-flex">
                <CheckCircle2 data-icon="inline-start" /> {data.openExams.length} Đề thi đang mở
              </Badge>
              <span
                className="grid size-9 place-items-center rounded-full bg-primary/15 text-xs font-bold text-primary ring-1 ring-primary/30"
                aria-label={`Tài khoản ${data.studentName}`}
              >
                {initials || 'SV'}
              </span>
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-[1440px] space-y-9 px-5 py-7 sm:px-8 sm:py-8 lg:px-10">
          <section className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">
                Khảo thí & Đánh giá
              </p>
              <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-[28px]">
                Đề thi & Kết quả thi
              </h1>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                Làm bài thi trực tuyến và xem kết quả đồng bộ với Bảng điểm học tập.
              </p>
            </div>
            <Link
              href="/student/results"
              className={buttonVariants({
                variant: 'outline',
                size: 'sm',
                className:
                  'gap-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:hover:bg-slate-700',
              })}
            >
              <Trophy className="size-3.5 text-amber-500" />
              <span>Bảng điểm tổng hợp ({data.submittedAttemptCount})</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </section>

          {/* Section 1: Đề thi đang mở */}
          <section className="space-y-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">Đề thi hiện có</p>
              <h2 className="mt-1 text-lg font-bold tracking-tight text-slate-900 dark:text-white">Đề thi đang mở</h2>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                Các đề thi trong lớp của bạn đang còn thời gian làm bài
              </p>
            </div>
            {data.openExams.length ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 items-stretch">
                {data.openExams.map((exam) => (
                  <ExamCard
                    key={exam.id}
                    exam={exam}
                    progress={data.examProgressByExamId[exam.id]}
                  />
                ))}
              </div>
            ) : (
              <div className="flex min-h-36 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] p-6 text-center">
                <span className="grid size-10 place-items-center rounded-full bg-slate-50 dark:bg-slate-800 text-slate-400">
                  <CalendarClock className="size-5" />
                </span>
                <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                  Hiện chưa có đề thi nào đang mở cho các lớp của bạn.
                </p>
              </div>
            )}
          </section>

          {/* Section 2: Lịch sử làm bài (đồng bộ 100% từ getStudentResultsSummary, không bị cắt 8) */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">Hồ sơ thi</p>
                <h2 className="mt-1 text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                  Lịch sử làm bài thi ({data.examResults.length})
                </h2>
                <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                  Đồng bộ thời gian thực với trang Kết quả Học tập & Bảng điểm
                </p>
              </div>
              <Link
                href="/student/results"
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                <span>Xem chi tiết điểm & đáp án</span>
                <ArrowRight className="size-3.5" />
              </Link>
            </div>
            <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D]">
              <CardContent className="p-0">
                {data.examResults.length ? (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Đề thi</TableHead>
                          <TableHead className="hidden sm:table-cell">Thời gian nộp</TableHead>
                          <TableHead>Trạng thái</TableHead>
                          <TableHead className="text-right">Điểm số</TableHead>
                          <TableHead className="text-right">Hành động</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {data.examResults.map((item) => {
                          const status = getResultStatus(item);
                          return (
                            <TableRow key={item.id}>
                              <TableCell className="min-w-56">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-medium text-slate-800 dark:text-slate-200">
                                    {item.examTitle}
                                  </span>
                                  {item.isFinalResult && item.totalScore !== null && (
                                    <Badge className="gap-1 bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35 text-[10px] font-semibold">
                                      <Award className="size-2.5" />
                                      <span>Kết quả cuối cùng</span>
                                    </Badge>
                                  )}
                                </div>
                                <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                                  {item.subjectName} · Lượt #{item.attemptNo} / {item.maxAttempts}
                                </span>
                              </TableCell>
                              <TableCell className="hidden text-slate-500 dark:text-slate-400 sm:table-cell">
                                {formatDate(item.submittedAt || item.startedAt, {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </TableCell>
                              <TableCell>
                                <Badge variant="outline" className={status.className}>
                                  {status.label}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-right font-semibold tabular-nums">
                                {item.totalScore !== null && Number.isFinite(item.totalScore) ? (
                                  <span
                                    className={
                                      item.isPassed
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : 'text-rose-600 dark:text-rose-400'
                                    }
                                  >
                                    {item.totalScore.toLocaleString('vi-VN')} / 10
                                  </span>
                                ) : (
                                  <span className="text-slate-400 dark:text-slate-500">—</span>
                                )}
                              </TableCell>
                              <TableCell className="text-right">
                                <Link
                                  href={`/student/exams/${item.examId}`}
                                  className={buttonVariants({
                                    variant: 'outline',
                                    size: 'sm',
                                    className:
                                      'text-xs dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:hover:bg-slate-700',
                                  })}
                                >
                                  Chi tiết
                                </Link>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                ) : (
                  <div className="p-8 text-center text-sm text-slate-400 dark:text-slate-500">
                    Bạn chưa tham gia lượt thi nào.
                  </div>
                )}
              </CardContent>
            </Card>
          </section>
        </div>
      </div>
    </div>
  );
}
