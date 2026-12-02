/**
 * Các kiểu dữ liệu & hàm tính toán thuần (isomorphic, không phụ thuộc DB/React)
 * phục vụ Single Source of Truth cho lịch sử thi & kết quả học tập của sinh viên.
 */

export type ExamResultRecord = {
  id: string;
  examId: string;
  examTitle: string;
  subjectName: string;
  attemptNo: number;
  maxAttempts: number;
  usedAttempts: number;
  startedAt: string;
  submittedAt: string | null;
  status: 'in_progress' | 'pending_grading' | 'completed' | 'voided';
  totalScore: number | null;
  objectiveScore: number | null;
  subjectiveScore: number | null;
  hasObjective: boolean;
  hasSubjective: boolean;
  feedback: string | null;
  isPassed: boolean;
  /** True nếu đây là lượt đại diện Kết quả cuối cùng (điểm chính thức cao nhất) của đề thi */
  isFinalResult: boolean;
  /** True nếu sinh viên đã sử dụng hết số lượt tối đa của đề thi */
  isExhaustedAttempts: boolean;
  showAnswersAfterSubmit: boolean;
  releasedAt: string | null;
};

export type ExamFinalSummary = {
  examId: string;
  examTitle: string;
  subjectName: string;
  maxAttempts: number;
  /** Tổng số lượt hợp lệ (không tính voided), gồm cả lượt đang làm nếu có */
  usedAttempts: number;
  /** Số lượt đã nộp (không tính lượt đang làm dở) */
  submittedAttemptsCount: number;
  remainingAttempts: number;
  isCompletedAllAttempts: boolean;
  hasActiveAttempt: boolean;
  /** Điểm chính thức (cao nhất trong các lượt đã công bố của đề) */
  finalScore: number | null;
  bestAttemptId: string | null;
  latestAttemptId: string | null;
  latestStatus: 'in_progress' | 'pending_grading' | 'completed' | 'voided' | null;
  isPassed: boolean;
};

export type AssignmentResultRecord = {
  id: string;
  assignmentId: string;
  assignmentTitle: string;
  className: string;
  subjectName: string;
  submittedAt: string;
  grade: number | null;
  maxScore: number;
  feedback: string | null;
  status: 'graded' | 'late' | 'submitted';
};

export type StudentResultsStats = {
  /** Điểm trung bình theo kết quả chính thức của từng đề thi (làm tròn 1 chữ số thập phân) */
  averageExamScore: number | null;
  averageExamScoreDisplay: string;
  /** Số đề thi đã có điểm chính thức */
  gradedExamCount: number;
  /** Số lượt thi đã có điểm */
  gradedAttemptCount: number;
  /** Số đề thi đạt >= 5.0 (theo điểm chính thức) */
  passedExamCount: number;
  /** Số đề thi chưa đạt < 5.0 (theo điểm chính thức) */
  failedExamCount: number;
  /** Tỷ lệ đạt (%) tính theo kết quả chính thức của từng đề thi đã chấm */
  passRate: number;
  /** Số lượt thi đạt >= 5.0 (khớp bộ lọc danh sách lượt thi) */
  passedAttemptCount: number;
  /** Số lượt thi chưa đạt < 5.0 (khớp bộ lọc danh sách lượt thi) */
  failedAttemptCount: number;
  /** Số lượt thi đang chờ giảng viên chấm */
  pendingAttemptCount: number;
  /** Tổng số bài tập về nhà đã nộp */
  submittedAssignmentCount: number;
  /** Tổng số lượt thi đã nộp thành công */
  totalAttemptCount: number;
  /** Tổng số đề thi đã nộp ít nhất 1 lượt */
  completedExamCount: number;
};

export type StudentResultsSummary = {
  examAttempts: ExamResultRecord[];
  examSummaries: ExamFinalSummary[];
  examProgressByExamId: Record<string, ExamFinalSummary>;
  assignmentSubmissions: AssignmentResultRecord[];
  stats: StudentResultsStats;
  hasError: boolean;
  errorMessage?: string;
};

export type RawAttemptInput = {
  id: string;
  exam_id: string;
  attempt_no: number;
  started_at: string;
  ends_at: string;
  submitted_at: string | null;
  status: 'in_progress' | 'pending_grading' | 'completed' | 'voided';
};

export type RawAttemptResultInput = {
  attempt_id: string;
  total_score: number | string | null;
  released_at: string | null;
};

export type RawAnswerGradeInput = {
  attempt_id: string;
  exam_question_id: string;
  awarded_points: number | string | null;
  feedback: string | null;
};

