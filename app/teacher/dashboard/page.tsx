import { BrandLogo } from '@/components/ui/brand-logo';
import { Suspense } from 'react';
import Link from 'next/link';
import { getCurrentProfile } from '@/lib/auth-cache';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Bot,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  FileCheck,
  FileText,
  GraduationCap,
  HelpCircle,
  LibraryBig,
  PenTool,
  Plus,
  Sparkles,
  Upload,
  Users,
  Video,
  Zap,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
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
import dynamic from 'next/dynamic';
import { Skeleton } from '@/components/ui/skeleton';
import { getTeacherDashboardData, type TeacherExam } from '@/lib/teacher-dashboard';
import { NotificationBell } from '@/components/layout/notification-bell';
import { ClassForm } from './class-form';

// Tối ưu UX & Bundle size: Trì hoãn tải thư viện nặng Recharts (~200KB) khỏi luồng chính
const SubmissionChart = dynamic(
  () => import('@/components/teacher/submission-chart').then((mod) => mod.SubmissionChart),
  {
    loading: () => (
      <div className="flex h-[250px] w-full items-center justify-center rounded-xl bg-slate-50/60 dark:bg-slate-800/40 p-4">
        <Skeleton className="h-[210px] w-full rounded-xl" />
      </div>
    ),
  }
);

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getExamStatus(status: TeacherExam['status']) {
  switch (status) {
    case 'published':
      return { label: 'Đã phát hành', className: 'border-primary/20 bg-primary/10 text-primary' };
    case 'closed':
      return { label: 'Đã đóng', className: 'border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200' };
    case 'archived':
      return { label: 'Lưu trữ', className: 'border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300' };
    default:
      return { label: 'Bản nháp', className: 'border-orange-200 dark:border-orange-800/60 bg-orange-50 dark:bg-orange-950/40 text-orange-800 dark:text-orange-300' };
  }
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(value));
}

function getSubjectName(subject: { name: string } | { name: string }[] | null) {
  return Array.isArray(subject) ? subject[0]?.name : subject?.name;
}

