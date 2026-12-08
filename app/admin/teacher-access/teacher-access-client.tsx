'use client';

import { useDeferredValue, useState, useTransition, type ReactNode } from 'react';
import {
  Ban,
  BookOpen,
  CheckCircle2,
  Clock,
  Clock3,
  GraduationCap,
  Loader2,
  Lock,
  Mail,
  MailPlus,
  Phone,
  Search,
  ShieldAlert,
  Unlock,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { TeacherAccount } from '@/lib/admin-teachers';
import { toggleTeacherStatus } from './actions';
import type { AcademicAssignment, AcademicSubject } from './academic-access';
import { TeacherSubjectManager } from './teacher-subject-manager';

type TabValue = 'accounts' | 'subjects' | 'applications';
type StatusFilter = 'all' | 'active' | 'blocked';

const TRIGGER_CLASS =
  'group gap-2 text-xs font-semibold px-4 py-2 rounded-full cursor-pointer transition-all duration-200 text-slate-600 hover:text-slate-900 hover:bg-slate-300/50 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800/70 data-[selected]:!bg-blue-600 data-[selected]:!text-white data-[selected]:shadow-md data-[selected]:shadow-blue-600/30 data-[state=active]:!bg-blue-600 data-[state=active]:!text-white aria-selected:!bg-blue-600 aria-selected:!text-white';

const COUNT_BADGE_CLASS =
  'grid min-w-5 h-5 px-1 place-items-center rounded-full bg-slate-300 dark:bg-slate-700/80 text-slate-700 dark:text-slate-300 text-[10px] font-bold group-data-[selected]:bg-white group-data-[selected]:text-blue-700 group-data-[state=active]:bg-white group-data-[state=active]:text-blue-700 shadow-xs transition-colors';

function formatDate(value: string) {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value));
  } catch {
    return value;
  }
}