export type RawExamQuestionInput = {
  id: string;
  exam_id: string;
  question_type: 'multiple_choice' | 'essay';
};

export type RawExamInput = {
  id: string;
  subject_id: string;
  title: string;
  max_attempts: number;
  instructions: string | null;
  show_answers_after_submit?: boolean | null;
};

export type RawSubjectInput = {
  id: string;
  name: string;
};

export type RawAssignmentSubmissionInput = {
  id: string;
  assignment_id: string;
  submitted_at: string;
  is_late: boolean;
  score: number | string | null;
  feedback: string | null;
  graded_at: string | null;
};

export type RawAssignmentInput = {
  id: string;
  class_id: string;
  title: string;
  max_score: number | string | null;
};

export type RawClassInput = {
  id: string;
  subject_id: string;
  name: string;
};

export function createEmptyStudentResultsSummary(errorMessage?: string): StudentResultsSummary {
  return {
    examAttempts: [],
    examSummaries: [],
    examProgressByExamId: {},
    assignmentSubmissions: [],
    stats: {
      averageExamScore: null,
      averageExamScoreDisplay: '0.0',
      gradedExamCount: 0,
      gradedAttemptCount: 0,
      passedExamCount: 0,
      failedExamCount: 0,
      passRate: 0,
      passedAttemptCount: 0,
      failedAttemptCount: 0,
      pendingAttemptCount: 0,
      submittedAssignmentCount: 0,
      totalAttemptCount: 0,
      completedExamCount: 0,
    },
    hasError: Boolean(errorMessage),
    errorMessage,
  };
}

