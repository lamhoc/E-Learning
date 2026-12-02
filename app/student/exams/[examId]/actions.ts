'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { In } from 'typeorm';
import { getCurrentUser } from '@/lib/auth-cache';
import { getRepo } from '@/lib/db/data-source';
import {
  ClassMembershipSchema,
  ExamAttemptSchema,
  ExamClassSchema,
  ExamProctoringLogSchema,
  ExamSchema,
  NotificationSchema,
  StudentAnswerSchema,
  UserRoleSchema,
} from '@/lib/db/entities';
import {
  finalizeExamAttempt,
  finalizeExpiredAttemptsForStudent,
  type PendingAnswerMap,
} from '@/lib/exam-finalize';

export type StartAttemptResult = {
  status: 'success' | 'error';
  message: string;
  attemptId?: string;
};

export type SaveAnswerResult = {
  status: 'success' | 'error';
  message: string;
};

export type SubmitAttemptResult = {
  status: 'success' | 'error';
  message: string;
  totalScore?: number;
  isFullyGraded?: boolean;
};

const UUID_RE = /^[0-9a-f-]{36}$/i;

export async function startOrResumeExamAttempt(examId: string): Promise<StartAttemptResult> {
  if (!UUID_RE.test(examId)) {
    return { status: 'error', message: 'Mã đề thi không hợp lệ.' };
  }

  const { user, error: authError } = await getCurrentUser();

  if (authError || !user) {
    return { status: 'error', message: 'Vui lòng đăng nhập để bắt đầu bài thi.' };
  }

  const [examRepo, examClassRepo, membershipRepo, roleRepo, attemptRepo] = await Promise.all([
    getRepo(ExamSchema),
    getRepo(ExamClassSchema),
    getRepo(ClassMembershipSchema),
    getRepo(UserRoleSchema),
    getRepo(ExamAttemptSchema),
  ]);

  const exam = await examRepo.findOne({ where: { id: examId } });
  if (!exam || exam.status !== 'published') {
    return { status: 'error', message: 'Đề thi hiện không khả dụng.' };
  }

  // Kiểm tra sinh viên có thuộc lớp được gán đề thi không
  const [roleRecord, examClasses] = await Promise.all([
    roleRepo.findOne({ where: { user_id: user.id } }),
    examClassRepo.find({ where: { exam_id: examId } }),
  ]);

  if (roleRecord?.role === 'student' && examClasses.length > 0) {
    const classIds = examClasses.map((ec) => ec.class_id);
    const membership = await membershipRepo.findOne({
      where: { student_id: user.id, class_id: In(classIds) },
    });
    if (!membership) {
      return { status: 'error', message: 'Bạn không thuộc lớp học được phân công làm đề thi này.' };
    }
  }

  const now = Date.now();
  const startsAt = exam.available_from ? Date.parse(exam.available_from) : Number.NEGATIVE_INFINITY;
  const endsAtLimit = exam.available_until ? Date.parse(exam.available_until) : Number.POSITIVE_INFINITY;

  if (now < startsAt || now >= endsAtLimit) {
    return { status: 'error', message: 'Hiện không nằm trong khung giờ làm bài của đề thi.' };
  }

  // Chốt tự động các lượt in_progress đã hết giờ (tránh kẹt unique index exam_attempts_one_active_uidx)
  await finalizeExpiredAttemptsForStudent(user.id, examId);

  const attempts = await attemptRepo.find({
    where: { exam_id: examId, student_id: user.id },
    order: { attempt_no: 'DESC' },
  });

  const activeAttempt = attempts.find((att) => {
    if (att.status !== 'in_progress') return false;
    return Date.parse(att.ends_at) > now;
  });

  if (activeAttempt) {
    return {
      status: 'success',
      message: 'Tiếp tục lượt thi đang làm.',
      attemptId: activeAttempt.id,
    };
  }

  const validAttempts = attempts.filter((a) => a.status !== 'voided');
  if (validAttempts.length >= exam.max_attempts) {
    return {
      status: 'error',
      message: `Bạn đã sử dụng hết số lượt làm bài tối đa (${exam.max_attempts} lượt).`,
    };
  }

  const maxAttemptNo = attempts.reduce((max, a) => (a.attempt_no > max ? a.attempt_no : max), 0);
  const nextAttemptNo = maxAttemptNo + 1;
  const startedAt = new Date();
  let calculatedEndsAt = new Date(startedAt.getTime() + exam.duration_minutes * 60 * 1000);

  if (exam.available_until) {
    const untilDate = new Date(exam.available_until);
    if (untilDate < calculatedEndsAt) {
      calculatedEndsAt = untilDate;
    }
  }

  const attemptId = randomUUID();
  try {
    await attemptRepo.insert({
      id: attemptId,
      exam_id: examId,
      student_id: user.id,
      attempt_no: nextAttemptNo,
      started_at: startedAt.toISOString(),
      ends_at: calculatedEndsAt.toISOString(),
      submitted_at: null,
      status: 'in_progress',
    });
  } catch (insertError) {
    console.error('Failed to start exam attempt:', insertError);
    return { status: 'error', message: 'Không thể khởi tạo lượt thi mới. Hãy thử lại.' };
  }

  revalidatePath(`/student/exams/${examId}`);
  revalidatePath('/student/dashboard');

  return {
    status: 'success',
    message: 'Bắt đầu làm bài thi thành công.',
    attemptId,
  };
}

