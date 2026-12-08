import { BrandLogo } from '@/components/ui/brand-logo';
import { Suspense } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarClock,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Eye,
  FileCheck2,
  FileText,
  Lock,
  Sparkles,
  Trophy,
  Video,
} from 'lucide-react';
import { getCurrentProfile } from '@/lib/auth-cache';
import { NotificationBell } from '@/components/layout/notification-bell';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { getStudentDashboardData } from '@/lib/student-dashboard';
import type { ExamResultRecord } from '@/lib/student-results-types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export const metadata = {
  title: 'Tổng quan học tập | Đại học Lạc Hồng',
  description: 'Bảng điều khiển học tập cá nhân của sinh viên',
};

function getRelatedName(value: { name: string } | { name: string }[] | null) {
  if (!value) return null;
  if (Array.isArray(value)) return value[0]?.name ?? null;
  return value.name;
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
        label: 'Đang làm',
        className: 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300',
      };
    case 'pending_grading':
      return {
        label: 'Chờ chấm',
        className: 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300',
      };
    case 'completed':
      return {
        label: 'Đã chấm điểm',
        className: 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300',
      };
    case 'voided':
      return {
        label: 'Đã hủy',
        className: 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300',
      };
    default:
      return {
        label: 'Không rõ',
        className: 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300',
      };
  }
}

function SectionHeading({
  eyebrow,
  title,
  detail,
  action,
}: {
  eyebrow: string;
  title: string;
  detail: string;
  action?: { label: string; href: string };
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">{eyebrow}</p>
        <h2 className="mt-1 text-lg font-bold tracking-tight text-slate-900 dark:text-white">{title}</h2>
        <p className="mt-0.5 text-sm text-slate-500">{detail}</p>
      </div>
      {action && (
        <Link
          href={action.href}
          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 dark:text-emerald-400 transition hover:text-emerald-950 dark:hover:text-emerald-300 hover:underline"
        >
          <span>{action.label}</span>
          <ArrowRight className="size-3.5" />
        </Link>
      )}
    </div>
  );
}

