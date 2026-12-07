'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  FileQuestion,
  FileText,
  HelpCircle,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Sparkles,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MathText } from '@/components/ui/math-text';
import {
  generateAIQuestionsAction,
  saveAIQuestionsBatchAction,
} from '@/app/teacher/questions/ai-actions';
import type { SubjectSummary } from '@/lib/question-bank';
import type { AIDifficulty, GeneratedQuestionDraft } from '@/lib/ai-question-generator';
import {
  getSubjectTopicSuggestions,
  isPresetTopicSuggestion,
} from '@/lib/subject-topic-suggestions';

type AIGeneratorModalProps = {
  isOpen: boolean;
  onClose: () => void;
  subjects: SubjectSummary[];
  onSuccess: () => void;
};

const LOADING_STAGES = [
  'Đang kết nối tới cổng AI thông minh (Gemini & Groq)...',
  'Đang phân tích chủ đề và soạn thảo câu hỏi chuẩn KaTeX...',
  'Đang biên soạn các phương án nhiễu & đáp án tối ưu...',
  'Đang kiểm tra tính nhất quán và chuẩn hóa dữ liệu...',
];

export function AIGeneratorModal({
  isOpen,
  onClose,
  subjects,
  onSuccess,
}: AIGeneratorModalProps) {
  const [step, setStep] = useState<'config' | 'review'>('config');

  // Form State
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(subjects[0]?.id ?? '');
  const [topic, setTopic] = useState('');
  const [questionType, setQuestionType] = useState<'multiple_choice' | 'essay'>('multiple_choice');
  const [difficulty, setDifficulty] = useState<AIDifficulty>('medium');
  const [count, setCount] = useState<number>(3);
  const [additionalNote, setAdditionalNote] = useState('');

  // Tìm môn học đang được chọn và sinh danh sách gợi ý chủ đề động
  const currentSubject = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId) ?? subjects[0],
    [subjects, selectedSubjectId]
  );

  const topicSuggestions = useMemo(
    () => getSubjectTopicSuggestions(currentSubject),
    [currentSubject]
  );

  // Tự động gán gợi ý đầu tiên khi mở Modal nếu chưa có chủ đề
  useEffect(() => {
    if (isOpen && !topic && topicSuggestions.length > 0) {
      setTopic(topicSuggestions[0]);
    }
  }, [isOpen, topicSuggestions]);

  // Xử lý khi thay đổi môn học mục tiêu: cập nhật gợi ý và tự động chuyển chủ đề phù hợp
  const handleSubjectChange = (newSubjectId: string) => {
    setSelectedSubjectId(newSubjectId);
    const targetSub = subjects.find((s) => s.id === newSubjectId);
    const newSuggestions = getSubjectTopicSuggestions(targetSub);

    if (!topic.trim() || isPresetTopicSuggestion(topic)) {
      if (newSuggestions.length > 0) {
        setTopic(newSuggestions[0]);
      }
    }
  };

  // Generation & Review State
  const [isGenerating, setIsGenerating] = useState(false);
  const [loadingStageIdx, setLoadingStageIdx] = useState(0);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [generatedDrafts, setGeneratedDrafts] = useState<GeneratedQuestionDraft[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Inline Edit State for Draft Questions
  const [editingTempId, setEditingTempId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<GeneratedQuestionDraft | null>(null);

  // Saving State
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  // Dynamic progress stage simulation
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isGenerating) {
      setLoadingStageIdx(0);
      interval = setInterval(() => {
        setLoadingStageIdx((prev) => (prev < LOADING_STAGES.length - 1 ? prev + 1 : prev));
      }, 1600);
    }
    return () => clearInterval(interval);
  }, [isGenerating]);

  if (!isOpen) return null;

  const executeGenerate = async (switchToReview: boolean) => {
    if (!topic.trim() || isGenerating) return;

    setIsGenerating(true);
    setGenerateError(null);

    try {
      const res = await generateAIQuestionsAction({
        subjectId: selectedSubjectId,
        topic,
        questionType,
        difficulty,
        count,
        additionalNote,
      });

      if (res.status === 'error' || !res.questions || res.questions.length === 0) {
        setGenerateError(
          (res.message || 'Không thể sinh câu hỏi. Vui lòng thử lại.').replace(/\.{2,}/g, '.'),
        );
      } else {
        setGeneratedDrafts(res.questions);
        // Select all by default
        setSelectedIds(new Set(res.questions.map((q) => q.tempId)));
        if (switchToReview) {
          setStep('review');
        }
      }
    } catch (err) {
      setGenerateError(
        err instanceof Error
          ? err.message
          : 'Mất kết nối hoặc quá thời gian khi sinh câu hỏi AI. Vui lòng thử lại.',
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleStartGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeGenerate(true);
  };

  const handleRegenerate = async () => {
    await executeGenerate(step === 'config');
  };

  const handleToggleSelect = (tempId: string) => {
    const next = new Set(selectedIds);
    if (next.has(tempId)) {
      next.delete(tempId);
    } else {
      next.add(tempId);
    }
    setSelectedIds(next);
  };

  const handleToggleSelectAll = () => {
    if (selectedIds.size === generatedDrafts.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(generatedDrafts.map((q) => q.tempId)));
    }
  };

  // Draft Edit Handlers
  const handleStartEdit = (draft: GeneratedQuestionDraft) => {
    setEditingTempId(draft.tempId);
    setEditForm({ ...draft });
  };

  const handleCancelEdit = () => {
    setEditingTempId(null);
    setEditForm(null);
  };

  const handleSaveEdit = () => {
    if (!editForm || !editingTempId) return;

    setGeneratedDrafts((prev) =>
      prev.map((item) => (item.tempId === editingTempId ? { ...editForm } : item)),
    );
    setEditingTempId(null);
    setEditForm(null);
  };

  const handleDeleteDraft = (tempId: string) => {
    setGeneratedDrafts((prev) => prev.filter((item) => item.tempId !== tempId));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(tempId);
      return next;
    });
    if (editingTempId === tempId) {
      handleCancelEdit();
    }
  };

  const handleSaveApproved = async () => {
    const approvedQuestions = generatedDrafts.filter((q) => selectedIds.has(q.tempId));
    if (approvedQuestions.length === 0 || isSaving) return;

    setIsSaving(true);
    setGenerateError(null);
    try {
      const res = await saveAIQuestionsBatchAction(selectedSubjectId, approvedQuestions);

      if (res.status === 'error') {
        setGenerateError(res.message);
      } else {
        setSaveSuccessMsg(res.message);
        setTimeout(() => {
          onSuccess();
          onClose();
          // Reset state
          setStep('config');
          setSaveSuccessMsg(null);
          setGeneratedDrafts([]);
        }, 1200);
      }
    } catch (err) {
      setGenerateError(
        err instanceof Error ? err.message : 'Lỗi kết nối khi lưu câu hỏi. Vui lòng thử lại.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-xs animate-in fade-in">
      <div className="relative flex max-h-[90dvh] w-[calc(100vw-1.5rem)] sm:w-[95vw] max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-border/80 bg-muted/30 px-4 py-3 sm:px-6 sm:py-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#0A275C] to-[#154C99] text-[#FACC15] shadow-xs">
              <Sparkles className="size-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-lg font-bold text-foreground truncate">
                AI Sinh câu hỏi thông minh (Gemini & Groq)
              </h2>
              <p className="text-xs text-muted-foreground line-clamp-2">
                Tạo nhanh bộ câu hỏi khảo thí chuẩn xác bám sát 100% nội dung bài giảng và công thức KaTeX.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            type="button"
            aria-label="Đóng"
            disabled={isGenerating || isSaving}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40 shrink-0"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {saveSuccessMsg ? (
            <div className="flex flex-col items-center justify-center py-12 text-center animate-in zoom-in-95">
              <span className="grid size-14 place-items-center rounded-full bg-emerald-100 text-emerald-700">
                <Check className="size-7 stroke-[3]" />
              </span>
              <h3 className="mt-4 text-lg font-bold text-foreground">Thành công!</h3>
              <p className="mt-1 text-sm text-muted-foreground">{saveSuccessMsg}</p>
            </div>
          ) : step === 'config' ? (
            /* STEP 1: CONFIGURATION */
            <form onSubmit={handleStartGenerate} className="space-y-4">
              {generateError && (
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 size-4 shrink-0" />
                    <span className="leading-relaxed">{generateError}</span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={isGenerating || !topic.trim()}
                    onClick={handleRegenerate}
                    className="h-7 shrink-0 gap-1.5 rounded-md bg-destructive px-2.5 text-xs font-semibold text-white hover:bg-destructive/90 cursor-pointer"
                  >
                    {isGenerating ? (
                      <LoaderCircle className="size-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="size-3.5" />
                    )}
                    <span>{isGenerating ? 'Đang thử lại...' : 'Thử sinh lại ngay'}</span>
                  </Button>
                </div>
              )}

              {/* Subject & Question Type */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ai-subject">Môn học áp dụng</Label>
                  <select
                    id="ai-subject"
                    value={selectedSubjectId}
                    onChange={(e) => handleSubjectChange(e.target.value)}
                    required
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                  >
                    {subjects.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.code} · {sub.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ai-type">Loại câu hỏi</Label>
                  <select
                    id="ai-type"
                    value={questionType}
                    onChange={(e) => setQuestionType(e.target.value as 'multiple_choice' | 'essay')}
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                  >
                    <option value="multiple_choice">Trắc nghiệm (4 lựa chọn A-B-C-D)</option>
                    <option value="essay">Tự luận / Tự giải</option>
                  </select>
                </div>
              </div>

              {/* Topic / Knowledge Domain */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="ai-topic">
                    Chủ đề / Bài học / Nội dung kiến thức <span className="text-destructive">*</span>
                  </Label>
                  <span className="text-[11px] text-muted-foreground">
                    Hỗ trợ nhập tự do & dán bài giảng
                  </span>
                </div>
                <textarea
                  id="ai-topic"
                  rows={3}
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  required
                  placeholder="Ví dụ: Phương pháp tọa độ trong mặt phẳng Oxy và không gian Oxyz, hoặc dán nguyên đoạn văn bản bài giảng, định nghĩa lý thuyết, đoạn code để AI đọc và tạo câu hỏi trực tiếp..."
                  className="w-full rounded-md border border-input bg-background p-2.5 text-xs sm:text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-primary/40 resize-y min-h-[72px]"
                />
                
                {/* Gợi ý chủ đề nhanh đồng bộ theo môn học */}
                <div className="pt-1">
                  <div className="flex items-center justify-between pb-1">
                    <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Gợi ý nhanh theo môn{' '}
                      <span className="text-blue-600 dark:text-blue-400 font-bold">
                        {currentSubject?.name || 'mục tiêu'}
                      </span>
                      :
                    </p>
                    <span className="text-[10px] text-muted-foreground">
                      Nhấp để áp dụng ngay
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {topicSuggestions.map((sug) => {
                      const isActive = topic.trim() === sug.trim();
                      return (
                        <button
                          key={sug}
                          type="button"
                          onClick={() => setTopic(sug)}
                          className={`rounded-full px-2.5 py-1 text-[11px] transition-all cursor-pointer ${
                            isActive
                              ? 'bg-blue-600/20 text-blue-700 dark:text-blue-300 border border-blue-500 font-semibold ring-1 ring-blue-500/40 shadow-xs'
                              : 'bg-slate-100 hover:bg-blue-50 text-slate-700 dark:bg-[#162235] dark:hover:bg-[#1E2F48] dark:text-slate-200 border border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {isActive && <span className="mr-1 text-blue-600 dark:text-blue-400 font-bold">✓</span>}
                          {sug}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <p className="text-[11px] text-muted-foreground pt-0.5">
                  💡 Bạn có thể bấm chọn gợi ý nhanh bên trên, HOẶC gõ chủ đề bất kỳ, HOẶC dán nguyên đoạn văn bản bài giảng/tài liệu để AI bám sát 100% nội dung đó.
                </p>
              </div>

              {/* Difficulty & Quantity */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ai-difficulty">Mức độ nhận thức</Label>
                  <select
                    id="ai-difficulty"
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as AIDifficulty)}
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                  >
                    <option value="easy">Nhận biết (Lý thuyết / 1 bước cơ bản)</option>
                    <option value="medium">Thông hiểu (Áp dụng công thức chuẩn)</option>
                    <option value="hard">Vận dụng (Bài toán logic nhiều bước)</option>
                    <option value="expert">Vận dụng cao (Phân loại học sinh giỏi)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ai-count">Số lượng câu hỏi cần sinh</Label>
                  <div className="flex gap-2">
                    {[1, 3, 5, 10].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setCount(num)}
                        className={`flex-1 rounded-md border py-2 text-xs font-semibold transition ${
                          count === num
                            ? 'border-primary bg-primary text-white shadow-xs'
                            : 'border-input bg-background text-foreground hover:bg-muted'
                        }`}
                      >
                        {num} câu
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Custom Instructions (Optional) */}
              <div className="space-y-1.5">
                <Label htmlFor="ai-note">Yêu cầu bổ sung (tùy chọn)</Label>
                <textarea
                  id="ai-note"
                  rows={2}
                  value={additionalNote}
                  onChange={(e) => setAdditionalNote(e.target.value)}
                  placeholder="Ví dụ: Cho số liệu nguyên dễ tính, không dùng số thập phân quá dài..."
                  className="w-full rounded-md border border-input bg-background p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>

              {/* Visual Loading State */}
              {isGenerating && (
                <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                  <div className="flex items-center gap-3">
                    <LoaderCircle className="size-5 animate-spin text-emerald-700" />
                    <div>
                      <p className="text-xs font-bold text-emerald-900">
                        {LOADING_STAGES[loadingStageIdx]}
                      </p>
                      <p className="text-[11px] text-emerald-700">
                        Bước {loadingStageIdx + 1} / {LOADING_STAGES.length}
                      </p>
                    </div>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-emerald-200/80">
                    <div
                      className="h-full bg-emerald-600 transition-all duration-500 ease-out"
                      style={{
                        width: `${((loadingStageIdx + 1) / LOADING_STAGES.length) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              <div className="pt-2">
                <Button
                  type="submit"
                  disabled={isGenerating || !topic.trim()}
                  className="h-11 w-full gap-2 bg-primary text-white hover:bg-primary/90 shadow-sm"
                >
                  {isGenerating ? (
                    <>
                      <LoaderCircle className="size-4 animate-spin text-[#FACC15]" />
                      <span>Đang tạo {count} câu hỏi...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="size-4 text-[#FACC15]" />
                      <span>Bắt đầu sinh {count} câu hỏi với AI</span>
                    </>
                  )}
                </Button>
              </div>
            </form>
          ) : (
            /* STEP 2: REVIEW, INLINE EDIT & APPROVAL */
            <div className="space-y-5">
              {generateError && (
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 size-4 shrink-0" />
                    <span className="leading-relaxed">{generateError}</span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={isGenerating || !topic.trim()}
                    onClick={handleRegenerate}
                    className="h-7 shrink-0 gap-1.5 rounded-md bg-destructive px-2.5 text-xs font-semibold text-white hover:bg-destructive/90 cursor-pointer"
                  >
                    {isGenerating ? (
                      <LoaderCircle className="size-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="size-3.5" />
                    )}
                    <span>{isGenerating ? 'Đang thử lại...' : 'Thử sinh lại ngay'}</span>
                  </Button>
                </div>
              )}

              {/* Review Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/30 p-3.5">
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      handleCancelEdit();
                      setStep('config');
                    }}
                    disabled={isSaving}
                    className="h-8 gap-1 text-xs"
                  >
                    <ArrowLeft className="size-3.5" /> Sửa cấu hình
                  </Button>
                  <div className="text-xs text-muted-foreground">
                    Môn: <strong className="text-foreground">{currentSubject?.name}</strong> · Chủ đề:{' '}
                    <strong className="text-foreground line-clamp-1 max-w-[200px] sm:max-w-[320px]" title={topic}>{topic}</strong>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isGenerating || isSaving}
                    onClick={handleRegenerate}
                    className="h-8 gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700 hover:bg-blue-100/50 cursor-pointer"
                  >
                    {isGenerating ? (
                      <>
                        <LoaderCircle className="size-3 animate-spin text-blue-600" />
                        <span>Đang sinh...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="size-3 text-blue-600" />
                        <span>Sinh lại bộ khác</span>
                      </>
                    )}
                  </Button>

                  <button
                    type="button"
                    onClick={handleToggleSelectAll}
                    className="text-xs font-medium text-primary hover:underline px-2"
                  >
                    {selectedIds.size === generatedDrafts.length
                      ? 'Bỏ chọn'
                      : 'Chọn tất cả'}
                  </button>
                  <span className="text-xs font-semibold text-foreground">
                    {selectedIds.size}/{generatedDrafts.length} câu
                  </span>
                </div>
              </div>

              {/* Draft Questions List */}
              <div className="space-y-3.5 max-h-[50vh] overflow-y-auto pr-1">
                {generatedDrafts.length === 0 ? (
                  <div className="rounded-xl border border-dashed p-8 text-center text-xs text-muted-foreground">
                    Không còn câu hỏi nào trong danh sách. Hãy quay lại bước trước để sinh mới.
                  </div>
                ) : (
                  generatedDrafts.map((draft, idx) => {
                    const isSelected = selectedIds.has(draft.tempId);
                    const isMC = draft.question_type === 'multiple_choice';
                    const isEditing = editingTempId === draft.tempId;

                    return (
                      <div
                        key={draft.tempId}
                        className={`relative rounded-xl border p-4 transition ${
                          isSelected
                            ? 'border-[#246348] dark:border-emerald-500 bg-white dark:bg-[#111C2D] ring-1 ring-[#246348]/25'
                            : 'border-border/60 bg-muted/20 opacity-60 hover:opacity-100'
                        }`}
                      >
                        {/* Header: Select Checkbox & Badges & Action Buttons */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
                          <label className="flex cursor-pointer items-center gap-2.5 select-none">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleSelect(draft.tempId)}
                              className="size-4 rounded border-border text-[#246348] focus:ring-[#246348]"
                            />
                            <span className="text-xs font-bold text-foreground">
                              Câu hỏi #{idx + 1}
                            </span>
                          </label>

                          <div className="flex items-center gap-2">
                            <Badge
                              className={
                                isMC
                                  ? 'border-blue-200 bg-blue-50 text-blue-700'
                                  : 'border-purple-200 bg-purple-50 text-purple-700'
                              }
                            >
                              {isMC ? 'Trắc nghiệm' : 'Tự luận'}
                            </Badge>

                            {!isEditing ? (
                              <>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleStartEdit(draft)}
                                  className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                                >
                                  <Pencil className="size-3" /> Sửa
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleDeleteDraft(draft.tempId)}
                                  className="h-7 gap-1 px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                                >
                                  <Trash2 className="size-3" /> Xóa
                                </Button>
                              </>
                            ) : null}
                          </div>
                        </div>

                        {/* If in INLINE EDITING MODE */}
                        {isEditing && editForm ? (
                          <div className="mt-3 space-y-3.5 rounded-lg border border-amber-200 bg-amber-50/40 p-3.5 animate-in fade-in">
                            <div className="space-y-1">
                              <Label className="text-xs font-bold text-amber-950">
                                Nội dung câu hỏi (hỗ trợ KaTeX $...$)
                              </Label>
                              <textarea
                                rows={3}
                                value={editForm.question_text}
                                onChange={(e) =>
                                  setEditForm({ ...editForm, question_text: e.target.value })
                                }
                                className="w-full rounded-md border border-input dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                              />
                            </div>

                            {/* Multiple Choice Options Edit */}
                            {isMC && (
                              <div className="space-y-2">
                                <Label className="text-xs font-bold text-amber-950">
                                  Các phương án và chọn đáp án đúng:
                                </Label>
                                <div className="grid gap-2 sm:grid-cols-2">
                                  {(['A', 'B', 'C', 'D'] as const).map((key) => {
                                    const fieldName = `option_${key.toLowerCase()}` as
                                      | 'option_a'
                                      | 'option_b'
                                      | 'option_c'
                                      | 'option_d';
                                    const isCorrect = editForm.correct_option === key;

                                    return (
                                      <div
                                        key={key}
                                        className={`flex items-center gap-2 rounded-md border p-2 ${
                                          isCorrect
                                            ? 'border-emerald-500 bg-emerald-50'
                                            : 'border-border dark:border-slate-800 bg-white dark:bg-[#111C2D]'
                                        }`}
                                      >
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setEditForm({ ...editForm, correct_option: key })
                                          }
                                          className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold transition ${
                                            isCorrect
                                              ? 'bg-emerald-600 text-white ring-2 ring-emerald-300'
                                              : 'bg-muted text-muted-foreground hover:bg-slate-200'
                                          }`}
                                          title={`Chọn phương án ${key} là đáp án đúng`}
                                        >
                                          {key}
                                        </button>
                                        <input
                                          type="text"
                                          value={editForm[fieldName] ?? ''}
                                          onChange={(e) =>
                                            setEditForm({
                                              ...editForm,
                                              [fieldName]: e.target.value,
                                            })
                                          }
                                          className="h-7 min-w-0 flex-1 rounded border border-input bg-transparent px-2 text-xs text-foreground focus:outline-none"
                                          placeholder={`Nội dung phương án ${key}...`}
                                        />
                                        {isCorrect && (
                                          <span className="shrink-0 text-[10px] font-semibold text-emerald-700">
                                            Đáp án đúng
                                          </span>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {/* Essay Edit */}
                            {!isMC && (
                              <div className="grid gap-3 sm:grid-cols-2">
                                <div className="space-y-1">
                                  <Label className="text-xs font-bold text-amber-950">
                                    Đáp án mẫu:
                                  </Label>
                                  <textarea
                                    rows={2}
                                    value={editForm.model_answer ?? ''}
                                    onChange={(e) =>
                                      setEditForm({ ...editForm, model_answer: e.target.value })
                                    }
                                    className="w-full rounded-md border border-input dark:border-slate-700 bg-white dark:bg-slate-900 p-2 text-xs text-foreground focus:outline-none"
                                  />
                                </div>
                                <div className="space-y-1">
                                  <Label className="text-xs font-bold text-amber-950">
                                    Thang điểm / Hướng dẫn chấm:
                                  </Label>
                                  <textarea
                                    rows={2}
                                    value={editForm.grading_rubric ?? ''}
                                    onChange={(e) =>
                                      setEditForm({ ...editForm, grading_rubric: e.target.value })
                                    }
                                    className="w-full rounded-md border border-input dark:border-slate-700 bg-white dark:bg-slate-900 p-2 text-xs text-foreground focus:outline-none"
                                  />
                                </div>
                              </div>
                            )}

                            {/* Explanation Edit */}
                            <div className="space-y-1">
                              <Label className="text-xs font-bold text-amber-950">
                                Lời giải thích chi tiết:
                              </Label>
                              <textarea
                                rows={2}
                                value={editForm.explanation ?? ''}
                                onChange={(e) =>
                                  setEditForm({ ...editForm, explanation: e.target.value })
                                }
                                className="w-full rounded-md border border-input dark:border-slate-700 bg-white dark:bg-slate-900 p-2 text-xs text-foreground focus:outline-none"
                              />
                            </div>

                            {/* Edit Action Buttons */}
                            <div className="flex items-center justify-end gap-2 pt-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={handleCancelEdit}
                                className="h-8 text-xs"
                              >
                                Hủy bỏ
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                onClick={handleSaveEdit}
                                className="h-8 gap-1.5 bg-primary text-white hover:bg-primary/90"
                              >
                                <Check className="size-3.5" /> Lưu thay đổi
                              </Button>
                            </div>
                          </div>
                        ) : (
                          /* VIEW MODE (PREVIEW) */
                          <>
                            {/* Question Text */}
                            <MathText
                              content={draft.question_text}
                              className="text-sm font-medium leading-relaxed text-foreground whitespace-pre-line"
                            />

                            {/* Multiple Choice Options */}
                            {isMC && (
                              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                                {(
                                  [
                                    { key: 'A', text: draft.option_a },
                                    { key: 'B', text: draft.option_b },
                                    { key: 'C', text: draft.option_c },
                                    { key: 'D', text: draft.option_d },
                                  ] as const
                                ).map((opt) => {
                                  const isCorrect = draft.correct_option === opt.key;
                                  return (
                                    <div
                                      key={opt.key}
                                      className={`flex items-start gap-2 rounded-lg border p-2 text-xs ${
                                        isCorrect
                                          ? 'border-[#246348] bg-[#eef6f1] text-[#1b4e38]'
                                          : 'border-border/70 bg-card text-foreground'
                                      }`}
                                    >
                                      <span
                                        className={`flex size-5 shrink-0 items-center justify-center rounded-full font-bold ${
                                          isCorrect
                                            ? 'bg-[#246348] text-white'
                                            : 'bg-muted text-muted-foreground'
                                        }`}
                                      >
                                        {opt.key}
                                      </span>
                                      <MathText
                                        content={opt.text}
                                        className="min-w-0 flex-1 leading-relaxed"
                                      />
                                      {isCorrect && (
                                        <span className="text-[10px] font-semibold text-[#246348]">
                                          (Đáp án đúng)
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {/* Essay Fields */}
                            {!isMC && (
                              <div className="mt-3 space-y-2 rounded-lg border border-purple-200 dark:border-purple-900/60 bg-purple-50/40 dark:bg-purple-950/20 p-3 text-xs">
                                {draft.model_answer && (
                                  <div>
                                    <strong className="inline-flex items-center gap-1.5 text-purple-900 dark:text-purple-300 font-semibold">
                                      <FileText className="size-3.5 shrink-0" />
                                      <span>Đáp án mẫu:</span>
                                    </strong>
                                    <div className="mt-1 text-purple-950 dark:text-purple-200 leading-relaxed whitespace-pre-line">
                                      <MathText content={draft.model_answer} className="whitespace-pre-line" />
                                    </div>
                                  </div>
                                )}
                                {draft.grading_rubric && (
                                  <div className="pt-1 border-t border-purple-100 dark:border-purple-900/40">
                                    <strong className="inline-flex items-center gap-1.5 text-purple-900 dark:text-purple-300 font-semibold">
                                      <Target className="size-3.5 shrink-0" />
                                      <span>Thang điểm & Rubric:</span>
                                    </strong>
                                    <div className="mt-1 text-purple-950 dark:text-purple-200 leading-relaxed whitespace-pre-line">
                                      <MathText content={draft.grading_rubric} className="whitespace-pre-line" />
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Explanation */}
                            {draft.explanation && (
                              <div className="mt-2.5 rounded-lg bg-muted/40 p-2 text-xs text-muted-foreground whitespace-pre-line">
                                <strong className="text-foreground">Giải thích:</strong>{' '}
                                <MathText content={draft.explanation} className="mt-0.5 whitespace-pre-line" />
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 border-t border-border/80 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={onClose}
                  disabled={isSaving}
                >
                  Hủy bỏ
                </Button>
                <Button
                  type="button"
                  onClick={handleSaveApproved}
                  disabled={isSaving || selectedIds.size === 0}
                  className="gap-2 bg-primary text-white hover:bg-primary/90"
                >
                  {isSaving ? (
                    <LoaderCircle className="size-4 animate-spin text-[#FACC15]" />
                  ) : (
                    <CheckCircle2 className="size-4 text-[#FACC15]" />
                  )}
                  {isSaving
                    ? 'Đang lưu vào ngân hàng...'
                    : `Lưu ${selectedIds.size} câu đã chọn vào ngân hàng`}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