function normId(id: string | null | undefined): string {
  return String(id ?? '').trim().toLowerCase();
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function parseFiniteNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function resolveShowAnswers(exam: RawExamInput | undefined): boolean {
  if (!exam) return true;
  if (exam.show_answers_after_submit === false) return false;
  if (typeof exam.instructions === 'string' && exam.instructions.includes('[HIDE_ANSWERS]')) {
    return false;
  }
  return true;
}

function isAutoSystemFeedback(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (trimmed === 'Chính xác') return true;
  if (/^Sai\s*\(Đáp án đúng:/i.test(trimmed)) return true;
  if (/^Chính xác \(Khớp với đáp án mẫu\)/i.test(trimmed)) return true;
  if (/^Chưa chính xác \(Không khớp với đáp án mẫu\)/i.test(trimmed)) return true;
  return false;
}

/**
 * Hàm tổng hợp thuần tính toàn bộ bảng điểm, kết quả cuối cùng theo từng đề thi,
 * điểm trắc nghiệm/tự luận chi tiết và 4 chỉ số KPI đồng bộ cho toàn bộ phân hệ sinh viên.
 */
export function buildStudentResultsSummary(input: {
  rawAttempts: RawAttemptInput[];
  attemptResults: RawAttemptResultInput[];
  answerGrades: RawAnswerGradeInput[];
  examQuestions: RawExamQuestionInput[];
  exams: RawExamInput[];
  subjects: RawSubjectInput[];
  rawSubmissions: RawAssignmentSubmissionInput[];
  assignments: RawAssignmentInput[];
  classes: RawClassInput[];
  nowMs?: number;
}): StudentResultsSummary {
  const nowMs = input.nowMs ?? Date.now();

  const examMap = new Map(input.exams.map((e) => [normId(e.id), e]));
  const subjectMap = new Map(input.subjects.map((s) => [normId(s.id), s]));
  const resultMap = new Map(input.attemptResults.map((r) => [normId(r.attempt_id), r]));
  const assignmentMap = new Map(input.assignments.map((a) => [normId(a.id), a]));
  const classMap = new Map(input.classes.map((c) => [normId(c.id), c]));

  // Phân loại câu hỏi theo exam_id & tra cứu loại câu hỏi theo question_id
  const questionTypeById = new Map<string, 'multiple_choice' | 'essay'>();
  const examQuestionFlags = new Map<string, { hasObjective: boolean; hasSubjective: boolean }>();

  for (const q of input.examQuestions) {
    const qId = normId(q.id);
    const eId = normId(q.exam_id);
    questionTypeById.set(qId, q.question_type);
    const flags = examQuestionFlags.get(eId) ?? { hasObjective: false, hasSubjective: false };
    if (q.question_type === 'multiple_choice') flags.hasObjective = true;
    if (q.question_type === 'essay') flags.hasSubjective = true;
    examQuestionFlags.set(eId, flags);
  }

  // Gom điểm chi tiết từng câu theo attempt_id
  const gradesByAttempt = new Map<string, RawAnswerGradeInput[]>();
  for (const g of input.answerGrades) {
    const aId = normId(g.attempt_id);
    const list = gradesByAttempt.get(aId) ?? [];
    list.push(g);
    gradesByAttempt.set(aId, list);
  }

  // Đếm tổng lượt đã dùng (không tính voided) và phát hiện lượt đang làm dở (chưa hết hạn)
  const validAttemptCountByExam = new Map<string, number>();
  const activeAttemptByExam = new Map<string, RawAttemptInput>();
  const allAttemptsByExam = new Map<string, RawAttemptInput[]>();

  for (const att of input.rawAttempts) {
    const eId = normId(att.exam_id);
    const aId = normId(att.id);
    const list = allAttemptsByExam.get(eId) ?? [];
    list.push(att);
    allAttemptsByExam.set(eId, list);

    if (att.status !== 'voided') {
      validAttemptCountByExam.set(eId, (validAttemptCountByExam.get(eId) ?? 0) + 1);
    }

    const endsMs = Date.parse(att.ends_at);
    const isStillRunning =
      att.status === 'in_progress' &&
      !att.submitted_at &&
      !resultMap.has(aId) &&
      (Number.isNaN(endsMs) || endsMs > nowMs);

    if (isStillRunning) {
      activeAttemptByExam.set(eId, att);
    }
  }

  // Lọc các lượt đã hoàn thành / đã nộp (kể cả lượt có attempt_results hoặc đã quá hạn ends_at)
  const submittedRawAttempts = input.rawAttempts.filter((att) => {
    if (att.status === 'voided') return false;
    const aId = normId(att.id);
    if (att.status !== 'in_progress') return true;
    if (att.submitted_at) return true;
    if (resultMap.has(aId)) return true;
    const endsMs = Date.parse(att.ends_at);
    return !Number.isNaN(endsMs) && endsMs <= nowMs;
  });

  // Sắp xếp mới nhất lên đầu theo thời điểm nộp (hoặc bắt đầu), sau đó theo attempt_no giảm dần
  const sortedSubmittedRaw = [...submittedRawAttempts].sort((a, b) => {
    const timeA = Date.parse(a.submitted_at || a.started_at) || 0;
    const timeB = Date.parse(b.submitted_at || b.started_at) || 0;
    if (timeB !== timeA) return timeB - timeA;
    return b.attempt_no - a.attempt_no;
  });

  const examAttempts: ExamResultRecord[] = sortedSubmittedRaw.map((att) => {
    const aId = normId(att.id);
    const eId = normId(att.exam_id);
    const rawExam = examMap.get(eId);
    const subjectName = rawExam ? subjectMap.get(normId(rawExam.subject_id))?.name || 'Môn học' : 'Môn học';
    const resultObj = resultMap.get(aId);
    const flags = examQuestionFlags.get(eId) ?? { hasObjective: false, hasSubjective: false };
    const attemptGrades = gradesByAttempt.get(aId) ?? [];

    let objSum = 0;
    let objCount = 0;
    let subjSum = 0;
    let subjCount = 0;
    const teacherFeedbackParts: string[] = [];

    for (const g of attemptGrades) {
      const qType = questionTypeById.get(normId(g.exam_question_id));
      const pts = parseFiniteNumber(g.awarded_points);
      if (qType === 'essay') {
        if (pts !== null) {
          subjSum += pts;
          subjCount += 1;
        }
        if (g.feedback && !isAutoSystemFeedback(g.feedback)) {
          teacherFeedbackParts.push(g.feedback.trim());
        }
      } else {
        if (pts !== null) {
          objSum += pts;
          objCount += 1;
        }
      }
    }

    const resultScoreNum = parseFiniteNumber(resultObj?.total_score);
    const hasReleasedResult = Boolean(resultObj?.released_at);

    // Xác định trạng thái chuẩn: chỉ xem là completed khi attempt.status === 'completed'
    // hoặc giảng viên/hệ thống đã công bố điểm (released_at != null).
    // Tránh rò rỉ điểm lưu tạm khi attempt vẫn đang pending_grading và released_at === null.
    const normalizedStatus: 'completed' | 'pending_grading' =
      att.status === 'completed' || (resultScoreNum !== null && hasReleasedResult)
        ? 'completed'
        : 'pending_grading';

    let totalScore: number | null = null;
    if (normalizedStatus === 'completed') {
      if (resultScoreNum !== null) {
        totalScore = round2(resultScoreNum);
      } else if (objCount > 0 || subjCount > 0) {
        // Fallback an toàn nếu dữ liệu cũ thiếu bản ghi attempt_results
        totalScore = round2(objSum + subjSum);
      } else {
        // Đã chốt hoàn thành nhưng 0 điểm (hoặc không có câu nào làm đúng)
        totalScore = 0;
      }
    }

    // Điểm trắc nghiệm thực tế (hiển thị cả khi đang chờ GV chấm tự luận để SV biết điểm tạm tính)
    let objectiveScore: number | null = null;
    if (flags.hasObjective) {
      if (objCount > 0) {
        objectiveScore = round2(objSum);
      } else if (normalizedStatus === 'completed' && !flags.hasSubjective && totalScore !== null) {
        objectiveScore = totalScore;
      } else if (normalizedStatus === 'completed') {
        objectiveScore = 0;
      }
    } else if (objCount > 0) {
      objectiveScore = round2(objSum);
    }

    // Điểm tự luận thực tế (chỉ hiển thị sau khi đã chấm xong / công bố kết quả)
    let subjectiveScore: number | null = null;
    if (flags.hasSubjective && normalizedStatus === 'completed') {
      if (subjCount > 0) {
        subjectiveScore = round2(subjSum);
      } else if (totalScore !== null) {
        subjectiveScore = round2(Math.max(0, totalScore - (objectiveScore ?? 0)));
      } else {
        subjectiveScore = 0;
      }
    }

    const maxAttempts = Math.max(1, Number(rawExam?.max_attempts) || 1);
    const usedAttempts = validAttemptCountByExam.get(eId) ?? 1;

    return {
      id: aId,
      examId: eId,
      examTitle: rawExam?.title || 'Đề thi không xác định',
      subjectName,
      attemptNo: att.attempt_no,
      maxAttempts,
      usedAttempts,
      startedAt: att.started_at,
      submittedAt: att.submitted_at || att.ends_at || att.started_at,
      status: normalizedStatus,
      totalScore,
      objectiveScore,
      subjectiveScore,
      hasObjective: flags.hasObjective || objectiveScore !== null,
      hasSubjective: flags.hasSubjective,
      feedback:
        normalizedStatus === 'completed' && teacherFeedbackParts.length > 0
          ? teacherFeedbackParts.join(' · ')
          : null,
      isPassed: totalScore !== null ? totalScore >= 5.0 : false,
      isFinalResult: false,
      isExhaustedAttempts: usedAttempts >= maxAttempts && !activeAttemptByExam.has(eId),
      showAnswersAfterSubmit: resolveShowAnswers(rawExam),
      releasedAt:
        resultObj?.released_at ||
        (normalizedStatus === 'completed' ? att.submitted_at || att.ends_at || att.started_at : null),
    };
  });

  // Tính Kết quả cuối cùng (Điểm chính thức / Điểm cao nhất) cho từng đề thi
  const submittedRecordsByExam = new Map<string, ExamResultRecord[]>();
  for (const rec of examAttempts) {
    const list = submittedRecordsByExam.get(rec.examId) ?? [];
    list.push(rec);
    submittedRecordsByExam.set(rec.examId, list);
  }

  const allExamIdsSeen = new Set<string>([
    ...allAttemptsByExam.keys(),
    ...submittedRecordsByExam.keys(),
  ]);

  const examSummaries: ExamFinalSummary[] = [];
  const examProgressByExamId: Record<string, ExamFinalSummary> = {};

  for (const eId of allExamIdsSeen) {
    const rawExam = examMap.get(eId);
    const subjectName = rawExam ? subjectMap.get(normId(rawExam.subject_id))?.name || 'Môn học' : 'Môn học';
    const maxAttempts = Math.max(1, Number(rawExam?.max_attempts) || 1);
    const usedAttempts = validAttemptCountByExam.get(eId) ?? 0;
    const hasActiveAttempt = activeAttemptByExam.has(eId);
    const records = submittedRecordsByExam.get(eId) ?? [];

    // Chọn lượt có điểm cao nhất (hòa điểm -> lượt mới hơn, đã được sort mới nhất trước)
    let bestRecord: ExamResultRecord | null = null;
    for (const rec of records) {
      if (rec.totalScore === null) continue;
      if (bestRecord === null || rec.totalScore > (bestRecord.totalScore ?? Number.NEGATIVE_INFINITY)) {
        bestRecord = rec;
      }
    }

    if (bestRecord) {
      bestRecord.isFinalResult = true;
    }

    const latestSubmitted = records[0] ?? null;
    const activeAtt = activeAttemptByExam.get(eId) ?? null;

    const summary: ExamFinalSummary = {
      examId: eId,
      examTitle: rawExam?.title || latestSubmitted?.examTitle || 'Đề thi',
      subjectName,
      maxAttempts,
      usedAttempts,
      submittedAttemptsCount: records.length,
      remainingAttempts: Math.max(0, maxAttempts - usedAttempts),
      isCompletedAllAttempts: usedAttempts >= maxAttempts && !hasActiveAttempt,
      hasActiveAttempt,
      finalScore: bestRecord?.totalScore ?? null,
      bestAttemptId: bestRecord?.id ?? null,
      latestAttemptId: activeAtt ? normId(activeAtt.id) : latestSubmitted?.id ?? null,
      latestStatus: activeAtt ? 'in_progress' : latestSubmitted?.status ?? null,
      isPassed: bestRecord?.totalScore !== null && bestRecord?.totalScore !== undefined ? bestRecord.totalScore >= 5.0 : false,
    };

    examSummaries.push(summary);
    examProgressByExamId[eId] = summary;
  }

  // Sắp xếp danh sách bài tập đã nộp mới nhất lên đầu
  const assignmentSubmissions: AssignmentResultRecord[] = [...input.rawSubmissions]
    .sort((a, b) => (Date.parse(b.submitted_at) || 0) - (Date.parse(a.submitted_at) || 0))
    .map((sub) => {
      const assignment = assignmentMap.get(normId(sub.assignment_id));
      const cls = assignment ? classMap.get(normId(assignment.class_id)) : undefined;
      const subjectName = cls ? subjectMap.get(normId(cls.subject_id))?.name || 'Môn học' : 'Môn học';
      const gradeNum = parseFiniteNumber(sub.score);
      const maxScoreNum = parseFiniteNumber(assignment?.max_score) ?? 10;

      return {
        id: normId(sub.id),
        assignmentId: normId(sub.assignment_id),
        assignmentTitle: assignment?.title || 'Bài tập',
        className: cls?.name || 'Lớp học',
        subjectName,
        submittedAt: sub.submitted_at,
        grade: gradeNum,
        maxScore: maxScoreNum,
        feedback: sub.feedback ?? null,
        status: sub.graded_at || gradeNum !== null ? 'graded' : sub.is_late ? 'late' : 'submitted',
      };
    });

  // Tính 4 chỉ số KPI thống nhất (chống chia cho 0 & tính chuẩn theo điểm chính thức từng đề)
  const gradedSummaries = examSummaries.filter((s) => s.finalScore !== null);
  const gradedExamCount = gradedSummaries.length;
  const passedExamCount = gradedSummaries.filter((s) => (s.finalScore ?? 0) >= 5.0).length;
  const failedExamCount = gradedExamCount - passedExamCount;
  const totalFinalScoreSum = gradedSummaries.reduce((sum, s) => sum + (s.finalScore ?? 0), 0);
  const averageExamScore =
    gradedExamCount > 0 ? Math.round((totalFinalScoreSum / gradedExamCount) * 10) / 10 : null;
  const passRate = gradedExamCount > 0 ? Math.round((passedExamCount / gradedExamCount) * 100) : 0;

  const gradedAttemptCount = examAttempts.filter((a) => a.totalScore !== null).length;
  const passedAttemptCount = examAttempts.filter(
    (a) => a.totalScore !== null && a.totalScore >= 5.0,
  ).length;
  const failedAttemptCount = examAttempts.filter(
    (a) => a.totalScore !== null && a.totalScore < 5.0,
  ).length;
  const pendingAttemptCount = examAttempts.filter(
    (a) => a.totalScore === null || a.status === 'pending_grading',
  ).length;

  return {
    examAttempts,
    examSummaries,
    examProgressByExamId,
    assignmentSubmissions,
    stats: {
      averageExamScore,
      averageExamScoreDisplay: averageExamScore !== null ? averageExamScore.toFixed(1) : '0.0',
      gradedExamCount,
      gradedAttemptCount,
      passedExamCount,
      failedExamCount,
      passRate,
      passedAttemptCount,
      failedAttemptCount,
      pendingAttemptCount,
      submittedAssignmentCount: assignmentSubmissions.length,
      totalAttemptCount: examAttempts.length,
      completedExamCount: submittedRecordsByExam.size,
    },
    hasError: false,
  };
}
