import 'server-only';

import { randomUUID } from 'node:crypto';
import { In } from 'typeorm';
import { getDataSource, getRepo } from '@/lib/db/data-source';
import {
  AttemptResultSchema,
  ExamAnswerKeySchema,
  ExamAttemptSchema,
  ExamQuestionSchema,
  ExamSchema,
  NotificationSchema,
  StudentAnswerGradeSchema,
  StudentAnswerSchema,
} from '@/lib/db/entities';
import { checkEssayAnswerMatch, isAutoGradeEssay } from '@/lib/exam-auto-grade';

export type PendingAnswerMap = Record<
  string,
  {
    selected_option?: 'A' | 'B' | 'C' | 'D' | null;
    answer_text?: string | null;
  }
>;

export type FinalizeAttemptResult = {
  status: 'success' | 'error';
  message: string;
  totalScore?: number;
  isFullyGraded?: boolean;
  alreadySubmitted?: boolean;
};

const VALID_OPTIONS = new Set(['A', 'B', 'C', 'D']);
const NETWORK_GRACE_MS = 60_000;

function normalizeOption(opt: string | null | undefined): 'A' | 'B' | 'C' | 'D' | null {
  if (!opt) return null;
  const upper = String(opt).trim().toUpperCase();
  return VALID_OPTIONS.has(upper) ? (upper as 'A' | 'B' | 'C' | 'D') : null;
}

/**
 * Chốt nộp bài, lưu đầy đủ student_answers (tạo dòng rỗng cho câu bỏ trống để không vi phạm FK_sag_answer),
 * lưu student_answer_grades, cập nhật exam_attempts và tạo attempt_results (kể cả khi tổng điểm = 0).
 * Hàm có tính idempotent: nếu lượt đã nộp rồi sẽ tự vá attempt_results còn thiếu và trả thành công.
 */