// ─── Sub-components ──────────────────────────────────────────────────────────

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
  icon: typeof Users;
  tone: 'green' | 'orange' | 'blue' | 'yellow';
}) {
  const toneClasses = {
    green: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
    orange: 'bg-orange-500/15 text-orange-600 dark:text-orange-400',
    blue: 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
    yellow: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
  };
  const valueTone = {
    green: 'text-emerald-700 dark:text-emerald-400',
    orange: 'text-orange-700 dark:text-orange-400',
    blue: 'text-sky-700 dark:text-sky-400',
    yellow: 'text-amber-700 dark:text-amber-400',
  };

  return (
    <Card className="group flex-1 w-full min-w-0 h-full flex flex-col justify-between rounded-2xl border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <CardContent className="flex min-h-[132px] h-full w-full flex-col justify-between p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3 w-full">
          <p className="min-w-0 flex-1 text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-200 leading-snug">
            {label}
          </p>
          <span
            className={`grid size-10 shrink-0 place-items-center rounded-xl ${toneClasses[tone]}`}
          >
            <Icon aria-hidden="true" className="size-5" />
          </span>
        </div>
        <div className="mt-auto pt-2 min-w-0">
          <p className={`text-3xl font-bold tabular-nums tracking-tight ${valueTone[tone]}`}>
            {value}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300 line-clamp-2">
            {detail}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

function EmptyPanel({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex min-h-44 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 px-6 py-8 text-center">
      <span className="grid size-10 place-items-center rounded-full bg-white dark:bg-slate-800 text-slate-400 dark:text-slate-300 ring-1 ring-slate-200 dark:ring-slate-700">
        <BookOpen aria-hidden="true" className="size-5" />
      </span>
      <h3 className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-100">{title}</h3>
      <p className="mt-1 max-w-sm text-sm leading-6 text-slate-500 dark:text-slate-400">{description}</p>
      <Link
        href="/teacher/subjects"
        className={buttonVariants({ variant: 'outline', size: 'sm', className: 'mt-4' })}
      >
        Mở danh sách môn học <ArrowRight data-icon="inline-end" />
      </Link>
    </div>
  );
}

// ─── Quick Action data ────────────────────────────────────────────────────────

const QUICK_ACTIONS = [
  {
    icon: PenTool,
    label: 'Chấm bài thi',
    desc: 'Chấm tự luận',
    href: '/teacher/grading',
    color: 'bg-white dark:bg-[#111C2D] border border-slate-200 dark:border-slate-700/80 hover:border-blue-500 dark:hover:border-blue-400 hover:bg-blue-50/40 dark:hover:bg-[#16263D] transition-all shadow-sm text-slate-900 dark:text-white',
    iconBg: 'bg-amber-600 text-white',
  },
  {
    icon: Sparkles,
    label: 'Sinh câu hỏi AI',
    desc: 'Dùng Groq AI',
    href: '/teacher/ai-generator',
    color: 'bg-white dark:bg-[#111C2D] border border-slate-200 dark:border-slate-700/80 hover:border-blue-500 dark:hover:border-blue-400 hover:bg-blue-50/40 dark:hover:bg-[#16263D] transition-all shadow-sm text-slate-900 dark:text-white',
    iconBg: 'bg-emerald-600 text-white',
  },
  {
    icon: FileText,
    label: 'Tài liệu giảng dạy',
    desc: 'Slide / PDF / Video',
    href: '/teacher/materials',
    color: 'bg-white dark:bg-[#111C2D] border border-slate-200 dark:border-slate-700/80 hover:border-blue-500 dark:hover:border-blue-400 hover:bg-blue-50/40 dark:hover:bg-[#16263D] transition-all shadow-sm text-slate-900 dark:text-white',
    iconBg: 'bg-teal-600 text-white',
  },
  {
    icon: ClipboardList,
    label: 'Bài tập về nhà',
    desc: 'Giao & chấm bài',
    href: '/teacher/assignments',
    color: 'bg-white dark:bg-[#111C2D] border border-slate-200 dark:border-slate-700/80 hover:border-blue-500 dark:hover:border-blue-400 hover:bg-blue-50/40 dark:hover:bg-[#16263D] transition-all shadow-sm text-slate-900 dark:text-white',
    iconBg: 'bg-[#154C99] text-white',
  },
  {
    icon: Plus,
    label: 'Tạo lớp học',
    desc: 'Lớp học mới',
    href: '/teacher/classes',
    color: 'bg-white dark:bg-[#111C2D] border border-slate-200 dark:border-slate-700/80 hover:border-blue-500 dark:hover:border-blue-400 hover:bg-blue-50/40 dark:hover:bg-[#16263D] transition-all shadow-sm text-slate-900 dark:text-white',
    iconBg: 'bg-sky-600 text-white',
  },
  {
    icon: LibraryBig,
    label: 'Ngân hàng câu hỏi',
    desc: 'Xem & quản lý',
    href: '/teacher/questions',
    color: 'bg-white dark:bg-[#111C2D] border border-slate-200 dark:border-slate-700/80 hover:border-blue-500 dark:hover:border-blue-400 hover:bg-blue-50/40 dark:hover:bg-[#16263D] transition-all shadow-sm text-slate-900 dark:text-white',
    iconBg: 'bg-violet-600 text-white',
  },
  {
    icon: Bot,
    label: 'Gia sư AI',
    desc: 'Hỏi bất cứ điều gì',
    href: '/teacher/ai-tutor',
    color: 'bg-white dark:bg-[#111C2D] border border-slate-200 dark:border-slate-700/80 hover:border-blue-500 dark:hover:border-blue-400 hover:bg-blue-50/40 dark:hover:bg-[#16263D] transition-all shadow-sm text-slate-900 dark:text-white',
    iconBg: 'bg-orange-500 text-white',
  },
  {
    icon: FileText,
    label: 'Tạo đề thi',
    desc: 'Từ ngân hàng câu hỏi',
    href: '/teacher/exams/create',
    color: 'bg-white dark:bg-[#111C2D] border border-slate-200 dark:border-slate-700/80 hover:border-blue-500 dark:hover:border-blue-400 hover:bg-blue-50/40 dark:hover:bg-[#16263D] transition-all shadow-sm text-slate-900 dark:text-white',
    iconBg: 'bg-rose-600 text-white',
  },
];

// ─── Page ─────────────────────────────────────────────────────────────────────


function TeacherDashboardContentSkeleton() {
  return (
    <div className="space-y-7 animate-pulse">
      {/* ── Metric cards Skeleton ── */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-32 rounded-2xl" />
        ))}
      </div>

      {/* ── Class form Skeleton ── */}
      <Skeleton className="h-44 rounded-2xl" />

      {/* ── 2-Col Bento Skeleton ── */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.85fr)]">
        <Skeleton className="h-[360px] rounded-2xl" />
        <Skeleton className="h-[360px] rounded-2xl" />
      </div>

      {/* ── Exams Table Skeleton ── */}
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  );
}