function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  detail: string;
  icon: typeof BookOpen;
  tone: 'green' | 'blue' | 'orange' | 'violet';
}) {
  const styles = {
    green: { icon: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400', value: 'text-emerald-700 dark:text-emerald-400' },
    blue: { icon: 'bg-sky-500/15 text-sky-600 dark:text-sky-400', value: 'text-sky-700 dark:text-sky-400' },
    orange: { icon: 'bg-orange-500/15 text-orange-600 dark:text-orange-400', value: 'text-orange-700 dark:text-orange-400' },
    violet: { icon: 'bg-violet-500/15 text-violet-600 dark:text-violet-400', value: 'text-violet-700 dark:text-violet-400' },
  };

  return (
    <Card className="flex-1 w-full min-w-0 h-full flex flex-col justify-between rounded-2xl transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D]">
      <CardContent className="flex min-h-[132px] h-full w-full flex-col justify-between p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3 w-full">
          <p className="min-w-0 flex-1 text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-200 leading-snug">{label}</p>
          <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${styles[tone].icon}`}>
            <Icon aria-hidden="true" className="size-5" />
          </span>
        </div>
        <div className="mt-auto pt-2 min-w-0">
          <p className={`text-3xl font-bold tabular-nums tracking-tight ${styles[tone].value}`}>
            {value}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300 line-clamp-2">{detail}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function EmptyState({ children }: { children: string }) {
  return (
    <div className="flex min-h-32 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700/80 bg-slate-50 dark:bg-[#111C2D] px-5 py-6 text-center">
      <p className="max-w-md text-sm leading-6 text-slate-600 dark:text-slate-300">{children}</p>
    </div>
  );
}

function StudentDashboardContentSkeleton() {
  return (
    <div className="space-y-7 animate-pulse">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-32 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-44 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-48 rounded-xl" />
      <Skeleton className="h-64 rounded-xl" />
    </div>
  );
}

async function StudentDashboardDataContent() {
  const data = await getStudentDashboardData();
  const activeAssignmentsCount = data.assignments.filter((a) => a.status === 'published').length;

  return (
    <>
      {data.hasDataError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          <ClipboardList aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-semibold">Một số dữ liệu chưa tải được</p>
            <p className="mt-1 text-amber-900/80">
              Kiểm tra kết nối SQL Server 2019 và phiên đăng nhập tài khoản sinh viên rồi tải lại trang.
            </p>
          </div>
        </div>
      )}

      {/* Metric Cards */}
      <section aria-label="Chỉ số học tập" className="grid grid-cols-1 gap-3 sm:gap-4 sm:grid-cols-2 xl:grid-cols-4 items-stretch justify-items-stretch w-full min-w-0">
        <Link href="/student/classes" className="flex h-full w-full min-w-0 text-left transition hover:opacity-95">
          <MetricCard
            label="Lớp đang tham gia"
            value={data.classes.length.toLocaleString('vi-VN')}
            detail="Bấm để xem danh sách lớp"
            icon={BookOpen}
            tone="green"
          />
        </Link>
        <Link href="/student/assignments" className="flex h-full w-full min-w-0 text-left transition hover:opacity-95">
          <MetricCard
            label="Bài tập đang mở"
            value={activeAssignmentsCount.toLocaleString('vi-VN')}
            detail="Cần hoàn thành đúng hạn"
            icon={FileCheck2}
            tone="orange"
          />
        </Link>
        <Link href="/student/exams" className="flex h-full w-full min-w-0 text-left transition hover:opacity-95">
          <MetricCard
            label="Đề thi đang mở"
            value={data.openExams.length.toLocaleString('vi-VN')}
            detail="Bấm để vào phòng thi"
            icon={ClipboardList}
            tone="blue"
          />
        </Link>
        <div className="flex h-full w-full min-w-0">
          <MetricCard
            label="Thông báo mới"
            value={data.notifications.filter((n) => !n.read_at).length.toLocaleString('vi-VN')}
            detail="Chưa đọc từ hệ thống"
            icon={CalendarClock}
            tone="violet"
          />
        </div>
      </section>

      {/* Quick Navigation Cards */}
      <section aria-label="Khu vực học tập" className="space-y-3">
        <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">
          Khu vực học tập
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 items-stretch justify-items-stretch gap-3 sm:gap-4 w-full min-w-0">
          {[
            {
              href: '/student/live-classes',
              title: 'Lớp học trực tuyến',
              description: 'Tham gia lớp học video trực tuyến, theo dõi bài giảng trình chiếu và trao đổi trực tiếp.',
              footer: 'Xem phòng đang mở',
              Icon: Video,
              iconClass:
                'bg-rose-500/15 text-rose-600 dark:text-rose-400 group-hover:bg-rose-600 group-hover:text-white',
              footerClass: 'text-rose-700 dark:text-rose-400',
            },
            {
              href: '/student/classes',
              title: 'Lớp học của tôi',
              description: 'Xem danh sách lớp đang theo học, giảng viên phụ trách và năm học.',
              footer: `${data.classes.length} lớp học`,
              Icon: BookOpen,
              iconClass:
                'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 group-hover:bg-emerald-600 group-hover:text-white',
              footerClass: 'text-emerald-700 dark:text-emerald-400',
            },
            {
              href: '/student/materials',
              title: 'Kho tài liệu học tập',
              description: 'Tải slide bài giảng, giáo trình PDF, file DOCX và học liệu môn học.',
              footer: `${data.materials.length} tài liệu`,
              Icon: FileText,
              iconClass:
                'bg-sky-500/15 text-sky-600 dark:text-sky-400 group-hover:bg-sky-600 group-hover:text-white',
              footerClass: 'text-sky-700 dark:text-sky-400',
            },
            {
              href: '/student/assignments',
              title: 'Bài tập & Đồ án',
              description: 'Nộp bài tập tự luận, báo cáo thực hành và xem điểm chấm từ giảng viên.',
              footer: `${activeAssignmentsCount} bài cần nộp`,
              Icon: FileCheck2,
              iconClass:
                'bg-orange-500/15 text-orange-600 dark:text-orange-400 group-hover:bg-orange-600 group-hover:text-white',
              footerClass: 'text-orange-700 dark:text-orange-400',
            },
            {
              href: '/student/exams',
              title: 'Phòng thi trực tuyến',
              description: 'Làm bài thi trắc nghiệm & tự luận trực tuyến, theo dõi thời gian thi.',
              footer: `${data.openExams.length} đề đang mở`,
              Icon: ClipboardList,
              iconClass:
                'bg-amber-500/15 text-amber-600 dark:text-amber-400 group-hover:bg-amber-600 group-hover:text-white',
              footerClass: 'text-amber-700 dark:text-amber-400',
            },
            {
              href: '/student/results',
              title: 'Kết quả học tập',
              description: 'Xem bảng điểm tổng hợp, lịch sử làm bài thi và điểm trung bình.',
              footer:
                data.resultsStats.gradedExamCount > 0
                  ? `${data.submittedAttemptCount} lượt · TB ${data.resultsStats.averageExamScoreDisplay}`
                  : `${data.submittedAttemptCount} bài đã nộp`,
              Icon: Trophy,
              iconClass:
                'bg-purple-500/15 text-purple-600 dark:text-purple-400 group-hover:bg-purple-600 group-hover:text-white',
              footerClass: 'text-purple-700 dark:text-purple-400',
            },
          ].map((area) => (
            <Link key={area.href} href={area.href} className="flex h-full w-full min-w-0">
              <div className="group flex-1 h-full w-full min-w-0 flex flex-col justify-between rounded-2xl border border-slate-200/90 dark:border-slate-800/80 bg-white dark:bg-[#111C2D] p-4 xl:p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md">
                <div className="min-w-0">
                  <span
                    className={`grid size-10 mb-3.5 shrink-0 place-items-center rounded-xl transition-colors ${area.iconClass}`}
                  >
                    <area.Icon className="size-5" />
                  </span>
                  <h3 className="text-[15px] font-bold leading-snug text-slate-900 dark:text-white group-hover:text-primary dark:group-hover:text-[#60A5FA] min-h-[2.75rem]">
                    {area.title}
                  </h3>
                  <p className="mt-1.5 mb-4 text-xs sm:text-[13px] leading-relaxed text-slate-600 dark:text-slate-400 break-words">
                    {area.description}
                  </p>
                </div>
                <div
                  className={`mt-auto pt-3 border-t border-slate-100 dark:border-slate-800/70 flex items-center justify-between gap-2 text-xs font-medium ${area.footerClass}`}
                >
                  <span className="truncate">{area.footer}</span>
                  <ArrowRight className="size-3.5 shrink-0 transition-transform group-hover:translate-x-1" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Active Exams Preview */}
      {data.openExams.length > 0 && (
        <section className="space-y-3">
          <SectionHeading
            eyebrow="Cần làm ngay"
            title="Đề thi đang trong khung giờ mở"
            detail="Hãy hoàn thành trước thời hạn đóng bài"
            action={{ label: 'Vào trang đề thi', href: '/student/exams' }}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 items-stretch justify-items-stretch w-full min-w-0">
            {data.openExams.slice(0, 3).map((exam) => {
              const progress = data.examProgressByExamId[exam.id];
              const isCompletedAll = Boolean(progress?.isCompletedAllAttempts);
              const hasActive = Boolean(progress?.hasActiveAttempt);
              const usedAttempts = progress?.usedAttempts ?? 0;
              const maxAttempts = progress?.maxAttempts ?? exam.max_attempts;

              return (
                <Card key={exam.id} className="h-full flex flex-col justify-between rounded-2xl border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/20 dark:bg-emerald-950/20">
                  <CardHeader className="p-4 pb-2 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isCompletedAll ? (
                          <Badge className="border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 text-[10px] font-semibold">
                            Đã hoàn thành ({usedAttempts}/{maxAttempts})
                          </Badge>
                        ) : hasActive ? (
                          <Badge className="border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                            Đang làm dở
                          </Badge>
                        ) : (
                          <Badge className="border-primary/20 bg-primary/10 text-primary text-[10px]">
                            Đang mở
                          </Badge>
                        )}
                        {!isCompletedAll && usedAttempts > 0 && (
                          <Badge variant="outline" className="border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-[9px] px-1.5 py-0.5">
                            Đã làm {usedAttempts}/{maxAttempts}
                          </Badge>
                        )}
                        {exam.require_camera ? (
                          <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30 text-[9px] font-semibold gap-1 px-1.5 py-0.5">
                            <Camera className="size-2.5" />
                            <span>Camera</span>
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 text-[9px] px-1.5 py-0.5">
                            Không Camera
                          </Badge>
                        )}
                        {exam.show_answers_after_submit !== false ? (
                          <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[9px] font-semibold gap-1 px-1.5 py-0.5">
                            <Eye className="size-2.5" />
                            <span>Xem đáp án</span>
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 text-[9px] px-1.5 py-0.5">
                            <Lock className="size-2.5 text-slate-400" />
                            <span>Ẩn đáp án</span>
                          </Badge>
                        )}
                      </div>
                      {exam.available_until && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                          <Clock3 className="size-3" />
                          Đóng {formatDate(exam.available_until, { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      )}
                    </div>
                    <div className="mt-2 min-h-[2.5rem]">
                      <CardTitle className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2">
                        {exam.title}
                      </CardTitle>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {getRelatedName(exam.subject) || 'Môn học'} · {exam.duration_minutes} phút
                      {progress?.finalScore !== null && progress?.finalScore !== undefined
                        ? ` · Điểm: ${progress.finalScore.toLocaleString('vi-VN')}/10`
                        : ''}
                    </p>
                  </CardHeader>
                  <CardContent className="p-4 pt-2 mt-auto">
                    <Link
                      href={`/student/exams/${exam.id}`}
                      className={buttonVariants({
                        size: 'sm',
                        className: isCompletedAll
                          ? 'w-full gap-1.5 bg-slate-700 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs h-8 shadow-xs'
                          : 'w-full gap-1.5 bg-[#154C99] hover:bg-[#0F3D8A] text-white text-xs h-8 shadow-xs',
                      })}
                    >
                      <span>
                        {isCompletedAll
                          ? 'Xem kết quả'
                          : hasActive
                            ? 'Tiếp tục làm bài'
                            : 'Bắt đầu làm bài'}
                      </span>
                      <ArrowRight className="size-3" />
                    </Link>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {/* Recent Exam History — đồng bộ 100% từ getStudentResultsSummary */}
      <section className="space-y-3">
        <SectionHeading
          eyebrow="Kết quả"
          title="Lượt thi gần nhất"
          detail="Đồng bộ trực tiếp với Bảng điểm & Kết quả học tập"
          action={{ label: 'Xem toàn bộ kết quả', href: '/student/results' }}
        />
        <Card className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D]">
          <CardContent className="p-0">
            {data.examResults.length ? (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Đề thi</TableHead>
                      <TableHead className="hidden sm:table-cell">Ngày nộp</TableHead>
                      <TableHead>Trạng thái</TableHead>
                      <TableHead className="text-right">Điểm</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.examResults.slice(0, 5).map((item) => {
                      const status = getResultStatus(item);
                      return (
                        <TableRow key={item.id}>
                          <TableCell className="min-w-48">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Link
                                href={`/student/exams/${item.examId}`}
                                className="font-medium text-slate-800 dark:text-slate-200 transition hover:text-[#154C99] dark:hover:text-[#60A5FA] hover:underline"
                              >
                                {item.examTitle}
                              </Link>
                              {item.isFinalResult && item.totalScore !== null && (
                                <Badge className="gap-1 bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35 text-[10px] font-semibold">
                                  <Award className="size-2.5" />
                                  <span>Chính thức</span>
                                </Badge>
                              )}
                            </div>
                            <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                              {item.subjectName} · Lượt #{item.attemptNo} / {item.maxAttempts}
                            </span>
                          </TableCell>
                          <TableCell className="hidden text-slate-500 dark:text-slate-400 sm:table-cell">
                            {formatDate(item.submittedAt || item.startedAt)}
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
                              '—'
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div className="p-5">
                <EmptyState>Bài thi bạn đã nộp sẽ xuất hiện tại đây.</EmptyState>
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      {/* AI Tutor Promotion Banner */}
      <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-[#17372e] via-[#20493e] to-[#286353] p-6 text-white sm:p-8">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-[#d7f5b2]">
              <Sparkles aria-hidden="true" className="size-3.5" />
              Trợ lý học tập AI
            </span>
            <h2 className="mt-4 text-xl font-bold tracking-tight sm:text-2xl">
              Cần ôn lại một kiến thức?
            </h2>
            <p className="mt-2 text-sm leading-6 text-white/70">
              Hỏi gia sư AI để được giải thích từng bước và luyện tập theo tốc độ của bạn.
            </p>
          </div>
          <Link
            href="/student/ai-tutor"
            className={buttonVariants({
              variant: 'secondary',
              className: 'shrink-0 gap-2 bg-[#c9ed99] text-[#17372e] hover:bg-[#d7f5b2]',
            })}
          >
            Bắt đầu ôn tập <ArrowRight data-icon="inline-end" />
          </Link>
        </div>
      </section>
    </>
  );
}

export default async function StudentDashboardPage() {
  const { user, fullName, studentCode } = await getCurrentProfile();
  const shortName = (fullName || 'Sinh viên').split(/\s+/).at(-1) ?? 'Sinh viên';
  const initials = (fullName || 'SV')
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part: string) => part[0]?.toLocaleUpperCase())
    .join('');

  const today = new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());

  return (
    <div className="min-w-0">

      <div className="min-w-0">
        {/* Topbar: Static Shell 0ms */}
        <header className="hidden lg:block sticky top-0 z-20 border-b border-border bg-card/90 dark:bg-[#0B1628]/95 px-5 py-3 backdrop-blur sm:px-8 lg:px-10">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4">
            <p className="hidden text-xs font-medium capitalize text-slate-500 sm:block">{today}</p>
            <div className="ml-auto flex items-center gap-3">
              <NotificationBell userId={user.id} />
              <Badge
                variant="outline"
                className="hidden gap-1.5 border-primary/20 bg-primary/10 text-primary sm:inline-flex"
              >
                <CheckCircle2 data-icon="inline-start" /> Sinh viên
              </Badge>
              <Link
                href="/student/profile"
                title="Hồ sơ & Đổi mật khẩu"
                className="grid size-9 place-items-center rounded-full bg-primary/15 text-xs font-bold text-primary ring-1 ring-primary/30 transition hover:bg-primary hover:text-white"
                aria-label={`Hồ sơ tài khoản ${fullName}`}
              >
                {initials || 'SV'}
              </Link>
            </div>
          </div>
        </header>

        <div className="w-full max-w-[1440px] min-w-0 mx-auto space-y-6 px-3.5 sm:px-6 lg:px-8 py-5 sm:py-7">
          {/* Greeting: Static Shell 0ms */}
          <section className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">
                Không gian học tập
              </p>
              <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-[28px]">
                Chào {shortName}! 👋
              </h1>
              <p className="mt-1.5 text-sm text-slate-500">
                Theo dõi lớp học, đề thi và tiến độ học tập của bạn tại một nơi.
              </p>
              {studentCode && (
                <p className="mt-1 text-xs text-slate-400">
                  Mã sinh viên: <span className="font-mono">{studentCode}</span>
                </p>
              )}
            </div>
            <Link
              href="/student/ai-tutor"
              className={buttonVariants({
                className: 'gap-2 bg-[#17372e] text-white shadow-xs hover:bg-[#20493e]',
              })}
            >
              <Sparkles data-icon="inline-start" /> Ôn tập cùng gia sư AI
              <ArrowRight data-icon="inline-end" />
            </Link>
          </section>

          {/* Granular Suspense Streaming */}
          <Suspense fallback={<StudentDashboardContentSkeleton />}>
            <StudentDashboardDataContent />
          </Suspense>

          <Separator />
          <footer className="pb-2 text-center text-xs text-slate-400">
            E-Learning · Đại học Lạc Hồng (LHU) · Cùng bạn học tốt hơn mỗi ngày
          </footer>
        </div>
      </div>
    </div>
  );
}