export async function finalizeExamAttempt(params: {
  attemptId: string;
  examId: string;
  studentId: string;
  pendingAnswers?: PendingAnswerMap;
  createNotification?: boolean;
  useEndsAtAsSubmittedAt?: boolean;
}): Promise<FinalizeAttemptResult> {
  const {
    attemptId,
    examId,
    studentId,
    pendingAnswers,
    createNotification = true,
    useEndsAtAsSubmittedAt = false,
  } = params;

  const [attemptRepo, examRepo, questionRepo, keyRepo, answerRepo, resultRepo, gradeRepo] =
    await Promise.all([
      getRepo(ExamAttemptSchema),
      getRepo(ExamSchema),
      getRepo(ExamQuestionSchema),
      getRepo(ExamAnswerKeySchema),
      getRepo(StudentAnswerSchema),
      getRepo(AttemptResultSchema),
      getRepo(StudentAnswerGradeSchema),
    ]);

  const [attemptRecord, examObj] = await Promise.all([
    attemptRepo.findOne({ where: { id: attemptId, exam_id: examId, student_id: studentId } }),
    examRepo.findOne({ where: { id: examId } }),
  ]);

  if (!attemptRecord) {
    return { status: 'error', message: 'Không tìm thấy lượt làm bài thi tương ứng.' };
  }

  if (attemptRecord.status === 'voided') {
    return { status: 'error', message: 'Lượt thi này đã bị hủy và không thể nộp bài.' };
  }

  const nowIso = new Date().toISOString();

  // Idempotent: nếu lượt thi đã được nộp trước đó (VD bấm đúp hoặc auto-submit trùng)
  if (attemptRecord.status === 'completed' || attemptRecord.status === 'pending_grading') {
    const existingResult = await resultRepo.findOne({ where: { attempt_id: attemptId } });
    const isCompleted = attemptRecord.status === 'completed';

    if (!attemptRecord.submitted_at) {
      await attemptRepo.update(
        { id: attemptId },
        { submitted_at: attemptRecord.ends_at || nowIso },
      );
    }

    let resolvedScore =
      existingResult && existingResult.total_score !== null && Number.isFinite(Number(existingResult.total_score))
        ? Math.round(Number(existingResult.total_score) * 100) / 100
        : undefined;

    // Tự phục hồi bản ghi attempt_results nếu lượt đã completed nhưng bị thiếu dòng kết quả
    if (isCompleted && !existingResult) {
      const existingGrades = await gradeRepo.find({ where: { attempt_id: attemptId } });
      const sumScore =
        Math.round(
          existingGrades.reduce((sum, g) => sum + (Number(g.awarded_points) || 0), 0) * 100,
        ) / 100;
      await resultRepo.save({
        attempt_id: attemptId,
        total_score: sumScore,
        released_at: attemptRecord.submitted_at || nowIso,
        graded_by: null,
        updated_at: nowIso,
      });
      resolvedScore = sumScore;
    }

    return {
      status: 'success',
      message: isCompleted
        ? `Bài thi đã được nộp. Điểm của bạn: ${resolvedScore ?? 0} điểm.`
        : 'Bài thi đã được nộp và đang chờ giảng viên chấm tự luận.',
      totalScore: resolvedScore,
      isFullyGraded: isCompleted,
      alreadySubmitted: true,
    };
  }

  const autoGradeEssay = isAutoGradeEssay(examObj);

  const [questionList, existingAnswers] = await Promise.all([
    questionRepo.find({ where: { exam_id: examId } }),
    answerRepo.find({ where: { attempt_id: attemptId } }),
  ]);

  const questionIds = questionList.map((q) => q.id);
  const questionIdSet = new Set(questionIds);
  const answerKeys =
    questionIds.length > 0 ? await keyRepo.find({ where: { exam_question_id: In(questionIds) } }) : [];

  const existingAnswerByQuestion = new Map(existingAnswers.map((a) => [a.exam_question_id, a]));

  // Chỉ đồng bộ pendingAnswers từ client khi còn trong thời gian làm bài (+60s ân hạn mạng)
  const endsAtMs = Date.parse(attemptRecord.ends_at);
  const allowPendingSync =
    Boolean(pendingAnswers) &&
    (Number.isNaN(endsAtMs) || Date.now() <= endsAtMs + NETWORK_GRACE_MS);

  const answerMap: Record<string, { selected_option?: 'A' | 'B' | 'C' | 'D' | null; answer_text?: string | null }> = {};
  for (const ans of existingAnswers) {
    answerMap[ans.exam_question_id] = {
      selected_option: normalizeOption(ans.selected_option),
      answer_text: ans.answer_text ?? null,
    };
  }

  const pendingToInsert: Array<{
    id: string;
    attempt_id: string;
    exam_id: string;
    exam_question_id: string;
    selected_option: 'A' | 'B' | 'C' | 'D' | null;
    answer_text: string | null;
    created_at: string;
    updated_at: string;
  }> = [];

  const pendingToUpdate: Array<{
    id: string;
    selected_option: 'A' | 'B' | 'C' | 'D' | null;
    answer_text: string | null;
  }> = [];

  if (allowPendingSync && pendingAnswers) {
    for (const [rawQId, val] of Object.entries(pendingAnswers)) {
      const qId = rawQId.trim().toLowerCase();
      if (!questionIdSet.has(qId) || !val) continue;

      const normalizedOpt = normalizeOption(val.selected_option);
      const normalizedText =
        typeof val.answer_text === 'string' ? val.answer_text : val.answer_text ?? null;

      const existing = existingAnswerByQuestion.get(qId);
      if (existing) {
        const prevOpt = normalizeOption(existing.selected_option);
        const prevText = existing.answer_text ?? null;
        if (prevOpt !== normalizedOpt || prevText !== normalizedText) {
          pendingToUpdate.push({
            id: existing.id,
            selected_option: normalizedOpt,
            answer_text: normalizedText,
          });
        }
      } else if (normalizedOpt !== null || (normalizedText !== null && normalizedText.trim() !== '')) {
        pendingToInsert.push({
          id: randomUUID(),
          attempt_id: attemptId,
          exam_id: examId,
          exam_question_id: qId,
          selected_option: normalizedOpt,
          answer_text: normalizedText,
          created_at: nowIso,
          updated_at: nowIso,
        });
      }

      answerMap[qId] = {
        selected_option: normalizedOpt,
        answer_text: normalizedText,
      };
    }
  }

  const mcQuestions = questionList.filter((q) => q.question_type === 'multiple_choice');
  const essayQuestions = questionList.filter((q) => q.question_type === 'essay');

  const mcKeyMap: Record<string, string> = {};
  const essayKeyMap: Record<string, { model_answer?: string | null; grading_rubric?: string | null }> = {};

  for (const ak of answerKeys) {
    if (ak.correct_option_key) {
      mcKeyMap[ak.exam_question_id] = ak.correct_option_key.trim().toUpperCase();
    }
    essayKeyMap[ak.exam_question_id] = {
      model_answer: ak.model_answer,
      grading_rubric: ak.grading_rubric,
    };
  }

  let totalMCScore = 0;
  const gradesToSave: Array<{
    attempt_id: string;
    exam_question_id: string;
    awarded_points: number;
    feedback: string;
    graded_by: string | null;
    graded_at: string;
  }> = [];

  for (const q of mcQuestions) {
    const studentAns = answerMap[q.id]?.selected_option ?? null;
    const correctKey = mcKeyMap[q.id];
    const isCorrect = Boolean(studentAns && correctKey && studentAns === correctKey);
    const awarded = isCorrect ? Number(q.points) || 0 : 0;
    totalMCScore += awarded;

    gradesToSave.push({
      attempt_id: attemptId,
      exam_question_id: q.id,
      awarded_points: awarded,
      feedback: isCorrect ? 'Chính xác' : `Sai (Đáp án đúng: ${correctKey || 'N/A'})`,
      graded_by: null,
      graded_at: nowIso,
    });
  }

  let totalEssayScore = 0;
  if (autoGradeEssay && essayQuestions.length > 0) {
    for (const q of essayQuestions) {
      const studentAnsText = answerMap[q.id]?.answer_text;
      const expectedObj = essayKeyMap[q.id];
      const expectedText = expectedObj?.model_answer || expectedObj?.grading_rubric || '';
      const isMatch = checkEssayAnswerMatch(studentAnsText, expectedText);
      const awarded = isMatch ? Number(q.points) || 0 : 0;
      totalEssayScore += awarded;

      gradesToSave.push({
        attempt_id: attemptId,
        exam_question_id: q.id,
        awarded_points: awarded,
        feedback: isMatch
          ? 'Chính xác (Khớp với đáp án mẫu).'
          : 'Chưa chính xác (Không khớp với đáp án mẫu).',
        graded_by: null,
        graded_at: nowIso,
      });
    }
  }

  const hasUnscoredEssay = essayQuestions.length > 0 && !autoGradeEssay;
  const isFullyGraded = !hasUnscoredEssay;
  const finalStatus = isFullyGraded ? 'completed' : 'pending_grading';
  const finalTotalScore = Math.round((totalMCScore + totalEssayScore) * 100) / 100;
  const examTitle = examObj?.title || 'Đề thi';

  // Đảm bảo thời điểm nộp hợp lệ khi chốt tự động các lượt đã hết hạn
  const submittedAtIso =
    useEndsAtAsSubmittedAt && !Number.isNaN(endsAtMs) && endsAtMs <= Date.now()
      ? attemptRecord.ends_at
      : nowIso;

  try {
    const ds = await getDataSource();
    await ds.transaction(async (manager) => {
      const txAnswerRepo = manager.getRepository(StudentAnswerSchema);
      const txGradeRepo = manager.getRepository(StudentAnswerGradeSchema);
      const txAttemptRepo = manager.getRepository(ExamAttemptSchema);
      const txResultRepo = manager.getRepository(AttemptResultSchema);

      // 1. Lưu bổ sung các đáp án mới nhất từ client trước khi chấm điểm
      for (const upd of pendingToUpdate) {
        await txAnswerRepo.update(
          { id: upd.id },
          {
            selected_option: upd.selected_option,
            answer_text: upd.answer_text,
            updated_at: nowIso,
          },
        );
      }

      if (pendingToInsert.length > 0) {
        await txAnswerRepo.insert(pendingToInsert);
      }

      // 2. BẮT BUỘC: Đảm bảo mọi câu hỏi sắp ghi vào student_answer_grades đều đã có bản ghi cha
      // trong student_answers để thỏa khóa ngoại FK_sag_answer(attempt_id, exam_question_id).
      if (gradesToSave.length > 0) {
        const gradeQuestionIds = gradesToSave.map((g) => g.exam_question_id);
        const currentAnswers = await txAnswerRepo.find({
          where: { attempt_id: attemptId, exam_question_id: In(gradeQuestionIds) },
        });
        const answeredQuestionIds = new Set(currentAnswers.map((a) => a.exam_question_id));

        const missingEmptyAnswers = gradesToSave
          .filter((g) => !answeredQuestionIds.has(g.exam_question_id))
          .map((g) => ({
            id: randomUUID(),
            attempt_id: attemptId,
            exam_id: examId,
            exam_question_id: g.exam_question_id,
            selected_option: null,
            answer_text: null,
            created_at: nowIso,
            updated_at: nowIso,
          }));

        if (missingEmptyAnswers.length > 0) {
          await txAnswerRepo.insert(missingEmptyAnswers);
        }

        await txGradeRepo.save(gradesToSave);
      }

      // 3. Chốt trạng thái exam_attempts
      await txAttemptRepo.update(
        { id: attemptId },
        {
          submitted_at: submittedAtIso,
          status: finalStatus,
        },
      );

      // 4. Lưu kết quả chính thức vào attempt_results (kể cả khi đạt 0 điểm)
      if (isFullyGraded) {
        await txResultRepo.save({
          attempt_id: attemptId,
          total_score: finalTotalScore,
          released_at: submittedAtIso,
          graded_by: null,
          updated_at: nowIso,
        });
      }

      // 5. Tạo thông báo nộp bài (nếu được yêu cầu)
      if (createNotification) {
        await manager.getRepository(NotificationSchema).insert({
          user_id: studentId,
          title: 'Đã nộp bài thi thành công',
          message: isFullyGraded
            ? `Bạn đã hoàn thành bài thi "${examTitle}". Điểm số đạt được: ${finalTotalScore} điểm${autoGradeEssay && essayQuestions.length > 0 ? ' (Đã tự động đối chiếu điểm trắc nghiệm & tự luận)' : ''}.`
            : `Bạn đã hoàn thành bài thi "${examTitle}". Điểm trắc nghiệm tạm tính: ${totalMCScore}. Bài tự luận đang chờ giảng viên chấm.`,
          data: { exam_id: examId, attempt_id: attemptId },
          created_at: nowIso,
          read_at: null,
        });
      }
    });
  } catch (err) {
    console.error('[finalizeExamAttempt] Failed to finalize attempt:', {
      attemptId,
      examId,
      studentId,
      error: err,
    });
    return { status: 'error', message: 'Không thể cập nhật trạng thái nộp bài.' };
  }

  return {
    status: 'success',
    message: isFullyGraded
      ? `Đã nộp bài thành công! Điểm của bạn: ${finalTotalScore} điểm.`
      : 'Đã nộp bài thành công! Bài thi tự luận đang chờ giảng viên chấm.',
    totalScore: isFullyGraded ? finalTotalScore : totalMCScore,
    isFullyGraded,
  };
}