async function TeacherDashboardDataContent() {
  const data = await getTeacherDashboardData();

  return (
    <>
      {/* ── Error alert ── */}
      {data.errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          <ClipboardList aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-semibold">Một số dữ liệu chưa tải được</p>
            <p className="mt-1 text-amber-900/80">
              {data.errorMessage} Kiểm tra kết nối SQL Server rồi tải lại trang.
            </p>
          </div>
        </div>
      )}

      {/* ── Metric cards (Bento Grid) ── */}
      <section aria-label="Chỉ số giảng dạy" className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 items-stretch justify-items-stretch w-full min-w-0">
        <Link href="/teacher/classes" className="flex h-full w-full min-w-0 text-left transition hover:opacity-95">
          <MetricCard
            label="Lớp đang phụ trách"
            value={data.classCount.toLocaleString('vi-VN')}
            detail="Bấm để xem danh sách lớp"
            icon={BookOpen}
            tone="green"
          />
        </Link>
        <div className="flex h-full w-full min-w-0">
          <MetricCard
            label="Lượt ghi danh"
            value={data.enrollmentCount.toLocaleString('vi-VN')}
            detail="Trên các lớp của bạn"
            icon={Users}
            tone="orange"
          />
        </div>
        <Link href="/teacher/questions" className="flex h-full w-full min-w-0 text-left transition hover:opacity-95">
          <MetricCard
            label="Câu hỏi trong kho"
            value={data.questionCount.toLocaleString('vi-VN')}
            detail="Bấm để xem và quản lý kho"
            icon={LibraryBig}
            tone="blue"
          />
        </Link>
        <Link href="/teacher/exams" className="flex h-full w-full min-w-0 text-left transition hover:opacity-95">
          <MetricCard
            label="Đề đã phát hành"
            value={data.publishedExamCount.toLocaleString('vi-VN')}
            detail="Bấm để quản lý đề thi"
            icon={ClipboardList}
            tone="yellow"
          />
        </Link>
        <Link href="/teacher/grading" className="flex h-full w-full min-w-0 text-left transition hover:opacity-95">
          <MetricCard
            label="Bài chờ chấm"
            value={data.pendingGradingCount.toLocaleString('vi-VN')}
            detail={data.pendingGradingCount > 0 ? 'Bấm để chấm tự luận ngay' : 'Đã chấm xong tất cả'}
            icon={PenTool}
            tone={data.pendingGradingCount > 0 ? 'orange' : 'green'}
          />
        </Link>
      </section>

      {/* ── Pending Essay Grading Queue on Dashboard (nếu có bài chờ chấm) ── */}
      {data.pendingAttempts && data.pendingAttempts.length > 0 && (
        <Card id="grading" className="scroll-mt-20 overflow-hidden rounded-2xl border-amber-200 dark:border-amber-900/60 bg-amber-50/20 dark:bg-amber-950/20 shadow-sm">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-amber-100 dark:border-amber-900/60 bg-white/90 dark:bg-[#111C2D] px-6 py-4">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-amber-500 text-white shadow-xs">
                <PenTool className="size-5" />
              </span>
              <div>
                <CardTitle className="text-base font-semibold text-slate-900 dark:text-white">
                  Bài thi chờ chấm tự luận ({data.pendingGradingCount})
                </CardTitle>
                <CardDescription className="text-xs text-slate-500 dark:text-slate-400">
                  Các bài thi sinh viên đã nộp cần giáo viên chấm điểm tự luận và nhận xét.
                </CardDescription>
              </div>
            </div>
            <Link
              href="/teacher/grading"
              className={buttonVariants({
                variant: 'outline',
                size: 'sm',
                className: 'gap-1.5 border-amber-300 dark:border-amber-700/70 bg-white dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-amber-900/40',
              })}
            >
              <span>Xem toàn bộ danh sách</span>
              <ArrowRight className="size-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50/70 dark:bg-slate-800/80">
                  <TableRow>
                    <TableHead className="pl-6">Thí sinh</TableHead>
                    <TableHead>Đề thi & Môn học</TableHead>
                    <TableHead>Thời gian nộp</TableHead>
                    <TableHead className="pr-6 text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.pendingAttempts.map((attempt) => (
                    <TableRow key={attempt.id} className="hover:bg-amber-50/30 dark:hover:bg-slate-800/50 transition">
                      <TableCell className="pl-6">
                        <p className="font-semibold text-slate-900 dark:text-white">{attempt.studentName}</p>
                        {attempt.studentCode ? (
                          <p className="font-mono text-xs text-slate-500">MSSV: {attempt.studentCode}</p>
                        ) : (
                          <p className="text-xs text-slate-400 italic">Chưa có MSSV</p>
                        )}
                      </TableCell>
                      <TableCell>
                        <p className="font-medium text-slate-800 dark:text-slate-200">{attempt.examTitle}</p>
                        <p className="text-xs text-slate-400">{attempt.subjectName} · Lần {attempt.attemptNo}</p>
                      </TableCell>
                      <TableCell className="text-xs text-slate-500">
                        {attempt.submittedAt ? formatDate(attempt.submittedAt) : '—'}
                      </TableCell>
                      <TableCell className="pr-6 text-right">
                        <Link
                          href={`/teacher/grading/${attempt.id}`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#17372e] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#20493e]"
                        >
                          <PenTool className="size-3" />
                          <span>Chấm ngay</span>
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── Onboarding nudge (khi chưa có lớp) ── */}
      {data.classCount === 0 && (
        <div className="flex flex-col items-start sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-emerald-100 dark:border-emerald-900/60 bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/40 dark:to-teal-950/30 p-4 sm:p-5">
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-600 text-white">
              <Zap className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="font-semibold text-slate-800 dark:text-slate-100">Bắt đầu với lớp học đầu tiên</p>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-300">
                Chọn môn đã được quản trị viên phân công để tạo lớp.
              </p>
            </div>
          </div>
          <Link
            href="/teacher/subjects"
            className={buttonVariants({
              variant: 'outline',
              className: 'w-full sm:w-auto shrink-0 gap-2 border-emerald-200 dark:border-emerald-700/70 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-emerald-50 dark:hover:bg-slate-800',
            })}
          >
            Đi tới môn học <ArrowRight data-icon="inline-end" />
          </Link>
        </div>
      )}

      {/* ── Create class form ── */}
      <Card id="create-class" className="scroll-mt-20 rounded-2xl shadow-sm">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Tạo lớp học mới</CardTitle>
          <CardDescription>
            Lớp mới sẽ thuộc môn được phân công và do bạn phụ trách.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ClassForm subjects={data.assignedSubjects} />
        </CardContent>
      </Card>

      {/* ── Charts + Recent classes (2-col bento) ── */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.85fr)] w-full min-w-0">
        {/* Submission chart */}
        <Card className="min-w-0 rounded-2xl shadow-sm">
          <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
            <div>
              <CardTitle className="text-base font-semibold">Hoạt động nộp bài</CardTitle>
              <CardDescription className="mt-1">
                Bài thi đã nộp trong 7 ngày gần nhất
              </CardDescription>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              {data.submissionCount.toLocaleString('vi-VN')} tổng bài
            </span>
          </CardHeader>
          <CardContent>
            {data.submissionCount === 0 ? (
              <div className="flex h-[250px] flex-col items-center justify-center text-center">
                <span className="grid size-11 place-items-center rounded-full bg-slate-100 text-slate-400">
                  <CalendarDays aria-hidden="true" className="size-5" />
                </span>
                <p className="mt-3 text-sm font-medium text-slate-600">Chưa có bài nộp</p>
                <p className="mt-1 text-sm text-slate-400">
                  Biểu đồ sẽ cập nhật khi sinh viên hoàn thành bài thi.
                </p>
              </div>
            ) : (
              <SubmissionChart data={data.submissionsByDay} />
            )}
          </CardContent>
        </Card>

        {/* Recent classes */}
        <Card className="min-w-0 rounded-2xl shadow-sm">
          <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
            <div>
              <CardTitle className="text-base font-semibold">Lớp học gần đây</CardTitle>
              <CardDescription className="mt-1">Các lớp bạn đang phụ trách</CardDescription>
            </div>
            <Badge variant="secondary">{data.classes.length} lớp</Badge>
          </CardHeader>
          <CardContent>
            {data.classes.length === 0 ? (
              <EmptyPanel
                title="Chưa có lớp do bạn phụ trách"
                description="Tạo lớp từ một môn được quản trị viên phân công để bắt đầu quản lý học tập."
              />
            ) : (
              <div className="space-y-1">
                {data.classes.slice(0, 4).map((classItem) => (
                  <Link
                    href={`/teacher/classes/${classItem.id}`}
                    key={classItem.id}
                    className="group flex items-center gap-3 rounded-xl px-2 py-3 transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 transition group-hover:bg-emerald-100 dark:group-hover:bg-emerald-900/60">
                      <BookOpen aria-hidden="true" className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                        {classItem.name}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-slate-400 dark:text-slate-400">
                        {getSubjectName(classItem.subject) ?? 'Môn học'} ·{' '}
                        {classItem.academic_year}
                      </span>
                    </span>
                    <ArrowUpRight
                      aria-hidden="true"
                      className="size-4 shrink-0 text-slate-300 dark:text-slate-600 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-slate-600 dark:group-hover:text-slate-300"
                    />
                  </Link>
                ))}
                <Separator className="my-2" />
                <Link
                  href="/teacher/subjects"
                  className="inline-flex items-center gap-1 px-2 py-2 text-sm font-medium text-emerald-700 hover:underline"
                >
                  Xem môn học <ArrowRight aria-hidden="true" className="size-4" />
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      {/* ── Recent exams table ── */}
      <Card className="overflow-hidden rounded-2xl shadow-sm">
        <CardHeader className="flex flex-row flex-wrap items-end justify-between gap-3">
          <div>
            <CardTitle className="text-base font-semibold">Đề thi gần đây</CardTitle>
            <CardDescription className="mt-1">
              Các đề bạn tạo, sắp xếp theo thời gian gần nhất
            </CardDescription>
          </div>
          <Link href="/teacher/grading">
            <Badge variant="outline" className="gap-1.5 cursor-pointer hover:bg-amber-50 border-amber-300 text-amber-800">
              <ArrowDownRight aria-hidden="true" className="size-3.5" />
              {data.pendingGradingCount.toLocaleString('vi-VN')} chờ chấm
            </Badge>
          </Link>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {data.exams.length === 0 ? (
            <div className="px-5 pb-5">
              <EmptyPanel
                title="Chưa có đề thi"
                description="Đề thi sẽ xuất hiện sau khi bạn tạo và lưu bản nháp đầu tiên."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800">
                    <TableHead className="min-w-[220px] pl-5">Tên đề</TableHead>
                    <TableHead>Môn học</TableHead>
                    <TableHead className="text-center">Câu hỏi</TableHead>
                    <TableHead className="text-center">Lớp</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead>Ngày tạo</TableHead>
                    <TableHead className="pr-5 text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.exams.map((exam) => {
                    const status = getExamStatus(exam.status);
                    return (
                      <TableRow key={exam.id} className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/50 border-b border-slate-100 dark:border-slate-800">
                        <TableCell className="max-w-[300px] pl-5">
                          <Link
                            href={`/teacher/exams/${exam.id}`}
                            className="block truncate font-semibold text-slate-900 dark:text-white hover:text-emerald-800 dark:hover:text-emerald-400 hover:underline"
                          >
                            {exam.title}
                          </Link>
                          <span className="mt-0.5 block text-xs text-slate-400">
                            {exam.duration_minutes} phút
                          </span>
                        </TableCell>
                        <TableCell className="text-slate-600 dark:text-slate-300">
                          {getSubjectName(exam.subject) ?? '—'}
                        </TableCell>
                        <TableCell className="text-center tabular-nums">
                          {exam.exam_questions?.length ?? 0}
                        </TableCell>
                        <TableCell className="text-center tabular-nums">
                          {exam.exam_classes?.length ?? 0}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={status.className}>
                            {status.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-slate-400">
                          {formatDate(exam.created_at)}
                        </TableCell>
                        <TableCell className="pr-5 text-right">
                          <Link
                            href={`/teacher/exams/${exam.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition shadow-2xs"
                          >
                            <span>Thống kê</span>
                          </Link>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}

export default async function TeacherDashboardPage() {
  const { user, fullName } = await getCurrentProfile();

  const initials = fullName
    .split(/[s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part: string) => part[0]?.toLocaleUpperCase())
    .join('');

  const today = new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());

  const shortName = fullName.split(/\s+/).at(-1) ?? fullName;

  return (
    <div className="min-w-0">

      <div className="min-w-0">
        {/* ── Topbar (Static Shell 0ms) ── */}
        <header className="hidden lg:block sticky top-0 z-20 border-b border-border bg-card/90 dark:bg-[#0B1628]/95 px-5 py-3 backdrop-blur sm:px-8 lg:px-10">
          <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4">

            <p className="hidden text-xs font-medium capitalize text-slate-500 sm:block">
              {today}
            </p>

            <nav aria-label="Điều hướng nhanh" className="flex items-center gap-1 lg:hidden">
              <Link
                href="/teacher/grading"
                className={buttonVariants({ variant: 'ghost', size: 'sm' })}
              >
                <PenTool className="size-3.5" />
                <span className="hidden sm:inline">Chấm thi</span>
              </Link>
              <Link
                href="/teacher/questions"
                className={buttonVariants({ variant: 'ghost', size: 'sm' })}
              >
                <HelpCircle className="size-3.5" />
                <span className="hidden sm:inline">Câu hỏi</span>
              </Link>
              <Link
                href="/teacher/subjects"
                className={buttonVariants({ variant: 'ghost', size: 'sm' })}
              >
                <BookOpen className="size-3.5" />
                <span className="hidden sm:inline">Môn học</span>
              </Link>
              <Link
                href="/teacher/ai-tutor"
                className={buttonVariants({ variant: 'ghost', size: 'sm' })}
              >
                <Sparkles className="size-3.5" />
                <span className="hidden sm:inline">AI</span>
              </Link>
            </nav>

            <div className="ml-auto flex items-center gap-3">
              <NotificationBell userId={user.id} />
              <Badge
                variant="outline"
                className="hidden gap-1.5 border-primary/20 bg-primary/10 text-primary sm:inline-flex"
              >
                <CheckCircle2 data-icon="inline-start" /> Giảng viên
              </Badge>
              <Link
                href="/teacher/profile"
                title="Hồ sơ & Đổi mật khẩu"
                className="grid size-9 place-items-center rounded-full bg-primary/15 text-xs font-bold text-primary ring-1 ring-primary/30 transition hover:bg-primary hover:text-white"
                aria-label={`Hồ sơ tài khoản ${fullName}`}
              >
                {initials || 'GV'}
              </Link>
            </div>
          </div>
        </header>

        {/* ── Main content ── */}
        <div className="w-full max-w-[1440px] min-w-0 mx-auto space-y-6 px-3.5 sm:px-6 lg:px-8 py-5 sm:py-7">

          {/* ── Greeting (Static Shell 0ms) ── */}
          <section className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-700 dark:text-amber-400">
                Không gian giảng dạy
              </p>
              <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-[28px]">
                Chào {shortName}! 👋
              </h1>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                Theo dõi lớp học, đề thi và hoạt động chấm bài tự luận tại một nơi.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/teacher/live-classes"
                className={buttonVariants({
                  className: 'gap-2 shadow-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold',
                })}
              >
                <Video className="size-4" />
                <span>Lớp học trực tuyến</span>
              </Link>
              <Link
                href="/teacher/grading"
                className={buttonVariants({
                  variant: 'outline',
                  className: 'gap-2 shadow-xs border border-amber-500/40 bg-amber-500/15 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 font-semibold hover:bg-amber-500/30',
                })}
              >
                <PenTool className="size-4 text-amber-700" />
                <span>Chấm bài thi</span>
              </Link>
              <Link
                href="/teacher/questions"
                className={buttonVariants({ variant: 'outline', className: 'gap-2 shadow-xs' })}
              >
                <LibraryBig data-icon="inline-start" /> Ngân hàng câu hỏi
              </Link>
              <Link
                href="/teacher/subjects"
                className={buttonVariants({ className: 'gap-2 shadow-xs bg-[#17372e] hover:bg-[#20493e] text-white' })}
              >
                <BookOpen data-icon="inline-start" /> Môn học
                <ArrowUpRight data-icon="inline-end" />
              </Link>
            </div>
          </section>

          {/* ── Quick Actions (Bento strip - Static Shell 0ms) ── */}
          <section aria-label="Thao tác nhanh">
            <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-slate-400">
              Thao tác nhanh
            </p>
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-8 items-stretch w-full min-w-0">
              {QUICK_ACTIONS.map((action) => {
                const Icon = action.icon;
                return (
                  <Link
                    key={action.label}
                    href={action.href}
                    className={`group flex flex-col items-center justify-between h-full min-h-[104px] rounded-2xl border p-4 text-center transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm ${action.color}`}
                  >
                    <span
                      className={`grid size-9 place-items-center rounded-xl shadow-sm transition-transform group-hover:scale-105 ${action.iconBg}`}
                    >
                      <Icon className="size-4" />
                    </span>
                    <span className="flex-1 flex flex-col justify-center">
                      <span className="block text-sm font-bold text-slate-900 dark:text-white line-clamp-1">{action.label}</span>
                      <span className="mt-0.5 block text-xs font-medium text-slate-600 dark:text-slate-300 line-clamp-1">{action.desc}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>

          {/* ── Granular Suspense Streaming: Dynamic Database Content ── */}
          <Suspense fallback={<TeacherDashboardContentSkeleton />}>
            <TeacherDashboardDataContent />
          </Suspense>

          {/* ── Footer ── */}
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 py-4 text-xs text-slate-400">
            <span>Đại học Lạc Hồng · Hệ thống quản lý đào tạo</span>
            <Link href="/teacher/ai-tutor" className="inline-flex items-center gap-1.5 transition hover:text-slate-700 dark:hover:text-slate-200">
              <Sparkles aria-hidden="true" className="size-3.5" /> Mở gia sư AI
            </Link>
          </footer>
        </div>
      </div>
    </div>
  );
}
