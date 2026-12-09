'use client';

import { useEffect, useMemo, useState, useTransition, useRef } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  FileArchive,
  FileCheck2,
  FileText,
  FileUp,
  Layers,
  Loader2,
  Send,
  Upload,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { MathText } from '@/components/ui/math-text';
import type { StudentAssignmentItem } from '@/lib/assignments';
import type { StudentClass } from '@/lib/student-dashboard';
import { submitAssignmentAction } from '@/app/teacher/classes/[classId]/assignments/actions';

interface StudentAssignmentsProps {
  assignments: StudentAssignmentItem[];
  classes?: StudentClass[];
  initialClassId?: string;
}

type ClassFilterOption = {
  id: string;
  name: string;
  classCode?: string;
  subjectName?: string;
};

function getSubjectName(subject: StudentClass['subject']): string {
  if (!subject) return '';
  if (Array.isArray(subject)) return subject[0]?.name ?? '';
  return subject.name ?? '';
}

function formatClassDisplayLabel(cls?: ClassFilterOption): string {
  if (!cls) return 'Lớp học đã chọn';
  const codePart = cls.classCode ? ` (${cls.classCode})` : '';
  const subjectPart = cls.subjectName ? ` · ${cls.subjectName}` : '';
  return `${cls.name}${codePart}${subjectPart}`;
}

