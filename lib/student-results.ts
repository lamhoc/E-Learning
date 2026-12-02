import 'server-only';

import { In } from 'typeorm';
import { getRepo } from '@/lib/db/data-source';
import {
  AssignmentSchema,
  AssignmentSubmissionSchema,
  AttemptResultSchema,
  ClassSchema,
  ExamAttemptSchema,
  ExamQuestionSchema,
  ExamSchema,
  StudentAnswerGradeSchema,
  SubjectSchema,
} from '@/lib/db/entities';
import { finalizeExpiredAttemptsForStudent } from '@/lib/exam-finalize';
import {
  buildStudentResultsSummary,
  createEmptyStudentResultsSummary,
  type AssignmentResultRecord,
  type ExamFinalSummary,
  type ExamResultRecord,
  type StudentResultsStats,
  type StudentResultsSummary,
} from '@/lib/student-results-types';

export type {
  AssignmentResultRecord,
  ExamFinalSummary,
  ExamResultRecord,
  StudentResultsStats,
  StudentResultsSummary,
};
export { buildStudentResultsSummary, createEmptyStudentResultsSummary };

const UUID_RE = /^[0-9a-f-]{36}$/i;

/**
 * Single Source of Truth cho toàn bộ lịch sử thi, điểm số, tiến độ lượt thi
 * và bài tập đã nộp của một sinh viên.
 * Dùng chung tại:
 * - `/student/results`
 * - `/student/dashboard`
 * - `/student/exams`
 */
export async function getStudentResultsSummary(
  studentUserId: string,
): Promise<StudentResultsSummary> {
  const normalizedUserId = String(studentUserId ?? '').trim().toLowerCase();
  if (!UUID_RE.test(normalizedUserId)) {
    console.error('[getStudentResultsSummary] Invalid studentUserId:', studentUserId);
    return createEmptyStudentResultsSummary('Mã sinh viên không hợp lệ.');
  }

  try {
    // 1. Tự động chốt các lượt thi in_progress đã quá hạn trước khi tổng hợp kết quả
    // để không bao giờ bỏ sót lượt thi hết giờ khỏi /student/results
    await finalizeExpiredAttemptsForStudent(normalizedUserId);

    const [
      attemptRepo,
      resultRepo,
      gradeRepo,
      questionRepo,
      examRepo,
      subjectRepo,
      submissionRepo,
      assignmentRepo,
      classRepo,
    ] = await Promise.all([
      getRepo(ExamAttemptSchema),
      getRepo(AttemptResultSchema),
      getRepo(StudentAnswerGradeSchema),
      getRepo(ExamQuestionSchema),
      getRepo(ExamSchema),
      getRepo(SubjectSchema),
      getRepo(AssignmentSubmissionSchema),
      getRepo(AssignmentSchema),
      getRepo(ClassSchema),
    ]);

    // 2. Lấy TOÀN BỘ lượt thi và bài tập đã nộp của sinh viên (không giới hạn take: 10)
    const [rawAttempts, rawSubmissions] = await Promise.all([
      attemptRepo.find({
        where: { student_id: normalizedUserId },
        order: { started_at: 'DESC' },
      }),
      submissionRepo.find({
        where: { student_id: normalizedUserId },
        order: { submitted_at: 'DESC' },
      }),
    ]);

    const attemptIds = rawAttempts.map((a) => a.id);
    const examIds = Array.from(new Set(rawAttempts.map((a) => a.exam_id)));
    const assignmentIds = Array.from(new Set(rawSubmissions.map((s) => s.assignment_id)));

    // 3. Truy vấn tách bảng (KHÔNG inner join, KHÔNG lọc exam.status === 'published'
    // để giữ đủ cả đề thi đã đóng/hết hạn/hết lượt)
    const [attemptResults, answerGrades, examQuestions, exams, assignments] = await Promise.all([
      attemptIds.length > 0
        ? resultRepo.find({ where: { attempt_id: In(attemptIds) } })
        : Promise.resolve([]),
      attemptIds.length > 0
        ? gradeRepo.find({ where: { attempt_id: In(attemptIds) } })
        : Promise.resolve([]),
      examIds.length > 0
        ? questionRepo.find({
            select: { id: true, exam_id: true, question_type: true },
            where: { exam_id: In(examIds) },
          })
        : Promise.resolve([]),
      examIds.length > 0 ? examRepo.find({ where: { id: In(examIds) } }) : Promise.resolve([]),
      assignmentIds.length > 0
        ? assignmentRepo.find({ where: { id: In(assignmentIds) } })
        : Promise.resolve([]),
    ]);

    const classIds = Array.from(new Set(assignments.map((a) => a.class_id)));
    const classes =
      classIds.length > 0 ? await classRepo.find({ where: { id: In(classIds) } }) : [];

    const subjectIds = Array.from(
      new Set([...exams.map((e) => e.subject_id), ...classes.map((c) => c.subject_id)]),
    );
    const subjects =
      subjectIds.length > 0 ? await subjectRepo.find({ where: { id: In(subjectIds) } }) : [];

    return buildStudentResultsSummary({
      rawAttempts,
      attemptResults,
      answerGrades,
      examQuestions,
      exams,
      subjects,
      rawSubmissions,
      assignments,
      classes,
    });
  } catch (err) {
    console.error('[getStudentResultsSummary] Query failed for student:', normalizedUserId, err);
    return createEmptyStudentResultsSummary(
      'Không thể tải dữ liệu kết quả học tập từ CSDL. Vui lòng kiểm tra kết nối SQL Server và thử tải lại trang.',
    );
  }
}