export function TeacherAccessClient({
  teachers,
  subjects,
  assignments,
  pendingCount,
  initialTab = 'accounts',
  classesSlot,
  applicationsSlot,
}: {
  teachers: TeacherAccount[];
  subjects: AcademicSubject[];
  assignments: AcademicAssignment[];
  pendingCount: number;
  initialTab?: TabValue;
  classesSlot: ReactNode;
  applicationsSlot: ReactNode;
}) {
  const [tab, setTab] = useState<TabValue>(initialTab);
  const [searchTerm, setSearchTerm] = useState('');
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [focusTeacherId, setFocusTeacherId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [activeActionId, setActiveActionId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const totalCount = teachers.length;
  const blockedCount = teachers.filter((t) => t.isBlocked).length;
  const activeCount = totalCount - blockedCount;

  const subjectsByTeacher = new Map<string, AcademicAssignment[]>();
  for (const assignment of assignments) {
    const list = subjectsByTeacher.get(assignment.teacherId) ?? [];
    list.push(assignment);
    subjectsByTeacher.set(assignment.teacherId, list);
  }

  const filteredTeachers = teachers.filter((teacher) => {
    const term = deferredSearchTerm.toLowerCase().trim().replace(/\s+/g, ' ');
    const teacherSubjects = subjectsByTeacher.get(teacher.id) ?? [];
    const normalizedName = teacher.fullName.toLowerCase().replace(/\s+/g, ' ');
    const normalizedEmail = teacher.email.toLowerCase().trim();
    const matchesSearch =
      !term ||
      normalizedEmail.includes(term) ||
      normalizedName.includes(term) ||
      (teacher.phone && teacher.phone.toLowerCase().includes(term)) ||
      teacherSubjects.some(
        (s) =>
          s.subjectName.toLowerCase().replace(/\s+/g, ' ').includes(term) ||
          s.subjectCode.toLowerCase().includes(term),
      );

    if (!matchesSearch) return false;
    if (statusFilter === 'active') return !teacher.isBlocked;
    if (statusFilter === 'blocked') return teacher.isBlocked;
    return true;
  });

  const handleToggleStatus = (teacher: TeacherAccount) => {
    const nextBlockedState = !teacher.isBlocked;
    const actionLabel = nextBlockedState ? 'Khóa' : 'Mở khóa';

    const confirmed = confirm(
      `Bạn có chắc chắn muốn ${actionLabel} tài khoản giảng viên "${teacher.fullName}" (${teacher.email})?` +
        (nextBlockedState
          ? '\n\nSau khi khóa, giảng viên này sẽ không thể đăng nhập vào hệ thống.'
          : '\n\nSau khi mở khóa, giảng viên sẽ có thể đăng nhập và giảng dạy bình thường.'),
    );
    if (!confirmed) return;

    setActiveActionId(teacher.id);
    setToastMessage(null);

    startTransition(async () => {
      const result = await toggleTeacherStatus(teacher.id, nextBlockedState);
      if (result.success) {
        setToastMessage({
          type: 'success',
          text: `Đã ${actionLabel.toLowerCase()} tài khoản giảng viên thành công.`,
        });
      } else {
        setToastMessage({
          type: 'error',
          text: result.error || `Không thể ${actionLabel.toLowerCase()} tài khoản.`,
        });
      }
      setActiveActionId(null);
    });
  };

  const handleGoToAssign = (teacherId: string) => {
    setFocusTeacherId(teacherId);
    setTab('subjects');
  };

  const managerTeachers = teachers.map((t) => ({ id: t.id, name: t.fullName, email: t.email }));

  return (
    <div className="space-y-6">
      {/* 4 thẻ KPI lớn */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 items-stretch justify-items-stretch gap-3 sm:gap-4 w-full min-w-0">
        <Card className="h-full flex flex-col justify-between rounded-2xl border-slate-200 dark:border-slate-800 shadow-xs bg-white dark:bg-[#111C2D]">
          <CardContent className="h-full p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Tổng giảng viên
              </p>
              <p className="mt-1 text-3xl font-bold tabular-nums text-slate-900 dark:text-white">{totalCount}</p>
            </div>
            <div className="grid size-11 place-items-center rounded-xl bg-slate-500/15 text-slate-700 dark:text-slate-300">
              <Users className="size-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="h-full flex flex-col justify-between rounded-2xl border-emerald-200 dark:border-emerald-900/50 shadow-xs bg-emerald-50/70 dark:bg-emerald-950/25">
          <CardContent className="h-full p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-400 uppercase tracking-wider">
                Đang hoạt động
              </p>
              <p className="mt-1 text-3xl font-bold tabular-nums text-emerald-950 dark:text-emerald-300">{activeCount}</p>
            </div>
            <div className="grid size-11 place-items-center rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
              <UserCheck className="size-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="h-full flex flex-col justify-between rounded-2xl border-amber-200 dark:border-amber-900/50 shadow-xs bg-amber-50/70 dark:bg-amber-950/25">
          <CardContent className="h-full p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-amber-800 dark:text-amber-400 uppercase tracking-wider">
                Chờ duyệt hồ sơ
              </p>
              <p className="mt-1 text-3xl font-bold tabular-nums text-amber-950 dark:text-amber-300">{pendingCount}</p>
            </div>
            <div className="grid size-11 place-items-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-400">
              <Clock3 className="size-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="h-full flex flex-col justify-between rounded-2xl border-rose-200 dark:border-rose-900/50 shadow-xs bg-rose-50/70 dark:bg-rose-950/25">
          <CardContent className="h-full p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-rose-800 dark:text-rose-400 uppercase tracking-wider">
                Đang bị khóa
              </p>
              <p className="mt-1 text-3xl font-bold tabular-nums text-rose-950 dark:text-rose-300">{blockedCount}</p>
            </div>
            <div className="grid size-11 place-items-center rounded-xl bg-rose-500/15 text-rose-700 dark:text-rose-400">
              <UserX className="size-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Thông báo thao tác khóa / mở khóa */}
      {toastMessage && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-2 shadow-xs ${
            toastMessage.type === 'success'
              ? 'border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/80 text-emerald-900 dark:text-emerald-200'
              : 'border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/80 text-rose-900 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {toastMessage.type === 'success' ? (
              <CheckCircle2 className="size-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            ) : (
              <ShieldAlert className="size-4 text-rose-700 dark:text-rose-400 shrink-0" />
            )}
            <span>{toastMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="p-1 opacity-70 hover:opacity-100"
            aria-label="Đóng thông báo"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* 3 TAB */}
      <Tabs value={tab} onValueChange={(v) => setTab(v as TabValue)} className="space-y-6">
        <TabsList className="flex w-full max-w-full flex-wrap sm:inline-flex sm:w-fit items-center gap-1.5 rounded-2xl sm:rounded-full bg-slate-200/80 dark:bg-[#111C2D] p-1.5 border border-slate-300/80 dark:border-slate-800 h-auto">
          <TabsTrigger value="accounts" className={TRIGGER_CLASS}>
            <GraduationCap className="size-3.5" />
            <span>Tài khoản Giảng viên</span>
            <span className={COUNT_BADGE_CLASS}>{totalCount}</span>
          </TabsTrigger>
          <TabsTrigger value="subjects" className={TRIGGER_CLASS}>
            <BookOpen className="size-3.5" />
            <span>Phân công môn học</span>
            <span className={COUNT_BADGE_CLASS}>{totalCount}</span>
          </TabsTrigger>
          <TabsTrigger value="applications" className={TRIGGER_CLASS}>
            <MailPlus className="size-3.5" />
            <span>Duyệt hồ sơ &amp; Mã mời</span>
            {pendingCount > 0 && (
              <span className="grid min-w-5 h-5 px-1 place-items-center rounded-full bg-amber-400 text-slate-950 text-[10px] font-bold shadow-xs">
                {pendingCount}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: TÀI KHOẢN GIẢNG VIÊN */}
        <TabsContent value="accounts" className="outline-none">
          <Card className="border-slate-200 dark:border-slate-800 shadow-xs bg-white dark:bg-[#111C2D]">
            <CardHeader className="border-b border-slate-100 dark:border-slate-800/80 pb-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <CardTitle className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <GraduationCap className="size-5 shrink-0 text-[#154C99] dark:text-[#3B82F6]" />
                    <span>Danh sách Tài khoản Giảng viên</span>
                  </CardTitle>
                  <CardDescription className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Xem toàn bộ tài khoản giảng viên, môn phụ trách và quản lý quyền truy cập.
                  </CardDescription>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto min-w-0">
                  <div className="w-full sm:w-auto max-w-full overflow-x-auto no-scrollbar">
                    <div className="inline-flex h-10 items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-1 shrink-0">
                      {(
                        [
                          { key: 'all', label: `Tất cả (${totalCount})`, active: '!bg-blue-600 shadow-blue-600/30' },
                          { key: 'active', label: `Hoạt động (${activeCount})`, active: '!bg-blue-600 shadow-blue-600/30' },
                          { key: 'blocked', label: `Bị khóa (${blockedCount})`, active: '!bg-rose-600 shadow-rose-600/30' },
                        ] as const
                      ).map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setStatusFilter(item.key)}
                          className={`h-full whitespace-nowrap shrink-0 rounded-md px-3 text-xs font-semibold transition cursor-pointer ${
                            statusFilter === item.key
                              ? `${item.active} !text-white shadow-md`
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="relative w-full sm:w-56 xl:w-64 shrink-0">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400 dark:text-slate-500 pointer-events-none" />
                    <Input
                      type="search"
                      placeholder="Tìm theo Gmail hoặc tên giảng viên..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-9 h-10 text-xs bg-white dark:bg-slate-800/80 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-muted-foreground"
                    />
                  </div>
                </div>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {filteredTeachers.length === 0 ? (
                <div className="flex min-h-48 flex-col items-center justify-center p-8 text-center">
                  <span className="grid size-11 place-items-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500">
                    <Search className="size-5" />
                  </span>
                  <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {searchTerm || statusFilter !== 'all'
                      ? 'Không tìm thấy giảng viên phù hợp'
                      : 'Chưa có tài khoản giảng viên'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                    {searchTerm || statusFilter !== 'all'
                      ? 'Thử thay đổi từ khóa tìm kiếm hoặc bỏ bộ lọc trạng thái để xem đầy đủ danh sách.'
                      : 'Phê duyệt hồ sơ hoặc gửi mã mời để giảng viên tham gia hệ thống.'}
                  </p>
                </div>
              ) : (
                <div className="w-full overflow-x-auto">
                  <Table className="text-xs">
                    <TableHeader>
                      <TableRow className="bg-slate-50/80 dark:bg-slate-900/60 hover:bg-slate-50/80 dark:hover:bg-slate-900/60 border-slate-200 dark:border-slate-800">
                        <TableHead className="pl-5 font-semibold text-slate-700 dark:text-slate-300">Giảng viên</TableHead>
                        <TableHead className="font-semibold text-slate-700 dark:text-slate-300">Email</TableHead>
                        <TableHead className="font-semibold text-slate-700 dark:text-slate-300">Môn phụ trách</TableHead>
                        <TableHead className="font-semibold text-slate-700 dark:text-slate-300">Ngày tạo</TableHead>
                        <TableHead className="font-semibold text-slate-700 dark:text-slate-300">Trạng thái</TableHead>
                        <TableHead className="pr-5 text-right font-semibold text-slate-700 dark:text-slate-300">Hành động</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredTeachers.map((teacher) => {
                        const isRowPending = isPending && activeActionId === teacher.id;
                        const teacherSubjects = subjectsByTeacher.get(teacher.id) ?? [];

                        return (
                          <TableRow
                            key={teacher.id}
                            className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 border-slate-100 dark:border-slate-800/80 transition"
                          >
                            <TableCell className="pl-5">
                              <div className="flex items-center gap-2.5">
                                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary dark:bg-blue-900/40 dark:text-blue-300 font-bold text-xs uppercase">
                                  {teacher.fullName.charAt(0) || 'G'}
                                </span>
                                <div>
                                  <p className="font-semibold text-slate-900 dark:text-slate-100 leading-tight">
                                    {teacher.fullName}
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                    {teacherSubjects.length} môn phụ trách
                                  </p>
                                </div>
                              </div>
                            </TableCell>

                            <TableCell className="text-slate-700 dark:text-slate-200">
                              <div className="space-y-0.5">
                                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] break-all">
                                  <Mail className="size-3.5 shrink-0 text-slate-400 dark:text-slate-400" />
                                  <span>{teacher.email}</span>
                                </span>
                                {teacher.phone && (
                                  <p className="flex items-center gap-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                    <Phone className="size-3 shrink-0 text-slate-400 dark:text-slate-500" />
                                    <span>{teacher.phone}</span>
                                  </p>
                                )}
                              </div>
                            </TableCell>

                            <TableCell>
                              {teacherSubjects.length === 0 ? (
                                <Badge
                                  variant="outline"
                                  className="border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 text-[11px] font-medium"
                                >
                                  Chưa phân môn
                                </Badge>
                              ) : (
                                <div className="flex max-w-72 flex-wrap gap-1">
                                  {teacherSubjects.map((s) => (
                                    <Badge
                                      key={s.subjectId}
                                      variant="outline"
                                      title={s.subjectName}
                                      className="border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-[11px] font-semibold"
                                    >
                                      {s.subjectCode}
                                    </Badge>
                                  ))}
                                </div>
                              )}
                            </TableCell>

                            <TableCell className="whitespace-nowrap text-slate-500 dark:text-slate-400">
                              <span className="inline-flex items-center gap-1 text-[11px]">
                                <Clock className="size-3 text-slate-400 dark:text-slate-500" />
                                {formatDate(teacher.createdAt)}
                              </span>
                            </TableCell>

                            <TableCell>
                              {teacher.isBlocked ? (
                                <Badge className="border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 font-semibold gap-1 text-[11px]">
                                  <Lock className="size-3" />
                                  Bị khóa
                                </Badge>
                              ) : (
                                <Badge className="border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-semibold gap-1 text-[11px]">
                                  <CheckCircle2 className="size-3" />
                                  Hoạt động
                                </Badge>
                              )}
                            </TableCell>

                            <TableCell className="pr-5 align-middle whitespace-nowrap">
                              <div className="flex items-center justify-end gap-2 whitespace-nowrap">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleGoToAssign(teacher.id)}
                                  className="h-8 gap-1.5 whitespace-nowrap shrink-0 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 bg-white dark:bg-blue-950/40 hover:bg-blue-50 dark:hover:bg-blue-900/60 text-xs cursor-pointer font-medium"
                                  title="Phân công môn học cho giảng viên này"
                                >
                                  <BookOpen className="size-3.5 shrink-0" />
                                  Phân môn
                                </Button>
                                {teacher.isBlocked ? (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={isPending}
                                    onClick={() => handleToggleStatus(teacher)}
                                    className="h-8 gap-1.5 whitespace-nowrap shrink-0 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 bg-white dark:bg-emerald-950/40 hover:bg-emerald-50 dark:hover:bg-emerald-900/60 text-xs cursor-pointer font-medium"
                                    title="Mở khóa tài khoản giảng viên này"
                                  >
                                    {isRowPending ? (
                                      <Loader2 className="size-3.5 animate-spin shrink-0" />
                                    ) : (
                                      <Unlock className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                    )}
                                    Mở khóa
                                  </Button>
                                ) : (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={isPending}
                                    onClick={() => handleToggleStatus(teacher)}
                                    className="h-8 gap-1.5 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 bg-white dark:bg-rose-950/40 hover:bg-rose-50 dark:hover:bg-rose-900/60 text-xs cursor-pointer font-medium"
                                    title="Khóa tài khoản giảng viên vi phạm"
                                  >
                                    {isRowPending ? (
                                      <Loader2 className="size-3.5 animate-spin" />
                                    ) : (
                                      <Ban className="size-3.5 text-rose-600 dark:text-rose-400" />
                                    )}
                                    Khóa
                                  </Button>
                                )}
                              </div>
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
        </TabsContent>

        {/* TAB 2: PHÂN CÔNG MÔN HỌC */}
        <TabsContent value="subjects" className="space-y-6 outline-none">
          <TeacherSubjectManager
            teachers={managerTeachers}
            subjects={subjects}
            assignments={assignments}
            focusTeacherId={focusTeacherId}
            onClearFocus={() => setFocusTeacherId(null)}
          />
          {classesSlot}
        </TabsContent>

        {/* TAB 3: DUYỆT HỒ SƠ & MÃ MỜI */}
        <TabsContent value="applications" className="space-y-6 outline-none">
          {applicationsSlot}
        </TabsContent>
      </Tabs>
    </div>
  );
}