function formatDateTime(isoString: string) {
  const d = new Date(isoString);
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

function formatFileSize(bytes: number | null) {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function StudentAssignments({
  assignments,
  classes = [],
  initialClassId,
}: StudentAssignmentsProps) {
  const [filter, setFilter] = useState<'all' | 'pending' | 'submitted' | 'graded'>('all');
  const [selectedClassId, setSelectedClassId] = useState<string>(initialClassId || 'all');
  const [activeUploadId, setActiveUploadId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setNowMs(Date.now()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const uniqueClasses = useMemo<ClassFilterOption[]>(() => {
    const map = new Map<string, ClassFilterOption>();
    // Ưu tiên nạp toàn bộ danh sách lớp sinh viên đang theo học (kể cả lớp chưa có bài tập)
    classes.forEach((c) => {
      if (c.id && c.name) {
        map.set(c.id, {
          id: c.id,
          name: c.name,
          classCode: c.class_code || undefined,
          subjectName: getSubjectName(c.subject) || undefined,
        });
      }
    });
    // Bổ sung thêm lớp từ danh sách bài tập nếu có
    assignments.forEach((a) => {
      if (a.class_id && a.class_name && !map.has(a.class_id)) {
        map.set(a.class_id, {
          id: a.class_id,
          name: a.class_name,
          subjectName: a.subject_name || undefined,
        });
      }
    });
    return Array.from(map.values());
  }, [classes, assignments]);

  const selectedClassInfo = useMemo(
    () => (selectedClassId !== 'all' ? uniqueClasses.find((c) => c.id === selectedClassId) : undefined),
    [uniqueClasses, selectedClassId],
  );

  const filteredAssignments = useMemo(() => {
    return assignments.filter((a) => {
      if (selectedClassId !== 'all' && a.class_id !== selectedClassId) return false;

      const hasSubmitted = !!a.submission;
      const isGraded = a.submission?.score !== null && a.submission?.score !== undefined;

      if (filter === 'pending') return !hasSubmitted;
      if (filter === 'submitted') return hasSubmitted && !isGraded;
      if (filter === 'graded') return isGraded;
      return true;
    });
  }, [assignments, filter, selectedClassId]);

  const pendingCount = assignments.filter((a) => !a.submission).length;
  const gradedCount = assignments.filter((a) => a.submission?.score !== null && a.submission?.score !== undefined).length;

  return (
    <div className="space-y-4">
      {/* Banner đang lọc theo lớp học — luôn hiển thị tên lớp thân thiện, không bao giờ lộ UUID */}
      {selectedClassId !== 'all' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/40 p-3.5 text-xs text-blue-900 dark:text-blue-200">
          <div className="flex items-center gap-2">
            <Layers className="size-4 text-blue-600 dark:text-blue-400" />
            <span>
              Đang lọc bài tập theo lớp: <strong>{formatClassDisplayLabel(selectedClassInfo)}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSelectedClassId('all')}
            className="rounded-lg bg-white dark:bg-slate-800 border border-blue-300 dark:border-blue-700 px-3 py-1 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-slate-700 transition"
          >
            Xem tất cả các lớp
          </button>
        </div>
      )}

      {/* Thanh lọc trạng thái */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#111C2D] p-3 rounded-xl border border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-all duration-200 ${
              filter === 'all'
                ? '!bg-blue-600 !text-white shadow-md shadow-blue-600/30 ring-1 ring-blue-400/40'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-slate-800/70'
            }`}
          >
            Tất cả ({assignments.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('pending')}
            className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-all duration-200 ${
              filter === 'pending'
                ? '!bg-blue-600 !text-white shadow-md shadow-blue-600/30 ring-1 ring-blue-400/40'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-slate-800/70'
            }`}
          >
            Chưa nộp ({pendingCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('submitted')}
            className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-all duration-200 ${
              filter === 'submitted'
                ? '!bg-blue-600 !text-white shadow-md shadow-blue-600/30 ring-1 ring-blue-400/40'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-slate-800/70'
            }`}
          >
            Chờ chấm ({assignments.length - pendingCount - gradedCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('graded')}
            className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-all duration-200 ${
              filter === 'graded'
                ? '!bg-blue-600 !text-white shadow-md shadow-blue-600/30 ring-1 ring-blue-400/40'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-slate-800/70'
            }`}
          >
            Đã có điểm ({gradedCount})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {uniqueClasses.length > 1 && (
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-slate-500 font-medium">Lớp:</span>
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-0.5 text-xs text-slate-800 dark:text-slate-200 shadow-2xs focus:border-[#154C99] focus:outline-none"
              >
                <option value="all">Tất cả lớp ({uniqueClasses.length})</option>
                {uniqueClasses.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {formatClassDisplayLabel(cls)}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="text-xs text-slate-500 font-medium">
            Đã hoàn thành <strong>{assignments.length - pendingCount}</strong> / {assignments.length} bài
          </div>
        </div>
      </div>

      {/* Danh sách bài tập */}
      {filteredAssignments.length === 0 ? (
        <Card className="border-dashed border-2 border-slate-200 dark:border-slate-800 p-10 text-center bg-white dark:bg-[#111C2D]">
          <div className="mx-auto size-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
            <FileCheck2 className="size-6" />
          </div>
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Không có bài tập nào trong mục này</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
            Tuyệt vời! Bạn không còn bài tập nào chưa nộp hoặc chưa có bài tập mới được giao.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {filteredAssignments.map((assignment) => {
            const submission = assignment.submission;
            const isGraded = submission?.score !== null && submission?.score !== undefined;
            const isOverdue = nowMs !== null && nowMs > new Date(assignment.due_date).getTime();
            const isUploadOpen = activeUploadId === assignment.id;

            return (
              <Card
                key={assignment.id}
                className="border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] text-slate-900 dark:text-slate-100 hover:border-[#154C99]/50 transition-all shadow-xs overflow-hidden"
              >
                <CardContent className="p-5 space-y-4">
                  {/* Top Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="border-emerald-300 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 text-[11px]">
                        {assignment.class_name}
                      </Badge>
                      {assignment.subject_name && (
                        <span className="text-xs text-slate-500 dark:text-slate-400">{assignment.subject_name}</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {isGraded ? (
                        <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] gap-1">
                          <CheckCircle2 className="size-3" />
                          Điểm: {submission?.score} / {assignment.max_score}
                        </Badge>
                      ) : submission ? (
                        <Badge variant="outline" className="border-sky-300 bg-sky-50 text-sky-800 text-[11px] gap-1">
                          <Clock className="size-3" />
                          Đã nộp (Chờ chấm)
                        </Badge>
                      ) : isOverdue ? (
                        <Badge variant="outline" className="border-rose-300 bg-rose-50 text-rose-800 text-[11px] gap-1">
                          <AlertTriangle className="size-3" />
                          Quá hạn nộp
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800 text-[11px] gap-1">
                          <Clock className="size-3" />
                          Chưa nộp
                        </Badge>
                      )}
                    </div>
                  </div>

                  {/* Body Content */}
                  <div className="space-y-2">
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                      <div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          {assignment.title}
                        </h3>
                        <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-1">
                          <CalendarClock className="size-3.5 text-slate-400" />
                          <span>
                            Hạn nộp: <strong className={isOverdue ? 'text-rose-600' : 'text-slate-700'}>
                              {formatDateTime(assignment.due_date)}
                            </strong>
                          </span>
                          <span className="text-slate-300">·</span>
                          <span>Thang điểm: <strong>{assignment.max_score}</strong></span>
                        </p>
                      </div>

                      {/* Nút đính kèm đề bài của Giảng viên */}
                      {assignment.attachment_url && (
                        <a
                          href={assignment.attachment_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-emerald-800 hover:text-emerald-900 font-semibold bg-emerald-50 hover:bg-emerald-100/80 px-3 py-1.5 rounded-lg border border-emerald-200 transition shrink-0"
                        >
                          <Download className="size-3.5" />
                          <span>Tải đề bài: {assignment.attachment_name || 'Đề bài'}</span>
                        </a>
                      )}
                    </div>

                    {assignment.description && (
                      <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line bg-slate-50/70 dark:bg-slate-800/50 p-3 rounded-lg border border-slate-200 dark:border-slate-700/60">
                        <MathText content={assignment.description} />
                      </div>
                    )}
                  </div>

                  {/* Kết quả chấm điểm (Nếu đã chấm) */}
                  {isGraded && (
                    <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 space-y-1.5">
                      <div className="flex items-center gap-2 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                        <Award className="size-4 text-emerald-700 dark:text-emerald-400" />
                        <span>Kết quả chấm điểm: {submission?.score} / {assignment.max_score} điểm</span>
                        {submission?.is_late && (
                          <Badge variant="outline" className="border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] px-1.5 py-0">
                            Nộp muộn
                          </Badge>
                        )}
                      </div>
                      {submission?.feedback ? (
                        <div className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed italic bg-white/80 dark:bg-[#162235] p-2.5 rounded-lg border border-emerald-100 dark:border-emerald-800/60">
                          <MathText content={submission.feedback} />
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500 dark:text-slate-400 italic">Giảng viên không để lại lời nhận xét.</p>
                      )}
                    </div>
                  )}

                  {/* Thông tin bài đã nộp */}
                  {submission && (
                    <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/50 text-xs">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileCheck2 className="size-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                            {submission.file_name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Nộp lúc: {formatDateTime(submission.submitted_at)}
                            {submission.file_size_bytes && ` · ${formatFileSize(submission.file_size_bytes)}`}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={submission.file_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          download={submission.file_name}
                          className="inline-flex items-center gap-1 text-xs text-slate-700 dark:text-slate-200 font-semibold hover:underline bg-white dark:bg-slate-800 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700"
                        >
                          <Download className="size-3" />
                          <span>Tải bài làm</span>
                        </a>

                        {!isGraded && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setActiveUploadId(isUploadOpen ? null : assignment.id)}
                            className="text-xs h-7 px-2 text-slate-600 hover:text-slate-900"
                          >
                            {isUploadOpen ? 'Đóng form' : 'Nộp lại bài'}
                          </Button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Form Nộp bài tập (Hiện khi chưa nộp hoặc khi bấm "Nộp lại bài") */}
                  {(!submission || isUploadOpen) && (
                    <StudentSubmissionForm
                      assignment={assignment}
                      onSuccess={() => setActiveUploadId(null)}
                    />
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

function StudentSubmissionForm({
  assignment,
  onSuccess,
}: {
  assignment: StudentAssignmentItem;
  onSuccess?: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 50 * 1024 * 1024) {
        setErrorMessage('File nộp không được vượt quá 50MB.');
        return;
      }
      setSelectedFile(file);
      setErrorMessage(null);
    }
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMessage('Vui lòng chọn file bài làm (.zip, .pdf, .docx...).');
      return;
    }

    setErrorMessage(null);
    setSuccessMessage(null);

    const formData = new FormData();
    formData.set('file', selectedFile);
    formData.set('note', note);

    startTransition(async () => {
      const res = await submitAssignmentAction(
        assignment.id,
        assignment.class_id,
        formData
      );
      if (res.status === 'success') {
        setSuccessMessage(res.message);
        setSelectedFile(null);
        setNote('');
        if (fileInputRef.current) fileInputRef.current.value = '';
        if (onSuccess) onSuccess();
      } else {
        setErrorMessage(res.message);
      }
    });
  };

  return (
    <form onSubmit={handleSubmit} className="p-4 rounded-xl border border-primary/20 bg-primary/5 dark:bg-primary/10 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold text-primary flex items-center gap-1.5">
          <Upload className="size-4 text-emerald-700" />
          <span>{assignment.submission ? 'Nộp lại bài tập' : 'Khu vực nộp bài tập'}</span>
        </p>
        <span className="text-[11px] text-slate-500">Định dạng hỗ trợ: .pdf, .docx, .zip, .rar</span>
      </div>

      {errorMessage && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/20 bg-destructive/10 p-2.5 text-xs text-destructive">
          <AlertCircle className="size-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && (
        <div className="flex items-start gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-2.5 text-xs text-emerald-800">
          <CheckCircle2 className="size-4 shrink-0 mt-0.5" />
          <span>{successMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Upload file */}
        <div>
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            disabled={isPending}
            className="hidden"
            accept=".pdf,.doc,.docx,.zip,.rar"
          />

          {!selectedFile ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isPending}
              className="w-full flex flex-col items-center justify-center gap-1.5 border border-dashed border-slate-300 dark:border-slate-700 hover:border-primary bg-white dark:bg-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg p-3 text-center transition cursor-pointer h-[80px]"
            >
              <FileUp className="size-4 text-emerald-700 dark:text-emerald-400" />
              <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                Chọn file bài làm (.zip, .pdf, .docx)
              </p>
            </button>
          ) : (
            <div className="flex items-center justify-between p-2.5 rounded-lg border border-emerald-300 dark:border-emerald-700/60 bg-white dark:bg-slate-900/90 h-[80px]">
              <div className="flex items-center gap-2 min-w-0">
                <FileCheck2 className="size-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                    {selectedFile.name}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => setSelectedFile(null)}
                disabled={isPending}
                className="text-slate-400 hover:text-destructive"
              >
                <X className="size-3.5" />
              </Button>
            </div>
          )}
        </div>

        {/* Ghi chú cho giáo viên */}
        <div className="space-y-1">
          <Textarea
            value={note}
            onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setNote(e.target.value)}
            placeholder="Lời nhắn gửi giảng viên (nếu có): link repo github, pass giải nén..."
            disabled={isPending}
            className="text-xs h-[80px] resize-none bg-white dark:bg-slate-800/80 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <Button
          type="submit"
          size="sm"
          disabled={isPending || !selectedFile}
          className="bg-primary hover:bg-primary/90 text-white text-xs gap-1.5 shadow-2xs"
        >
          {isPending ? (
            <>
              <Loader2 className="size-3.5 animate-spin mr-1" />
              Đang tải lên...
            </>
          ) : (
            <>
              <Send className="size-3" />
              <span>Nộp bài ngay</span>
            </>
          )}
        </Button>
      </div>
    </form>
  );
}