/**
 * Tự động chốt các lượt thi đang ở trạng thái `in_progress` nhưng đã quá hạn `ends_at`
 * (tránh tình trạng đóng tab / mất mạng / lỗi cũ làm lượt thi bị kẹt khỏi `/student/results`
 * hoặc chặn sinh viên mở lượt thi tiếp theo do unique index `exam_attempts_one_active_uidx`).
 */
export async function finalizeExpiredAttemptsForStudent(
  studentId: string,
  examId?: string,
): Promise<number> {
  try {
    const attemptRepo = await getRepo(ExamAttemptSchema);
    const whereClause = examId
      ? { student_id: studentId, exam_id: examId, status: 'in_progress' as const }
      : { student_id: studentId, status: 'in_progress' as const };

    const inProgressAttempts = await attemptRepo.find({ where: whereClause });
    if (inProgressAttempts.length === 0) return 0;

    const nowMs = Date.now();
    const expiredAttempts = inProgressAttempts.filter((att) => {
      const endsMs = Date.parse(att.ends_at);
      return !Number.isNaN(endsMs) && endsMs <= nowMs;
    });

    if (expiredAttempts.length === 0) return 0;

    let finalizedCount = 0;
    for (const att of expiredAttempts) {
      const res = await finalizeExamAttempt({
        attemptId: att.id,
        examId: att.exam_id,
        studentId,
        createNotification: false,
        useEndsAtAsSubmittedAt: true,
      });
      if (res.status === 'success') {
        finalizedCount += 1;
      } else {
        console.error('[finalizeExpiredAttemptsForStudent] Failed for attempt:', att.id, res.message);
      }
    }

    return finalizedCount;
  } catch (err) {
    console.error('[finalizeExpiredAttemptsForStudent] Unexpected error:', err);
    return 0;
  }
}