export async function saveStudentAnswerAction(
  attemptId: string,
  examId: string,
  questionId: string,
  answer: {
    selectedOption?: 'A' | 'B' | 'C' | 'D' | null;
    answerText?: string | null;
  },
): Promise<SaveAnswerResult> {
  if (!UUID_RE.test(attemptId) || !UUID_RE.test(examId) || !UUID_RE.test(questionId)) {
    return { status: 'error', message: 'Tham số câu hỏi hoặc lượt thi không hợp lệ.' };
  }

  const { user, error: authError } = await getCurrentUser();

  if (authError || !user) {
    return { status: 'error', message: 'Phiên đăng nhập đã hết hạn.' };
  }

  const [attemptRepo, answerRepo] = await Promise.all([
    getRepo(ExamAttemptSchema),
    getRepo(StudentAnswerSchema),
  ]);

  const attempt = await attemptRepo.findOne({
    where: { id: attemptId, exam_id: examId, student_id: user.id },
  });

  if (!attempt || attempt.status !== 'in_progress') {
    return { status: 'error', message: 'Lượt thi này không ở trạng thái làm bài.' };
  }

  if (Date.now() >= Date.parse(attempt.ends_at)) {
    return { status: 'error', message: 'Thời gian làm bài thi đã kết thúc.' };
  }

  const nowIso = new Date().toISOString();
  try {
    const existing = await answerRepo.findOne({
      where: { attempt_id: attemptId, exam_question_id: questionId },
    });

    if (existing) {
      await answerRepo.update(
        { id: existing.id },
        {
          selected_option: answer.selectedOption ?? null,
          answer_text: answer.answerText ?? null,
          updated_at: nowIso,
        },
      );
    } else {
      await answerRepo.insert({
        id: randomUUID(),
        attempt_id: attemptId,
        exam_id: examId,
        exam_question_id: questionId,
        selected_option: answer.selectedOption ?? null,
        answer_text: answer.answerText ?? null,
        created_at: nowIso,
        updated_at: nowIso,
      });
    }
  } catch (upsertError) {
    console.error('Failed to save student answer:', upsertError);
    return { status: 'error', message: 'Không thể lưu câu trả lời.' };
  }

  return { status: 'success', message: 'Đã lưu đáp án.' };
}

export async function submitExamAttemptAction(
  attemptId: string,
  examId: string,
  pendingAnswers?: PendingAnswerMap,
): Promise<SubmitAttemptResult> {
  if (!UUID_RE.test(attemptId) || !UUID_RE.test(examId)) {
    return { status: 'error', message: 'Mã lượt thi hoặc đề thi không hợp lệ.' };
  }

  const { user, error: authError } = await getCurrentUser();

  if (authError || !user) {
    return { status: 'error', message: 'Phiên đăng nhập đã hết hạn.' };
  }

  const finalized = await finalizeExamAttempt({
    attemptId,
    examId,
    studentId: user.id,
    pendingAnswers,
    createNotification: true,
    useEndsAtAsSubmittedAt: false,
  });

  if (finalized.status === 'error') {
    return { status: 'error', message: finalized.message };
  }

  revalidatePath('/student/results');
  revalidatePath('/student/dashboard');
  revalidatePath('/student/exams');
  revalidatePath(`/student/exams/${examId}`);
  revalidatePath('/teacher/grading');

  return {
    status: 'success',
    message: finalized.message,
    totalScore: finalized.totalScore,
    isFullyGraded: finalized.isFullyGraded,
  };
}

export type LogViolationResult = {
  status: 'success' | 'error';
  message: string;
};

/**
 * Server Action ghi nhận vi phạm rời khỏi tab thi (hoặc mất focus) của sinh viên.
 */
export async function logExamTabViolationAction(
  attemptId: string,
  examId: string,
  violationCount: number,
  reason: string = 'tab_switch',
): Promise<LogViolationResult> {
  if (!UUID_RE.test(attemptId) || !UUID_RE.test(examId)) {
    return { status: 'error', message: 'Mã lượt thi hoặc đề thi không hợp lệ.' };
  }

  const { user, error: authError } = await getCurrentUser();

  if (authError || !user) {
    return { status: 'error', message: 'Phiên đăng nhập đã hết hạn.' };
  }

  const [attemptRepo, procRepo, notifRepo] = await Promise.all([
    getRepo(ExamAttemptSchema),
    getRepo(ExamProctoringLogSchema),
    getRepo(NotificationSchema),
  ]);

  const attempt = await attemptRepo.findOne({
    where: { id: attemptId, student_id: user.id, exam_id: examId },
  });

  if (!attempt || attempt.status !== 'in_progress') {
    return { status: 'error', message: 'Lượt thi không khả dụng để ghi log.' };
  }

  const nowIso = new Date().toISOString();

  try {
    await procRepo.insert({
      attempt_id: attemptId,
      exam_id: examId,
      student_id: user.id,
      violation_type: reason,
      switch_count: violationCount,
      details: { timestamp: nowIso },
      created_at: nowIso,
    });
  } catch (logErr) {
    console.warn('Could not insert into exam_proctoring_logs:', logErr);
  }

  try {
    const reasonText =
      {
        tab_switch: 'Rời tab hoặc chuyển cửa sổ',
        fullscreen_exit: 'Thoát toàn màn hình',
        camera_blocked: 'Camera bị che khuất',
      }[reason] || reason;

    await notifRepo.insert({
      user_id: user.id,
      title: 'Cảnh báo vi phạm quy chế thi',
      message: `Thí sinh vi phạm lần thứ ${violationCount} (Lý do: ${reasonText}).`,
      data: {
        type: 'exam_proctoring_violation',
        attempt_id: attemptId,
        exam_id: examId,
        student_id: user.id,
        switch_count: violationCount,
        violated_at: nowIso,
      },
      created_at: nowIso,
      read_at: null,
    });
  } catch (notifErr) {
    console.warn('Could not record violation notification:', notifErr);
  }

  return { status: 'success', message: 'Đã lưu log vi phạm thành công.' };
}
