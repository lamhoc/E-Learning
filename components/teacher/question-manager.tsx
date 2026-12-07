'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  FileQuestion,
  FileUp,
  Filter,
  LibraryBig,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { MathText } from '@/components/ui/math-text';
// Code splitting: cac modal nang chi tai code khi nguoi dung mo (deu duoc render co dieu kien).
const QuestionModal = dynamic(() => import('./question-modal').then((m) => m.QuestionModal), { ssr: false });
const AIGeneratorModal = dynamic(() => import('./ai-generator-modal').then((m) => m.AIGeneratorModal), { ssr: false });
const UploadDocumentModal = dynamic(() => import('./upload-document-modal').then((m) => m.UploadDocumentModal), { ssr: false });
const ExamPreviewModal = dynamic(() => import('./exam-preview-modal').then((m) => m.ExamPreviewModal), { ssr: false });
import { deleteQuestion } from '@/app/teacher/questions/actions';
import type { BankQuestion, SubjectSummary } from '@/lib/question-bank';

type QuestionManagerProps = {
  initialQuestions: BankQuestion[];
  subjects: SubjectSummary[];
};

export function QuestionManager({
  initialQuestions,
  subjects,
}: QuestionManagerProps) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  // Search & Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<'all' | 'multiple_choice' | 'essay'>('all');
  const [filterExplanation, setFilterExplanation] = useState<'all' | 'with' | 'without'>('all');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isAIModalOpen, setIsAIModalOpen] = useState(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [questionToEdit, setQuestionToEdit] = useState<BankQuestion | null>(null);

  // Copy State
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Deletion State
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Filter Logic
  const filteredQuestions = initialQuestions.filter((q) => {
    // Subject filter
    if (selectedSubject !== 'all' && q.subject_id !== selectedSubject) {
      return false;
    }
    // Type filter
    if (selectedType !== 'all' && q.question_type !== selectedType) {
      return false;
    }
    // Explanation filter
    if (filterExplanation === 'with' && !q.explanation?.trim()) {
      return false;
    }
    if (filterExplanation === 'without' && q.explanation?.trim()) {
      return false;
    }
    // Search query filter
    if (searchQuery.trim()) {
      const qText = q.question_text.toLowerCase();
      const subjectName = (q.subject?.name ?? '').toLowerCase();
      const subjectCode = (q.subject?.code ?? '').toLowerCase();
      const term = searchQuery.trim().toLowerCase();
      return (
        qText.includes(term) ||
        subjectName.includes(term) ||
        subjectCode.includes(term)
      );
    }
    return true;
  });

  const totalCount = initialQuestions.length;
  const mcCount = initialQuestions.filter((q) => q.question_type === 'multiple_choice').length;
  const essayCount = initialQuestions.filter((q) => q.question_type === 'essay').length;

  const handleOpenCreate = () => {
    setQuestionToEdit(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (q: BankQuestion) => {
    setQuestionToEdit(q);
    setIsModalOpen(true);
  };

  const handleCopyQuestion = (q: BankQuestion) => {
    let text = `[Câu hỏi]: ${q.question_text}\n`;
    if (q.question_type === 'multiple_choice' && q.options) {
      q.options.forEach((opt) => {
        text += `${opt.option_key}. ${opt.option_text}\n`;
      });
      if (q.answer_key?.correct_option_key) {
        text += `=> Đáp án đúng: ${q.answer_key.correct_option_key}\n`;
      }
    } else if (q.answer_key?.model_answer) {
      text += `=> Đáp án mẫu: ${q.answer_key.model_answer}\n`;
    }
    if (q.explanation) {
      text += `[Giải thích]: ${q.explanation}\n`;
    }
    navigator.clipboard.writeText(text);
    setCopiedId(q.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleDelete = async (questionId: string) => {
    if (!confirm('Bạn có chắc chắn muốn xóa câu hỏi này khỏi ngân hàng không?')) {
      return;
    }

    setDeletingId(questionId);
    setActionError(null);

    const res = await deleteQuestion(questionId);
    setDeletingId(null);

    if (res.status === 'error') {
      setActionError(res.message);
    } else {
      startTransition(() => {
        router.refresh();
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Metrics Row */}
      <div className="grid grid-cols-1 gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4 items-stretch justify-items-stretch w-full min-w-0">
        {/* Metric 1: Tổng câu hỏi */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Tổng câu hỏi
            </span>
            <span className="grid size-9 place-items-center rounded-lg bg-[#154C99]/10 text-[#154C99] dark:bg-[#3B82F6]/20 dark:text-[#60A5FA]">
              <LibraryBig className="size-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {totalCount.toLocaleString('vi-VN')}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Toàn bộ ngân hàng đề</p>
        </div>

        {/* Metric 2: Trắc nghiệm */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Trắc nghiệm
            </span>
            <span className="grid size-9 place-items-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
              <CheckCircle2 className="size-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {mcCount.toLocaleString('vi-VN')}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">4 phương án A-B-C-D</p>
        </div>

        {/* Metric 3: Tự luận */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Tự luận
            </span>
            <span className="grid size-9 place-items-center rounded-lg bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300">
              <FileQuestion className="size-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {essayCount.toLocaleString('vi-VN')}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Có thang điểm & gợi ý</p>
        </div>

        {/* Metric 4: Môn học */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Môn học phụ trách
            </span>
            <span className="grid size-9 place-items-center rounded-lg bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
              <BookOpen className="size-4" />
            </span>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {subjects.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Đã được phân công</p>
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {actionError}
        </div>
      )}

      {/* Action & Filter Toolbar */}
      <Card className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] shadow-xs">
        <CardContent className="p-4 sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400 dark:text-slate-500 pointer-events-none" />
              <Input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm kiếm nội dung câu hỏi, mã môn, tên môn..."
                className="pl-9 bg-white dark:bg-slate-800/80 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-muted-foreground"
              />
            </div>

            {/* Filter Dropdowns & Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto min-w-0">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <Filter className="size-3.5" /> Lọc:
              </div>

              {/* Subject Filter */}
              <select
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
                aria-label="Lọc theo môn học"
                className="h-9 max-w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-1 focus:ring-primary"
              >
                <option value="all">Tất cả môn học ({subjects.length})</option>
                {subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.code} · {sub.name}
                  </option>
                ))}
              </select>

              {/* Explanation Filter */}
              <select
                value={filterExplanation}
                onChange={(e) => setFilterExplanation(e.target.value as 'all' | 'with' | 'without')}
                aria-label="Lọc theo lời giải"
                className="h-9 max-w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/80 px-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-1 focus:ring-primary"
              >
                <option value="all">Mọi lời giải</option>
                <option value="with">Đã có lời giải chi tiết</option>
                <option value="without">Chưa có lời giải</option>
              </select>

              {/* Type Filter */}
              <div className="flex flex-wrap sm:flex-nowrap rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/60 p-0.5 max-w-full">
                <button
                  type="button"
                  onClick={() => setSelectedType('all')}
                  className={`rounded px-2.5 py-1 text-xs font-semibold transition ${
                    selectedType === 'all'
                      ? '!bg-blue-600 !text-white shadow-md shadow-blue-600/30'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Tất cả ({totalCount})
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedType('multiple_choice')}
                  className={`rounded px-2.5 py-1 text-xs font-semibold transition ${
                    selectedType === 'multiple_choice'
                      ? '!bg-blue-600 !text-white shadow-md shadow-blue-600/30'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Trắc nghiệm ({mcCount})
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedType('essay')}
                  className={`rounded px-2.5 py-1 text-xs font-semibold transition ${
                    selectedType === 'essay'
                      ? '!bg-blue-600 !text-white shadow-md shadow-blue-600/30'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Tự luận ({essayCount})
                </button>
              </div>

              {/* Exam Preview Button */}
              <Button
                onClick={() => setIsPreviewOpen(true)}
                variant="outline"
                className="gap-1.5 border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs"
                title="Xem đề thi tổng hợp từ danh sách câu hỏi đã lọc"
              >
                <Eye className="size-4 text-slate-600 dark:text-slate-300" />
                Xem trước đề ({filteredQuestions.length})
              </Button>

              {/* AI Question Generator Button */}
              <Button
                onClick={() => setIsAIModalOpen(true)}
                variant="outline"
                className="gap-1.5 border-primary/30 dark:border-blue-700 bg-white dark:bg-blue-950/40 text-primary dark:text-blue-300 hover:bg-primary/10 dark:hover:bg-blue-900/50 text-xs"
              >
                <Sparkles className="size-4 text-primary dark:text-blue-400" />
                AI Sinh câu hỏi
              </Button>

              {/* Upload Document Button */}
              <Button
                onClick={() => setIsUploadModalOpen(true)}
                variant="outline"
                className="gap-1.5 border-emerald-600 dark:border-emerald-700 bg-white dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/60 text-xs"
              >
                <FileUp className="size-4 text-emerald-700 dark:text-emerald-400" />
                Upload tài liệu (DOCX/PDF)
              </Button>

              {/* Create Question Button */}
              <Button
                onClick={handleOpenCreate}
                className="gap-1.5 bg-[#154C99] hover:bg-[#0F3D8A] text-white shadow-xs dark:bg-[#1E5BBB] dark:hover:bg-[#154C99] text-xs"
              >
                <Plus className="size-4" />
                Thêm câu hỏi
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Questions List */}
      <div className="space-y-3.5">
        <div className="flex items-center justify-between px-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Hiển thị <span className="font-semibold text-slate-900 dark:text-slate-100">{filteredQuestions.length}</span> / {totalCount} câu hỏi
          </p>
          {(searchQuery || selectedSubject !== 'all' || selectedType !== 'all' || filterExplanation !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedSubject('all');
                setSelectedType('all');
                setFilterExplanation('all');
              }}
              className="text-xs text-[#154C99] dark:text-[#60A5FA] hover:underline"
            >
              Đặt lại bộ lọc
            </button>
          )}
        </div>

        {filteredQuestions.length === 0 ? (
          <Card className="border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D]">
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <span className="grid size-12 place-items-center rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500">
                <FileQuestion className="size-6" />
              </span>
              <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
                {totalCount === 0
                  ? 'Chưa có câu hỏi nào trong kho'
                  : 'Không có câu hỏi nào phù hợp'}
              </h3>
              <p className="mt-1.5 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                {totalCount === 0
                  ? 'Bắt đầu xây dựng ngân hàng đề thi bằng cách tạo câu hỏi thủ công hoặc sử dụng AI sinh tự động.'
                  : 'Hãy thử thay đổi từ khóa tìm kiếm hoặc bỏ chọn các bộ lọc môn học/loại câu hỏi.'}
              </p>
              {totalCount === 0 && (
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <Button
                    onClick={() => setIsAIModalOpen(true)}
                    variant="outline"
                    className="gap-2 border-primary/30 dark:border-blue-700 bg-white dark:bg-blue-950/40 text-primary dark:text-blue-300 hover:bg-primary/10 dark:hover:bg-blue-900/50"
                  >
                    <Sparkles className="size-4 text-primary dark:text-blue-400" /> AI sinh câu hỏi tự động
                  </Button>
                  <Button
                    onClick={handleOpenCreate}
                    className="gap-2 bg-[#154C99] hover:bg-[#0F3D8A] text-white shadow-xs dark:bg-[#1E5BBB]"
                  >
                    <Plus className="size-4" /> Tạo câu hỏi thủ công
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        ) : (
          filteredQuestions.map((q, idx) => {
            const isDeleting = deletingId === q.id;
            const isMC = q.question_type === 'multiple_choice';
            const correctKey = q.answer_key?.correct_option_key;

            return (
              <Card
                key={q.id}
                className="overflow-hidden border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111C2D] text-slate-900 dark:text-slate-100 transition hover:border-[#154C99]/40 dark:hover:border-blue-500/40 hover:shadow-xs"
              >
                <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex size-6 items-center justify-center rounded-md bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      #{idx + 1}
                    </span>
                    <Badge variant="outline" className="gap-1 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 font-medium text-slate-700 dark:text-slate-300">
                      <BookOpen className="size-3" />
                      {q.subject?.code} · {q.subject?.name}
                    </Badge>
                    <Badge
                      className={
                        isMC
                          ? 'border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                          : 'border-purple-200 dark:border-purple-800 bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300'
                      }
                    >
                      {isMC ? 'Trắc nghiệm' : 'Tự luận'}
                    </Badge>
                  </div>

                  <div className="flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleCopyQuestion(q)}
                      className="h-8 gap-1 px-2.5 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      title="Sao chép nội dung câu hỏi và đáp án"
                    >
                      {copiedId === q.id ? (
                        <>
                          <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span className="text-emerald-600 dark:text-emerald-400">Đã chép</span>
                        </>
                      ) : (
                        <>
                          <Copy className="size-3.5" />
                          Chép
                        </>
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleOpenEdit(q)}
                      className="h-8 gap-1 px-2.5 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    >
                      <Pencil className="size-3.5" />
                      Sửa
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={isDeleting}
                      onClick={() => handleDelete(q.id)}
                      className="h-8 gap-1 px-2.5 text-xs text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
                    >
                      {isDeleting ? (
                        <LoaderCircle className="size-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="size-3.5" />
                      )}
                      Xóa
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3.5 pt-0">
                  {/* Question Text */}
                  <MathText
                    content={q.question_text}
                    className="text-sm font-medium leading-relaxed text-slate-900 dark:text-slate-100 whitespace-pre-line"
                  />

                  {/* Multiple Choice Options List */}
                  {isMC && q.options && q.options.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full min-w-0 items-stretch">
                      {q.options.map((opt) => {
                        const isCorrect = opt.option_key === correctKey;
                        return (
                          <div
                            key={opt.option_key}
                            className={`flex h-full w-full min-w-0 items-start gap-2.5 rounded-lg border p-2.5 text-xs transition break-words ${
                              isCorrect
                                ? 'border-[#246348] dark:border-emerald-700 bg-[#eef6f1] dark:bg-emerald-950/50 text-[#1b4e38] dark:text-emerald-200'
                                : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            <span
                              className={`flex size-5 shrink-0 items-center justify-center rounded-full font-bold ${
                                isCorrect
                                  ? 'bg-[#246348] dark:bg-emerald-600 text-white'
                                  : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {opt.option_key}
                            </span>
                            <MathText
                              content={opt.option_text}
                              className="min-w-0 flex-1 leading-relaxed"
                            />
                            {isCorrect && (
                              <Badge
                                variant="outline"
                                className="shrink-0 border-[#246348]/40 dark:border-emerald-600 bg-white dark:bg-emerald-900/60 text-[10px] text-[#246348] dark:text-emerald-200"
                              >
                                Đáp án đúng
                              </Badge>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Essay Model Answer & Rubric */}
                  {!isMC && q.answer_key && (
                    <div className="space-y-2 rounded-lg border border-purple-200 dark:border-purple-900/50 bg-purple-50/40 dark:bg-purple-950/30 p-3 text-xs">
                      {q.answer_key.model_answer && (
                        <div>
                          <span className="font-semibold text-purple-900 dark:text-purple-300">
                            Đáp án tham khảo:
                          </span>{' '}
                          <MathText
                            content={q.answer_key.model_answer}
                            className="mt-1 text-purple-950 dark:text-purple-200 whitespace-pre-line"
                          />
                        </div>
                      )}
                      {q.answer_key.grading_rubric && (
                        <div>
                          <span className="font-semibold text-purple-900 dark:text-purple-300">
                            Thang điểm / Hướng dẫn chấm:
                          </span>{' '}
                          <MathText
                            content={q.answer_key.grading_rubric}
                            className="mt-1 text-purple-950 dark:text-purple-200 whitespace-pre-line"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {/* Explanation Note */}
                  {q.explanation && (
                    <div className="flex items-start gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-2.5 text-xs text-slate-600 dark:text-slate-400">
                      <Sparkles className="mt-0.5 size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <div className="min-w-0 flex-1">
                        <span className="font-semibold text-slate-900 dark:text-slate-200">
                          Giải thích chi tiết:
                        </span>{' '}
                        <MathText content={q.explanation} className="mt-0.5 text-slate-700 dark:text-slate-300 whitespace-pre-line" />
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      {/* Modal for Creating or Editing Question Manually */}
      {isModalOpen && (
        <QuestionModal
          key={questionToEdit?.id ?? 'new'}
          isOpen={isModalOpen}
          onClose={() => {
            setIsModalOpen(false);
            setQuestionToEdit(null);
            startTransition(() => {
              router.refresh();
            });
          }}
          subjects={subjects}
          questionToEdit={questionToEdit}
        />
      )}

      {/* Modal for AI Question Generation */}
      {isAIModalOpen && (
        <AIGeneratorModal
          isOpen={isAIModalOpen}
          onClose={() => setIsAIModalOpen(false)}
          subjects={subjects}
          onSuccess={() => {
            startTransition(() => {
              router.refresh();
            });
          }}
        />
      )}

      {/* Modal for Document Upload (DOCX/PDF) */}
      {isUploadModalOpen && (
        <UploadDocumentModal
          isOpen={isUploadModalOpen}
          onClose={() => setIsUploadModalOpen(false)}
          subjects={subjects}
          onSuccess={() => {
            startTransition(() => {
              router.refresh();
            });
          }}
        />
      )}

      {/* Modal for Exam Preview */}
      {isPreviewOpen && (
        <ExamPreviewModal
          isOpen={isPreviewOpen}
          onClose={() => setIsPreviewOpen(false)}
          questions={filteredQuestions}
          subjectName={
            selectedSubject === 'all'
              ? 'Tất cả môn phụ trách'
              : subjects.find((s) => s.id === selectedSubject)?.name
          }
        />
      )}
    </div>
  );
}
