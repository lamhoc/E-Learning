'use client';

import { useState, useTransition } from 'react';
import { BookOpen, GraduationCap, Loader2, Mail, Plus, Search, X } from 'lucide-react';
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
import { assignSubject, unassignSubject } from './actions';
import type { AcademicAssignment, AcademicSubject, AcademicTeacher } from './academic-access';

export function TeacherSubjectManager({
  teachers,
  subjects,
  assignments,
  focusTeacherId = null,
  onClearFocus,
}: {
  teachers: AcademicTeacher[];
  subjects: AcademicSubject[];
  assignments: AcademicAssignment[];
  focusTeacherId?: string | null;
  onClearFocus?: () => void;
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSubjectByTeacher, setSelectedSubjectByTeacher] = useState<Record<string, string>>({});
  const [isPending, startTransition] = useTransition();
  const [activeActionId, setActiveActionId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const focusedTeacher = focusTeacherId ? teachers.find((t) => t.id === focusTeacherId) : null;
  const term = searchTerm.toLowerCase().trim().replace(/\s+/g, ' ');

  const filteredTeachers = teachers.filter((teacher) => {
    if (focusTeacherId && teacher.id !== focusTeacherId) return false;
    if (!term) return true;
    const teacherSubjects = assignments.filter((a) => a.teacherId === teacher.id);
    const normalizedName = teacher.name.toLowerCase().replace(/\s+/g, ' ');
    const normalizedEmail = (teacher.email ?? '').toLowerCase().trim();
    return (
      normalizedEmail.includes(term) ||
      normalizedName.includes(term) ||
      teacherSubjects.some(
        (a) =>
          a.subjectName.toLowerCase().replace(/\s+/g, ' ').includes(term) ||
          a.subjectCode.toLowerCase().includes(term),
      )
    );
  });

  const handleAssign = (teacherId: string) => {
    const subjectId = selectedSubjectByTeacher[teacherId];
    if (!subjectId) return;

    setActiveActionId(`assign-${teacherId}-${subjectId}`);
    setActionMessage(null);

    startTransition(async () => {
      const result = await assignSubject(teacherId, subjectId);
      if (result.success) {
        setSelectedSubjectByTeacher((prev) => ({ ...prev, [teacherId]: '' }));
        setActionMessage({ type: 'success', text: 'Đã phân công môn học thành công.' });
      } else {
        setActionMessage({ type: 'error', text: result.error || 'Không thể phân công môn học.' });
      }
      setActiveActionId(null);
    });
  };

  const handleUnassign = (teacherId: string, subjectId: string, subjectName: string) => {
    if (!confirm(`Bạn có chắc chắn muốn gỡ môn "${subjectName}" khỏi giảng viên này?`)) {
      return;
    }

    setActiveActionId(`unassign-${teacherId}-${subjectId}`);
    setActionMessage(null);

    startTransition(async () => {
      const result = await unassignSubject(teacherId, subjectId);
      if (result.success) {
        setActionMessage({ type: 'success', text: 'Đã gỡ môn học thành công.' });
      } else {
        setActionMessage({ type: 'error', text: result.error || 'Không thể gỡ môn học.' });
      }
      setActiveActionId(null);
    });
  };

  return (
    <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] shadow-xs">
      <CardHeader className="border-b border-slate-100 dark:border-slate-800/80 pb-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <CardTitle className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BookOpen className="size-5 text-[#154C99] dark:text-[#3B82F6]" />
              Phân công môn học cho Giảng viên
            </CardTitle>
            <CardDescription className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Giảng viên chỉ được tạo đề thi và mở lớp trong các môn được phân công. Gán môn mới hoặc bấm × để gỡ.
            </CardDescription>
          </div>
          <div className="relative w-full lg:w-72">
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

        {focusedTeacher && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/30 px-3 py-2 text-xs text-blue-900 dark:text-blue-200">
            <span className="break-all">
              Đang phân môn cho giảng viên <strong>{focusedTeacher.name}</strong>
              {focusedTeacher.email ? ` (${focusedTeacher.email})` : ''}
            </span>
            <button
              type="button"
              onClick={onClearFocus}
              className="font-semibold underline underline-offset-2 hover:text-blue-700 dark:hover:text-blue-100 cursor-pointer shrink-0"
            >
              Xem tất cả giảng viên
            </button>
          </div>
        )}

        {actionMessage && (
          <div
            role="status"
            className={`mt-3 rounded-lg px-3 py-2 text-xs font-medium ${
              actionMessage.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
                : 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800'
            }`}
          >
            {actionMessage.text}
          </div>
        )}
      </CardHeader>

      <CardContent className="p-0">
        {filteredTeachers.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            {searchTerm ? 'Không tìm thấy giảng viên phù hợp.' : 'Chưa có giảng viên nào trong hệ thống.'}
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <Table className="text-xs">
              <TableHeader>
                <TableRow className="bg-slate-50/80 dark:bg-slate-900/60 hover:bg-slate-50/80 dark:hover:bg-slate-900/60 border-slate-200 dark:border-slate-800">
                  <TableHead className="pl-5 font-semibold text-slate-700 dark:text-slate-300">Giảng viên</TableHead>
                  <TableHead className="font-semibold text-slate-700 dark:text-slate-300">Môn đang phụ trách</TableHead>
                  <TableHead className="pr-5 font-semibold text-slate-700 dark:text-slate-300">Gán môn mới</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredTeachers.map((teacher) => {
                  const teacherAssignments = assignments.filter((a) => a.teacherId === teacher.id);
                  const assignedSubjectIds = new Set(teacherAssignments.map((a) => a.subjectId));
                  const availableSubjects = subjects.filter((s) => !assignedSubjectIds.has(s.id));
                  const currentSelectValue = selectedSubjectByTeacher[teacher.id] || '';

                  return (
                    <TableRow
                      key={teacher.id}
                      className="align-top hover:bg-slate-50/50 dark:hover:bg-slate-800/40 border-slate-100 dark:border-slate-800/80 transition"
                    >
                      <TableCell className="pl-5 align-top">
                        <div className="flex items-center gap-2.5">
                          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary dark:bg-blue-900/40 dark:text-blue-300 font-bold text-xs uppercase">
                            {teacher.name.charAt(0) || <GraduationCap className="size-4" />}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 dark:text-slate-100 leading-tight">
                              {teacher.name}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                              {teacher.email && (
                                <span className="inline-flex items-center gap-1 font-mono break-all">
                                  <Mail className="size-3 shrink-0 text-slate-400 dark:text-slate-400" />
                                  <span>{teacher.email}</span>
                                </span>
                              )}
                              {teacher.email && <span aria-hidden="true" className="text-slate-400">·</span>}
                              <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                {teacherAssignments.length} môn đang phụ trách
                              </span>
                            </div>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell className="align-top">
                        <div className="flex max-w-md flex-wrap items-center gap-1.5">
                          {teacherAssignments.length === 0 ? (
                            <span className="text-xs text-slate-400 dark:text-slate-500 italic">
                              Chưa được phân công môn nào
                            </span>
                          ) : (
                            teacherAssignments.map((assignment) => {
                              const isUnassigning =
                                activeActionId === `unassign-${teacher.id}-${assignment.subjectId}`;
                              return (
                                <span
                                  key={assignment.subjectId}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/80 dark:bg-emerald-950/40 px-2.5 py-1 text-xs font-medium text-emerald-900 dark:text-emerald-200 shadow-2xs"
                                >
                                  <span className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400 font-bold uppercase">
                                    {assignment.subjectCode}
                                  </span>
                                  <span>{assignment.subjectName}</span>
                                  <button
                                    type="button"
                                    aria-label={`Gỡ môn ${assignment.subjectName}`}
                                    disabled={isPending}
                                    onClick={() =>
                                      handleUnassign(teacher.id, assignment.subjectId, assignment.subjectName)
                                    }
                                    className="ml-0.5 rounded-full p-0.5 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-200/60 dark:hover:bg-emerald-800/60 hover:text-emerald-950 dark:hover:text-white transition disabled:opacity-50 cursor-pointer"
                                  >
                                    {isUnassigning ? (
                                      <Loader2 className="size-3 animate-spin" />
                                    ) : (
                                      <X className="size-3" />
                                    )}
                                  </button>
                                </span>
                              );
                            })
                          )}
                        </div>
                      </TableCell>

                      <TableCell className="pr-5 align-top">
                        <div className="flex items-center gap-2">
                          <select
                            aria-label={`Chọn môn gán cho ${teacher.name}`}
                            value={currentSelectValue}
                            onChange={(e) =>
                              setSelectedSubjectByTeacher((prev) => ({
                                ...prev,
                                [teacher.id]: e.target.value,
                              }))
                            }
                            disabled={isPending || availableSubjects.length === 0}
                            className="h-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-2.5 text-xs text-slate-700 dark:text-slate-200 outline-none focus:border-blue-600 disabled:opacity-50 min-w-44"
                          >
                            <option value="">
                              {availableSubjects.length === 0 ? 'Đã gán hết môn' : '— Chọn môn học để gán —'}
                            </option>
                            {availableSubjects.map((subject) => (
                              <option key={subject.id} value={subject.id}>
                                {subject.code} · {subject.name}
                              </option>
                            ))}
                          </select>

                          <Button
                            type="button"
                            size="sm"
                            disabled={isPending || !currentSelectValue}
                            onClick={() => handleAssign(teacher.id)}
                            className="h-8 gap-1 bg-blue-600 hover:bg-blue-700 text-white text-xs px-2.5 rounded-lg cursor-pointer"
                          >
                            {activeActionId?.startsWith(`assign-${teacher.id}`) ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <Plus className="size-3.5" />
                            )}
                            Gán môn
                          </Button>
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
  );
}
