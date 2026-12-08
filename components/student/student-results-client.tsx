'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Eye,
  FileCheck2,
  GraduationCap,
  Lock,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type {
  AssignmentResultRecord,
  ExamFinalSummary,
  ExamResultRecord,
  StudentResultsStats,
} from '@/lib/student-results-types';

export type { AssignmentResultRecord, ExamFinalSummary, ExamResultRecord, StudentResultsStats };

// Code splitting: modal xem đáp án & ngăn kéo Gia sư AI chỉ tải khi mở (đều render có điều kiện).
const ExamAnswerReviewModal = dynamic(
  () => import('@/components/student/exam-answer-review-modal').then((m) => m.ExamAnswerReviewModal),
  { ssr: false },
);
const ExamTutorDrawer = dynamic(
  () => import('@/components/student/exam-tutor-drawer').then((m) => m.ExamTutorDrawer),
  { ssr: false },
);

type Props = {
  examResults: ExamResultRecord[];
  examSummaries?: ExamFinalSummary[];
  assignmentResults: AssignmentResultRecord[];
  stats: StudentResultsStats;
};

export function StudentResultsClient({
  examResults,
  assignmentResults,
  stats,
}: Props) {
  const [activeTab, setActiveTab] = useState<'exams' | 'assignments'>('exams');
  const [examFilter, setExamFilter] = useState<'all' | 'passed' | 'failed' | 'pending'>('all');
  const [reviewItem, setReviewItem] = useState<ExamResultRecord | null>(null);
  const [tutorItem, setTutorItem] = useState<ExamResultRecord | null>(null);
  const [targetQuestionNumber, setTargetQuestionNumber] = useState<number | null>(null);

  const filteredExams = useMemo(() => {
    return examResults.filter((item) => {
      if (examFilter === 'all') return true;
      if (examFilter === 'passed') return item.totalScore !== null && item.totalScore >= 5.0;
      if (examFilter === 'failed') return item.totalScore !== null && item.totalScore < 5.0;
      if (examFilter === 'pending') return item.totalScore === null || item.status === 'pending_grading';
      return true;
    });
  }, [examResults, examFilter]);

  function formatDate(iso: string | null) {
    if (!iso) return 'Chưa ghi nhận';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Chưa ghi nhận';
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  }

  function formatScore(val: number | null) {
    if (val === null || !Number.isFinite(val)) return '—';
    return Number(val).toLocaleString('vi-VN', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    });
  }

  return (
    <div className="space-y-6">
      {/* 4 Thẻ KPI Tổng quan — đọc trực tiếp từ Single Source of Truth */}
      <div className="grid grid-cols-1 gap-3 xl:gap-4 sm:grid-cols-2 xl:grid-cols-4 items-stretch justify-items-stretch w-full min-w-0">
        <Card className="h-full w-full min-w-0 flex flex-col justify-between rounded-2xl border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D]">
          <CardContent className="flex items-center gap-3 p-4 h-full min-w-0">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <Trophy className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-200 leading-snug break-words">
                ĐIỂM TRUNG BÌNH THI
              </p>
              <p className="mt-0.5 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
                {stats.averageExamScoreDisplay}{' '}
                <span className="text-xs font-normal text-slate-500">/ 10</span>
              </p>
              <p className="text-xs leading-snug text-slate-600 dark:text-slate-300 break-words">
                Từ {stats.gradedExamCount} đề thi có điểm chính thức
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="h-full w-full min-w-0 flex flex-col justify-between rounded-2xl border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D]">
          <CardContent className="flex items-center gap-3 p-4 h-full min-w-0">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-200 leading-snug break-words">
                TỶ LỆ ĐẠT (≥ 5.0)
              </p>
              <p className="mt-0.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {stats.passRate}%
              </p>
              <p className="text-xs leading-snug text-slate-600 dark:text-slate-300 break-words">
                {stats.passedExamCount} / {stats.gradedExamCount} đề thi đạt
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="h-full w-full min-w-0 flex flex-col justify-between rounded-2xl border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D]">
          <CardContent className="flex items-center gap-3 p-4 h-full min-w-0">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400">
              <FileCheck2 className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-200 leading-snug break-words">
                BÀI TẬP ĐÃ NỘP
              </p>
              <p className="mt-0.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {stats.submittedAssignmentCount}
              </p>
              <p className="text-xs leading-snug text-slate-600 dark:text-slate-300 break-words">Bài tập các lớp đang học</p>
            </div>
          </CardContent>
        </Card>

        <Card className="h-full w-full min-w-0 flex flex-col justify-between rounded-2xl border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D]">
          <CardContent className="flex items-center gap-3 p-4 h-full min-w-0">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-purple-500/15 text-purple-600 dark:text-purple-400">
              <GraduationCap className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-200 leading-snug break-words">
                TỔNG LƯỢT THI
              </p>
              <p className="mt-0.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {stats.totalAttemptCount}
              </p>
              <p className="text-xs leading-snug text-slate-600 dark:text-slate-300 break-words">Đã nộp bài thành công</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Switcher: Kết quả Đề thi vs Bài tập */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="inline-flex max-w-full overflow-x-auto no-scrollbar items-center gap-1.5 rounded-full bg-slate-200/80 dark:bg-[#111C2D] p-1.5 border border-slate-300/80 dark:border-slate-800 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('exams')}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-all duration-200 cursor-pointer ${
              activeTab === 'exams'
                ? '!bg-blue-600 !text-white shadow-md shadow-blue-600/30 ring-1 ring-blue-400/40'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Trophy className="size-3.5 shrink-0" />
            <span>Kết quả Đề thi ({examResults.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('assignments')}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-all duration-200 cursor-pointer ${
              activeTab === 'assignments'
                ? '!bg-blue-600 !text-white shadow-md shadow-blue-600/30 ring-1 ring-blue-400/40'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FileCheck2 className="size-3.5 shrink-0" />
            <span>Bài tập về nhà ({assignmentResults.length})</span>
          </button>
        </div>

        {activeTab === 'exams' && (
          <div className="w-full lg:w-auto max-w-full overflow-x-auto no-scrollbar">
            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] p-1 text-xs shrink-0">
              <button
                type="button"
                onClick={() => setExamFilter('all')}
                className={`rounded-md px-3 py-1 font-medium whitespace-nowrap shrink-0 transition cursor-pointer ${
                  examFilter === 'all'
                    ? 'bg-blue-600 text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                Tất cả ({examResults.length})
              </button>
              <button
                type="button"
                onClick={() => setExamFilter('passed')}
                className={`rounded-md px-3 py-1 font-medium whitespace-nowrap shrink-0 transition cursor-pointer ${
                  examFilter === 'passed'
                    ? 'bg-emerald-600 text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                Đạt (≥5.0) ({stats.passedAttemptCount})
              </button>
              <button
                type="button"
                onClick={() => setExamFilter('failed')}
                className={`rounded-md px-3 py-1 font-medium whitespace-nowrap shrink-0 transition cursor-pointer ${
                  examFilter === 'failed'
                    ? 'bg-rose-600 text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                Chưa đạt (&lt;5.0) ({stats.failedAttemptCount})
              </button>
              <button
                type="button"
                onClick={() => setExamFilter('pending')}
                className={`rounded-md px-3 py-1 font-medium whitespace-nowrap shrink-0 transition cursor-pointer ${
                  examFilter === 'pending'
                    ? 'bg-amber-600 text-white font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                Chờ chấm ({stats.pendingAttemptCount})
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Tab 1: Kết quả Đề thi */}
      {activeTab === 'exams' && (
        <div className="space-y-4">
          {filteredExams.length === 0 ? (
            <Card className="border-dashed border-slate-300 dark:border-slate-800 bg-white dark:bg-[#111C2D]">
              <CardContent className="flex flex-col items-center justify-center py-16 text-center">
                <div className="grid size-12 place-items-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400">
                  <Trophy className="size-6" />
                </div>
                <h3 className="mt-4 font-bold text-slate-900 dark:text-white">
                  {examResults.length === 0
                    ? 'Chưa có kết quả thi nào'
                    : 'Không có lượt thi phù hợp bộ lọc này'}
                </h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  {examResults.length === 0
                    ? 'Sau khi nộp bài thi và hệ thống công bố điểm, kết quả của bạn sẽ hiển thị tại đây.'
                    : 'Hãy chọn bộ lọc khác hoặc xem tab "Tất cả" để xem toàn bộ lịch sử làm bài.'}
                </p>
                {examResults.length === 0 ? (
                  <Link
                    href="/student/exams"
                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    Vào phòng thi trực tuyến
                  </Link>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setExamFilter('all')}
                    className="mt-4 text-xs"
                  >
                    Hiển thị tất cả ({examResults.length})
                  </Button>
                )}
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 items-stretch">
              {filteredExams.map((item) => {
                const hasScore = item.status === 'completed' && item.totalScore !== null;
                const isMultiAttemptExam = item.maxAttempts > 1 || item.usedAttempts > 1;

                return (
                  <Card
                    key={item.id}
                    className={`flex flex-col justify-between h-full rounded-2xl bg-white dark:bg-[#111C2D] transition hover:shadow-md ${
                      item.isFinalResult
                        ? 'border-amber-300/90 dark:border-amber-500/40 ring-1 ring-amber-400/20'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <CardHeader className="p-5 pb-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge
                          variant="secondary"
                          className="bg-blue-50 text-blue-700 dark:bg-blue-950/80 dark:text-blue-300 text-[11px]"
                        >
                          {item.subjectName}
                        </Badge>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant="outline"
                            className="border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-[11px]"
                          >
                            Lượt #{item.attemptNo} / {item.maxAttempts}
                          </Badge>
                          {item.isExhaustedAttempts && (
                            <Badge className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 text-[10px]">
                              Hết lượt
                            </Badge>
                          )}
                        </div>
                      </div>

                      {item.isFinalResult && hasScore && (
                        <div className="mt-2.5 flex items-center gap-1.5">
                          <Badge className="gap-1 bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/35 text-[10px] font-semibold">
                            <Award className="size-3" />
                            <span>
                              {isMultiAttemptExam
                                ? 'Kết quả cuối cùng · Điểm cao nhất'
                                : 'Kết quả cuối cùng'}
                            </span>
                          </Badge>
                        </div>
                      )}

                      <div className="mt-2.5 min-h-[3rem]">
                        <CardTitle className="text-base font-bold leading-snug text-slate-900 dark:text-white line-clamp-2">
                          {item.examTitle}
                        </CardTitle>
                      </div>
                      <CardDescription className="text-xs text-slate-600 dark:text-slate-300">
                        Nộp lúc: {formatDate(item.submittedAt)}
                      </CardDescription>
                    </CardHeader>

                    <CardContent className="p-5 pt-0 flex flex-1 flex-col justify-between">
                      <div>
                        <div className="rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/40 p-4">
                          {item.status === 'pending_grading' ? (
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                                  Đang chờ giảng viên chấm tự luận
                                </span>
                                <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 text-xs shrink-0">
                                  Chờ chấm
                                </Badge>
                              </div>
                              {item.hasObjective && item.objectiveScore !== null && (
                                <p className="border-t border-slate-200/70 dark:border-slate-800/70 pt-2 text-[11px] text-slate-600 dark:text-slate-300">
                                  Điểm trắc nghiệm tạm tính:{' '}
                                  <strong className="text-slate-900 dark:text-white">
                                    {formatScore(item.objectiveScore)} điểm
                                  </strong>
                                </p>
                              )}
                            </div>
                          ) : hasScore ? (
                            <div>
                              <div className="flex items-baseline justify-between">
                                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                                  Tổng điểm:
                                </span>
                                <div className="flex items-baseline gap-1">
                                  <span
                                    className={`text-2xl font-bold tabular-nums ${
                                      item.isPassed
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : 'text-rose-600 dark:text-rose-400'
                                    }`}
                                  >
                                    {Number(item.totalScore).toFixed(2)}
                                  </span>
                                  <span className="text-xs text-slate-500">/ 10</span>
                                </div>
                              </div>

                              <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-200/60 dark:border-slate-800/60 pt-2 text-[11px] text-slate-600 dark:text-slate-300">
                                <span>
                                  Trắc nghiệm:{' '}
                                  <strong className="text-slate-800 dark:text-slate-100">
                                    {item.hasObjective ? formatScore(item.objectiveScore) : '—'}
                                  </strong>
                                </span>
                                <span>
                                  Tự luận:{' '}
                                  <strong className="text-slate-800 dark:text-slate-100">
                                    {item.hasSubjective ? formatScore(item.subjectiveScore) : '—'}
                                  </strong>
                                </span>
                                <Badge
                                  className={`text-[10px] ${
                                    item.isPassed
                                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                                  }`}
                                >
                                  {item.isPassed ? 'ĐẠT' : 'CHƯA ĐẠT'}
                                </Badge>
                              </div>
                            </div>
                          ) : (
                            <p className="text-xs text-slate-500">Chưa có điểm</p>
                          )}
                        </div>

                        {item.feedback && (
                          <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300 line-clamp-2">
                            <strong>Nhận xét:</strong> {item.feedback}
                          </p>
                        )}
                      </div>

                      <div className="mt-auto pt-4 flex flex-col gap-2">
                        <div className="flex items-center gap-2">
                          {(item.status === 'completed' || item.status === 'pending_grading') &&
                            (item.showAnswersAfterSubmit !== false ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setReviewItem(item)}
                                className="flex-1 h-8 text-xs font-semibold gap-1.5 border-emerald-300 dark:border-emerald-700 bg-emerald-50/80 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition cursor-pointer"
                              >
                                <Eye className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                                <span>Xem đáp án</span>
                              </Button>
                            ) : (
                              <div className="flex-1 flex items-center justify-center gap-1 h-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/80 text-slate-500 text-[11px] font-medium">
                                <Lock className="size-3 text-slate-400" />
                                <span>Đáp án đang ẩn</span>
                              </div>
                            ))}

                          <Button
                            type="button"
                            size="sm"
                            onClick={() => setTutorItem(item)}
                            className="h-8 text-xs font-semibold gap-1.5 bg-violet-600 hover:bg-violet-700 text-white cursor-pointer"
                          >
                            <Sparkles className="size-3.5" />
                            <span>Gia sư AI</span>
                          </Button>
                        </div>

                        <Link
                          href={`/student/exams/${item.examId}`}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                        >
                          <BookOpen className="size-3.5" />
                          <span>Chi tiết đề thi</span>
                        </Link>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Kết quả Bài tập về nhà */}
      {activeTab === 'assignments' && (
        <div className="space-y-4">
          {assignmentResults.length === 0 ? (
            <Card className="border-dashed border-slate-300 dark:border-slate-800 bg-white dark:bg-[#111C2D]">
              <CardContent className="flex flex-col items-center justify-center py-16 text-center">
                <div className="grid size-12 place-items-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400">
                  <FileCheck2 className="size-6" />
                </div>
                <h3 className="mt-4 font-bold text-slate-900 dark:text-white">
                  Chưa có bài tập nào được nộp
                </h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  Hãy vào mục Bài tập để hoàn thành các nhiệm vụ được giao.
                </p>
                <Link
                  href="/student/assignments"
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Xem danh sách bài tập
                </Link>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 items-stretch">
              {assignmentResults.map((sub) => (
                <Card
                  key={sub.id}
                  className="flex flex-col justify-between h-full rounded-2xl border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] transition hover:shadow-md"
                >
                  <CardHeader className="p-5 pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <Badge
                        variant="secondary"
                        className="bg-sky-50 text-sky-700 dark:bg-sky-950/80 dark:text-sky-300 text-[11px]"
                      >
                        {sub.subjectName} · {sub.className}
                      </Badge>
                      <Badge
                        variant="outline"
                        className="border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-[11px]"
                      >
                        {sub.status === 'graded'
                          ? 'Đã chấm'
                          : sub.status === 'late'
                            ? 'Nộp muộn'
                            : 'Đã nộp'}
                      </Badge>
                    </div>

                    <div className="mt-3 min-h-[3rem]">
                      <CardTitle className="text-base font-bold leading-snug text-slate-900 dark:text-white line-clamp-2">
                        {sub.assignmentTitle}
                      </CardTitle>
                    </div>
                    <CardDescription className="text-xs text-slate-600 dark:text-slate-300">
                      Nộp lúc: {formatDate(sub.submittedAt)}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="p-5 pt-0 flex flex-1 flex-col justify-between">
                    <div>
                      <div className="rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/40 p-4">
                        {sub.grade !== null ? (
                          <div className="flex items-baseline justify-between">
                            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                              Điểm số:
                            </span>
                            <div className="flex items-baseline gap-1">
                              <span className="text-2xl font-bold tabular-nums text-blue-600 dark:text-blue-400">
                                {formatScore(sub.grade)}
                              </span>
                              <span className="text-xs text-slate-500">/ {sub.maxScore}</span>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                              Chờ giảng viên chấm điểm
                            </span>
                            <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 text-xs">
                              Đang đợi điểm
                            </Badge>
                          </div>
                        )}
                      </div>

                      {sub.feedback && (
                        <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300 line-clamp-2">
                          <strong>Lời phê:</strong> {sub.feedback}
                        </p>
                      )}
                    </div>

                    <div className="mt-auto pt-4">
                      <Link
                        href="/student/assignments"
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                      >
                        <FileCheck2 className="size-3.5" />
                        <span>Xem chi tiết bài nộp</span>
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal Xem chi tiết bài làm */}
      {reviewItem && (
        <ExamAnswerReviewModal
          attemptId={reviewItem.id}
          examTitle={reviewItem.examTitle}
          attemptNo={reviewItem.attemptNo}
          isOpen={Boolean(reviewItem)}
          onClose={() => setReviewItem(null)}
          onAskTutor={(questionNumber) => {
            const item = reviewItem;
            setReviewItem(null);
            if (item) {
              setTargetQuestionNumber(questionNumber);
              setTutorItem(item);
            }
          }}
        />
      )}

      {/* Drawer Gia sư AI */}
      {tutorItem && (
        <ExamTutorDrawer
          attemptId={tutorItem.id}
          examId={tutorItem.examId}
          examTitle={tutorItem.examTitle}
          attemptNo={tutorItem.attemptNo}
          isOpenControlled={Boolean(tutorItem)}
          onOpenChange={(open) => {
            if (!open) {
              setTutorItem(null);
              setTargetQuestionNumber(null);
            }
          }}
          initialQuestionNumber={targetQuestionNumber}
        />
      )}
    </div>
  );
}
