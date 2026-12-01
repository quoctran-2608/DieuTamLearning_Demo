import type { LessonPackage, LessonTabId } from '../content/types';
import type { FlashcardRating } from '../domain/flashcard';
import {
  evaluatePracticeAttempt,
  formatVndToMillionsInput,
  type CompletedPracticeAttempt,
  type PracticeDraft,
} from '../domain/practice';
import {
  evaluateQuizAttempt,
  type CompletedQuizAttempt,
  type QuizDraft,
  type QuizQuestionResponse,
  type QuizSelfCheckState,
} from '../domain/quiz';
import {
  addLocalCalendarDays,
  compareLocalDates,
  computeMilestoneAchievedDate,
  createInitialMilestones,
  getExpectedDayOffset,
  getScheduledPhasesFromLesson,
  getTodayLocalDate,
  isValidLocalDateString,
  type MilestoneRecord,
  type ReviewPhase,
  type ScheduledReviewPhase,
} from '../domain/review';
import type { GuidedStudyRecord } from './localStore';

export const VALID_LESSON_TABS: ReadonlySet<LessonTabId> = new Set<LessonTabId>([
  'bai-giang',
  'video',
  'so-do',
  'vi-du',
  'flashcard',
  'trac-nghiem',
  'thuc-hanh',
  'on-tap',
  'tra-cuu',
]);

export const VALID_REVIEW_PHASES: ReadonlySet<ReviewPhase> = new Set<ReviewPhase>([
  'T0',
  'D0',
  'D1',
  'D7',
  'D30',
  'extra',
]);

const VALID_MILESTONE_PHASES: ReadonlySet<'T0' | ScheduledReviewPhase> = new Set([
  'T0',
  'D0',
  'D1',
  'D7',
  'D30',
]);

const SAFE_ID_RE = /^[A-Za-z0-9._:-]{1,120}$/;

export interface RecordValidationOptions {
  /**
   * When true (boot loading of legacy Build 03 localStorage records), transparently migrates
   * pre-Patch-5C early milestone attempts to 'extra' (preserving history, removing from milestone)
   * and normalizes stale retake-overwritten actualDate. Never promotes any attempt to pass.
   * Defaults to false (strict mode for imports & integrity checks).
   */
  allowLegacyEarlyMigration?: boolean;
}

export interface RecordValidationResult {
  valid: boolean;
  record: GuidedStudyRecord | null;
  migratedFromBuild02: boolean;
  migratedLegacyEarlyAttempts: boolean;
  migrationNotes: string[];
  errors: string[];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptySafeId(value: unknown): value is string {
  return typeof value === 'string' && SAFE_ID_RE.test(value);
}

function isValidIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || value.trim().length < 10) return false;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed);
}

function isoToLocalDate(iso: string): string {
  const dt = new Date(iso);
  return getTodayLocalDate(dt);
}

function validateQuizResponses(
  rawResponses: unknown,
  lesson: LessonPackage,
  pathPrefix: string,
  errors: string[]
): Record<string, QuizQuestionResponse> | null {
  if (!isPlainObject(rawResponses)) {
    errors.push(`${pathPrefix}.responses phải là đối tượng hợp lệ.`);
    return null;
  }

  const quizById = new Map(lesson.quiz.map((q) => [q.id, q]));
  const result: Record<string, QuizQuestionResponse> = {};

  for (const [qId, val] of Object.entries(rawResponses)) {
    const q = quizById.get(qId);
    if (!q) {
      errors.push(`${pathPrefix}.responses chứa mã câu hỏi không tồn tại: ${qId}`);
      continue;
    }
    if (!isPlainObject(val)) {
      errors.push(`${pathPrefix}.responses.${qId} không hợp lệ.`);
      continue;
    }
    if (typeof val.explanationText !== 'string') {
      errors.push(`${pathPrefix}.responses.${qId}.explanationText phải là chuỗi.`);
      continue;
    }
    if (q.type === 'single_choice') {
      if (val.selectedOptionId !== undefined) {
        if (typeof val.selectedOptionId !== 'string') {
          errors.push(`${pathPrefix}.responses.${qId}.selectedOptionId không hợp lệ.`);
          continue;
        }
        const validOption = q.options.some((o) => o.id === val.selectedOptionId);
        if (!validOption) {
          errors.push(
            `${pathPrefix}.responses.${qId}.selectedOptionId (${val.selectedOptionId}) không thuộc câu hỏi.`
          );
          continue;
        }
      }
      result[qId] = {
        selectedOptionId: val.selectedOptionId,
        explanationText: val.explanationText,
      };
    } else {
      if (val.selectedOptionId !== undefined) {
        errors.push(`${pathPrefix}.responses.${qId} là câu tự đối chiếu, không được có selectedOptionId.`);
        continue;
      }
      result[qId] = {
        explanationText: val.explanationText,
      };
    }
  }

  return result;
}

function validateQuizSelfChecks(
  rawSelfChecks: unknown,
  lesson: LessonPackage,
  pathPrefix: string,
  errors: string[]
): Record<string, QuizSelfCheckState> | null {
  if (!isPlainObject(rawSelfChecks)) {
    errors.push(`${pathPrefix}.selfChecks phải là đối tượng hợp lệ.`);
    return null;
  }

  const quizById = new Map(lesson.quiz.map((q) => [q.id, q]));
  const result: Record<string, QuizSelfCheckState> = {};

  for (const [qId, val] of Object.entries(rawSelfChecks)) {
    const q = quizById.get(qId);
    if (!q) {
      errors.push(`${pathPrefix}.selfChecks chứa mã câu hỏi không tồn tại: ${qId}`);
      continue;
    }
    if (!isPlainObject(val)) {
      errors.push(`${pathPrefix}.selfChecks.${qId} không hợp lệ.`);
      continue;
    }
    const clean: QuizSelfCheckState = {};
    if (val.explanationConfirmed !== undefined) {
      if (typeof val.explanationConfirmed !== 'boolean') {
        errors.push(`${pathPrefix}.selfChecks.${qId}.explanationConfirmed phải là boolean.`);
        continue;
      }
      clean.explanationConfirmed = val.explanationConfirmed;
    }
    if (val.rubricConfirmed !== undefined) {
      if (
        !Array.isArray(val.rubricConfirmed) ||
        !val.rubricConfirmed.every((v) => typeof v === 'boolean')
      ) {
        errors.push(`${pathPrefix}.selfChecks.${qId}.rubricConfirmed phải là mảng boolean.`);
        continue;
      }
      if (q.type === 'self_check' && val.rubricConfirmed.length > q.rubric.length) {
        errors.push(`${pathPrefix}.selfChecks.${qId}.rubricConfirmed vượt quá số tiêu chí rubric.`);
        continue;
      }
      clean.rubricConfirmed = [...val.rubricConfirmed];
    }
    result[qId] = clean;
  }

  return result;
}

function validateQuizDraft(
  raw: unknown,
  lesson: LessonPackage,
  firstStudyLocalDate: string | null,
  errors: string[],
  onMigratedBuild02: () => void
): QuizDraft | null {
  if (raw === null || raw === undefined) return null;
  if (!isPlainObject(raw)) {
    errors.push('activeQuizDraft phải là đối tượng hoặc null.');
    return null;
  }

  if (!isNonEmptySafeId(raw.attemptId)) {
    errors.push('activeQuizDraft.attemptId không hợp lệ.');
  }

  let phase: ReviewPhase = 'extra';
  if (raw.phase === undefined) {
    onMigratedBuild02();
  } else if (typeof raw.phase === 'string' && VALID_REVIEW_PHASES.has(raw.phase as ReviewPhase)) {
    phase = raw.phase as ReviewPhase;
  } else {
    errors.push(`activeQuizDraft.phase không hợp lệ: ${String(raw.phase)}`);
  }

  if (
    (phase === 'D1' || phase === 'D7' || phase === 'D30') &&
    firstStudyLocalDate === null
  ) {
    errors.push(`activeQuizDraft.phase (${phase}) không thể tồn tại khi chưa chốt firstStudyLocalDate.`);
  }

  if (!isValidIsoTimestamp(raw.startedAt)) {
    errors.push('activeQuizDraft.startedAt không hợp lệ.');
  }
  if (typeof raw.assisted !== 'boolean') {
    errors.push('activeQuizDraft.assisted phải là boolean.');
  }
  if (typeof raw.shuffleOptions !== 'boolean') {
    errors.push('activeQuizDraft.shuffleOptions phải là boolean.');
  }
  if (raw.submittedAt !== null && !isValidIsoTimestamp(raw.submittedAt)) {
    errors.push('activeQuizDraft.submittedAt phải là ISO timestamp hoặc null.');
  }
  if (
    isValidIsoTimestamp(raw.startedAt) &&
    isValidIsoTimestamp(raw.submittedAt) &&
    Date.parse(raw.submittedAt) < Date.parse(raw.startedAt)
  ) {
    errors.push('activeQuizDraft.submittedAt không được sớm hơn startedAt.');
  }

  if (!isPlainObject(raw.optionOrderByQuestion)) {
    errors.push('activeQuizDraft.optionOrderByQuestion phải là đối tượng.');
  }

  const quizById = new Map(lesson.quiz.map((q) => [q.id, q]));
  const optionOrderByQuestion: Record<string, string[]> = {};
  if (isPlainObject(raw.optionOrderByQuestion)) {
    for (const [qId, optIds] of Object.entries(raw.optionOrderByQuestion)) {
      const q = quizById.get(qId);
      if (!q || q.type !== 'single_choice') {
        errors.push(`activeQuizDraft.optionOrderByQuestion chứa câu hỏi không hợp lệ: ${qId}`);
        continue;
      }
      if (!Array.isArray(optIds) || !optIds.every((id) => typeof id === 'string')) {
        errors.push(`activeQuizDraft.optionOrderByQuestion.${qId} không hợp lệ.`);
        continue;
      }
      const validIds = new Set(q.options.map((o) => o.id));
      const uniqueIds = new Set(optIds);
      if (
        optIds.length !== validIds.size ||
        uniqueIds.size !== validIds.size ||
        !optIds.every((id) => validIds.has(id))
      ) {
        errors.push(`activeQuizDraft.optionOrderByQuestion.${qId} không khớp danh sách lựa chọn.`);
        continue;
      }
      optionOrderByQuestion[qId] = [...optIds];
    }
  }

  const responses = validateQuizResponses(raw.responses, lesson, 'activeQuizDraft', errors);
  const selfChecks = validateQuizSelfChecks(raw.selfChecks, lesson, 'activeQuizDraft', errors);

  if (errors.length > 0 || !responses || !selfChecks) return null;

  return {
    attemptId: raw.attemptId as string,
    phase,
    startedAt: raw.startedAt as string,
    assisted: raw.assisted as boolean,
    shuffleOptions: raw.shuffleOptions as boolean,
    optionOrderByQuestion,
    responses,
    submittedAt: (raw.submittedAt as string | null) ?? null,
    selfChecks,
  };
}

function validateCompletedQuizAttempt(
  raw: unknown,
  index: number,
  lesson: LessonPackage,
  errors: string[],
  onMigratedBuild02: () => void
): CompletedQuizAttempt | null {
  const prefix = `quizAttempts[${index}]`;
  if (!isPlainObject(raw)) {
    errors.push(`${prefix} phải là đối tượng.`);
    return null;
  }

  if (!isNonEmptySafeId(raw.attemptId)) errors.push(`${prefix}.attemptId không hợp lệ.`);

  let phase: ReviewPhase = 'extra';
  if (raw.phase === undefined) {
    onMigratedBuild02();
  } else if (typeof raw.phase === 'string' && VALID_REVIEW_PHASES.has(raw.phase as ReviewPhase)) {
    phase = raw.phase as ReviewPhase;
  } else {
    errors.push(`${prefix}.phase không hợp lệ: ${String(raw.phase)}`);
  }

  const startOk = isValidIsoTimestamp(raw.startedAt);
  const submitOk = isValidIsoTimestamp(raw.submittedAt);
  const finalOk = isValidIsoTimestamp(raw.finalizedAt);

  if (!startOk) errors.push(`${prefix}.startedAt không hợp lệ.`);
  if (!submitOk) errors.push(`${prefix}.submittedAt không hợp lệ.`);
  if (!finalOk) errors.push(`${prefix}.finalizedAt không hợp lệ.`);

  if (startOk && submitOk && Date.parse(raw.submittedAt as string) < Date.parse(raw.startedAt as string)) {
    errors.push(`${prefix}.submittedAt không được sớm hơn startedAt.`);
  }
  if (submitOk && finalOk && Date.parse(raw.finalizedAt as string) < Date.parse(raw.submittedAt as string)) {
    errors.push(`${prefix}.finalizedAt không được sớm hơn submittedAt.`);
  }

  let finalizedLocalDate = '';
  if (raw.finalizedLocalDate === undefined) {
    if (finalOk) {
      finalizedLocalDate = isoToLocalDate(raw.finalizedAt as string);
      onMigratedBuild02();
    }
  } else if (isValidLocalDateString(raw.finalizedLocalDate)) {
    finalizedLocalDate = raw.finalizedLocalDate;
  } else {
    errors.push(`${prefix}.finalizedLocalDate không phải ngày YYYY-MM-DD hợp lệ.`);
  }

  if (typeof raw.assisted !== 'boolean') errors.push(`${prefix}.assisted phải là boolean.`);
  if (
    typeof raw.score !== 'number' ||
    !Number.isSafeInteger(raw.score) ||
    raw.score < 0 ||
    raw.score > lesson.review.maxScore
  ) {
    errors.push(`${prefix}.score vượt phạm vi hoặc không phải số nguyên hợp lệ.`);
  }
  if (raw.maxScore !== lesson.review.maxScore) {
    errors.push(
      `${prefix}.maxScore (${String(raw.maxScore)}) không khớp cấu hình bài học (${lesson.review.maxScore}).`
    );
  }
  if (typeof raw.hasCriticalError !== 'boolean') {
    errors.push(`${prefix}.hasCriticalError phải là boolean.`);
  }
  if (typeof raw.passedIndependent !== 'boolean') {
    errors.push(`${prefix}.passedIndependent phải là boolean.`);
  }

  const responses = validateQuizResponses(raw.responses, lesson, prefix, errors);
  const selfChecks = validateQuizSelfChecks(raw.selfChecks, lesson, prefix, errors);

  if (
    !responses ||
    !selfChecks ||
    typeof raw.assisted !== 'boolean' ||
    typeof raw.score !== 'number' ||
    typeof raw.hasCriticalError !== 'boolean' ||
    typeof raw.passedIndependent !== 'boolean'
  ) {
    return null;
  }

  // NEVER trust stored/imported score or passedIndependent — recompute from raw responses + selfChecks
  const recomputed = evaluateQuizAttempt(
    lesson.quiz,
    lesson.review,
    responses,
    selfChecks,
    raw.assisted
  );

  if (raw.score !== recomputed.score) {
    errors.push(
      `${prefix}.score (${raw.score}) không khớp điểm tính lại từ bài làm gốc (${recomputed.score}).`
    );
  }
  if (raw.hasCriticalError !== recomputed.hasCriticalError) {
    errors.push(`${prefix}.hasCriticalError không khớp kết quả tính lại từ bài làm gốc.`);
  }
  if (raw.passedIndependent !== recomputed.passedIndependent) {
    errors.push(
      `${prefix}.passedIndependent (${String(raw.passedIndependent)}) không khớp kết quả tính lại (${String(recomputed.passedIndependent)}).`
    );
  }

  if (errors.length > 0) return null;

  return {
    attemptId: raw.attemptId as string,
    phase,
    startedAt: raw.startedAt as string,
    submittedAt: raw.submittedAt as string,
    finalizedAt: raw.finalizedAt as string,
    finalizedLocalDate,
    assisted: raw.assisted,
    score: recomputed.score,
    maxScore: recomputed.maxScore,
    hasCriticalError: recomputed.hasCriticalError,
    passedIndependent: recomputed.passedIndependent,
    responses,
    selfChecks,
  };
}

function validatePracticeDraft(
  raw: unknown,
  lesson: LessonPackage,
  errors: string[]
): PracticeDraft | null {
  if (raw === null || raw === undefined) return null;
  if (!isPlainObject(raw)) {
    errors.push('activePracticeDraft phải là đối tượng hoặc null.');
    return null;
  }

  const practiceCase = lesson.cases.find((c) => c.mode === 'practice' && c.id === raw.caseId);
  if (!practiceCase) {
    errors.push(`activePracticeDraft.caseId không tồn tại trong bài học: ${String(raw.caseId)}`);
    return null;
  }
  const validRowIds = new Set(practiceCase.rows.map((r) => r.id));

  if (!isNonEmptySafeId(raw.attemptId)) errors.push('activePracticeDraft.attemptId không hợp lệ.');
  if (!isValidIsoTimestamp(raw.startedAt)) errors.push('activePracticeDraft.startedAt không hợp lệ.');
  if (typeof raw.assisted !== 'boolean') errors.push('activePracticeDraft.assisted phải là boolean.');
  if (raw.submittedAt !== null && !isValidIsoTimestamp(raw.submittedAt)) {
    errors.push('activePracticeDraft.submittedAt không hợp lệ.');
  }
  if (
    isValidIsoTimestamp(raw.startedAt) &&
    isValidIsoTimestamp(raw.submittedAt) &&
    Date.parse(raw.submittedAt) < Date.parse(raw.startedAt)
  ) {
    errors.push('activePracticeDraft.submittedAt không được sớm hơn startedAt.');
  }

  if (!Array.isArray(raw.selectedRowIds) || !raw.selectedRowIds.every((id) => typeof id === 'string')) {
    errors.push('activePracticeDraft.selectedRowIds phải là mảng chuỗi.');
  } else {
    const seen = new Set<string>();
    for (const rowId of raw.selectedRowIds) {
      if (!validRowIds.has(rowId)) {
        errors.push(`activePracticeDraft.selectedRowIds chứa dòng không tồn tại: ${rowId}`);
      }
      if (seen.has(rowId)) {
        errors.push(`activePracticeDraft.selectedRowIds chứa dòng trùng lặp: ${rowId}`);
      }
      seen.add(rowId);
    }
  }

  const stringFields = [
    'baseDebtMillionsInput',
    'exclusionReasonText',
    'threeGatesText',
    'variantDebtMillionsInput',
    'variantReasonText',
  ] as const;
  for (const field of stringFields) {
    if (typeof raw[field] !== 'string') {
      errors.push(`activePracticeDraft.${field} phải là chuỗi.`);
    }
  }

  if (
    !Array.isArray(raw.rubricConfirmed) ||
    !raw.rubricConfirmed.every((v) => typeof v === 'boolean') ||
    raw.rubricConfirmed.length !== lesson.review.practiceRubric.length
  ) {
    errors.push('activePracticeDraft.rubricConfirmed không khớp số lượng tiêu chí rubric.');
  }

  if (errors.length > 0) return null;

  return {
    attemptId: raw.attemptId as string,
    caseId: raw.caseId as string,
    startedAt: raw.startedAt as string,
    assisted: raw.assisted as boolean,
    selectedRowIds: [...(raw.selectedRowIds as string[])],
    baseDebtMillionsInput: raw.baseDebtMillionsInput as string,
    exclusionReasonText: raw.exclusionReasonText as string,
    threeGatesText: raw.threeGatesText as string,
    variantDebtMillionsInput: raw.variantDebtMillionsInput as string,
    variantReasonText: raw.variantReasonText as string,
    submittedAt: (raw.submittedAt as string | null) ?? null,
    rubricConfirmed: [...(raw.rubricConfirmed as boolean[])],
  };
}

function validateCompletedPracticeAttempt(
  raw: unknown,
  index: number,
  lesson: LessonPackage,
  errors: string[],
  onMigratedBuild02: () => void
): CompletedPracticeAttempt | null {
  const prefix = `practiceAttempts[${index}]`;
  if (!isPlainObject(raw)) {
    errors.push(`${prefix} phải là đối tượng.`);
    return null;
  }

  const practiceCase = lesson.cases.find((c) => c.mode === 'practice' && c.id === raw.caseId);
  if (!practiceCase) {
    errors.push(`${prefix}.caseId không hợp lệ: ${String(raw.caseId)}`);
    return null;
  }
  const validRowIds = new Set(practiceCase.rows.map((r) => r.id));

  if (!isNonEmptySafeId(raw.attemptId)) errors.push(`${prefix}.attemptId không hợp lệ.`);

  const startOk = isValidIsoTimestamp(raw.startedAt);
  const submitOk = isValidIsoTimestamp(raw.submittedAt);
  const finalOk = isValidIsoTimestamp(raw.finalizedAt);

  if (!startOk) errors.push(`${prefix}.startedAt không hợp lệ.`);
  if (!submitOk) errors.push(`${prefix}.submittedAt không hợp lệ.`);
  if (!finalOk) errors.push(`${prefix}.finalizedAt không hợp lệ.`);

  if (startOk && submitOk && Date.parse(raw.submittedAt as string) < Date.parse(raw.startedAt as string)) {
    errors.push(`${prefix}.submittedAt không được sớm hơn startedAt.`);
  }
  if (submitOk && finalOk && Date.parse(raw.finalizedAt as string) < Date.parse(raw.submittedAt as string)) {
    errors.push(`${prefix}.finalizedAt không được sớm hơn submittedAt.`);
  }

  let finalizedLocalDate = '';
  if (raw.finalizedLocalDate === undefined) {
    if (finalOk) {
      finalizedLocalDate = isoToLocalDate(raw.finalizedAt as string);
      onMigratedBuild02();
    }
  } else if (isValidLocalDateString(raw.finalizedLocalDate)) {
    finalizedLocalDate = raw.finalizedLocalDate;
  } else {
    errors.push(`${prefix}.finalizedLocalDate không phải ngày YYYY-MM-DD hợp lệ.`);
  }

  if (typeof raw.assisted !== 'boolean') errors.push(`${prefix}.assisted phải là boolean.`);
  if (!Array.isArray(raw.selectedRowIds) || !raw.selectedRowIds.every((id) => typeof id === 'string')) {
    errors.push(`${prefix}.selectedRowIds phải là mảng chuỗi.`);
  } else {
    const seen = new Set<string>();
    for (const rowId of raw.selectedRowIds) {
      if (!validRowIds.has(rowId)) {
        errors.push(`${prefix}.selectedRowIds chứa dòng không tồn tại: ${rowId}`);
      }
      if (seen.has(rowId)) {
        errors.push(`${prefix}.selectedRowIds chứa dòng trùng lặp: ${rowId}`);
      }
      seen.add(rowId);
    }
  }

  const validNullableVnd = (v: unknown, field: string): number | null => {
    if (v === null) return null;
    if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0) {
      errors.push(`${prefix}.${field} phải là số nguyên VND >= 0 hoặc null.`);
      return null;
    }
    return v;
  };

  const baseDebtVnd = validNullableVnd(raw.baseDebtVnd, 'baseDebtVnd');
  const variantDebtVnd = validNullableVnd(raw.variantDebtVnd, 'variantDebtVnd');

  if (typeof raw.exclusionReasonText !== 'string') {
    errors.push(`${prefix}.exclusionReasonText phải là chuỗi.`);
  }
  if (typeof raw.threeGatesText !== 'string') {
    errors.push(`${prefix}.threeGatesText phải là chuỗi.`);
  }
  if (typeof raw.variantReasonText !== 'string') {
    errors.push(`${prefix}.variantReasonText phải là chuỗi.`);
  }

  if (
    !Array.isArray(raw.rubricConfirmed) ||
    !raw.rubricConfirmed.every((v) => typeof v === 'boolean') ||
    raw.rubricConfirmed.length !== lesson.review.practiceRubric.length
  ) {
    errors.push(`${prefix}.rubricConfirmed không khớp số tiêu chí rubric.`);
  }

  if (
    typeof raw.rubricScore !== 'number' ||
    !Number.isSafeInteger(raw.rubricScore) ||
    raw.rubricScore < 0 ||
    raw.rubricScore > lesson.review.practiceMax
  ) {
    errors.push(`${prefix}.rubricScore không hợp lệ.`);
  }
  if (raw.rubricMax !== lesson.review.practiceMax) {
    errors.push(`${prefix}.rubricMax không khớp cấu hình bài học.`);
  }
  if (typeof raw.hasCriticalError !== 'boolean') {
    errors.push(`${prefix}.hasCriticalError phải là boolean.`);
  }
  if (typeof raw.passedIndependent !== 'boolean') {
    errors.push(`${prefix}.passedIndependent phải là boolean.`);
  }

  if (errors.length > 0) return null;

  const virtualDraft: PracticeDraft = {
    attemptId: raw.attemptId as string,
    caseId: raw.caseId as string,
    startedAt: raw.startedAt as string,
    assisted: raw.assisted as boolean,
    selectedRowIds: raw.selectedRowIds as string[],
    baseDebtMillionsInput: formatVndToMillionsInput(baseDebtVnd),
    exclusionReasonText: raw.exclusionReasonText as string,
    threeGatesText: raw.threeGatesText as string,
    variantDebtMillionsInput: formatVndToMillionsInput(variantDebtVnd),
    variantReasonText: raw.variantReasonText as string,
    submittedAt: raw.submittedAt as string,
    rubricConfirmed: raw.rubricConfirmed as boolean[],
  };

  const recomputed = evaluatePracticeAttempt(practiceCase, lesson.review, virtualDraft);

  if (raw.rubricScore !== recomputed.rubricScore) {
    errors.push(
      `${prefix}.rubricScore (${String(raw.rubricScore)}) không khớp điểm tính lại (${recomputed.rubricScore}).`
    );
  }
  if (raw.hasCriticalError !== recomputed.hasCriticalError) {
    errors.push(`${prefix}.hasCriticalError không khớp kết quả tính lại từ bài làm gốc.`);
  }
  if (raw.passedIndependent !== recomputed.passedIndependent) {
    errors.push(
      `${prefix}.passedIndependent (${String(raw.passedIndependent)}) không khớp kết quả tính lại (${String(recomputed.passedIndependent)}).`
    );
  }

  if (errors.length > 0) return null;

  return {
    attemptId: raw.attemptId as string,
    caseId: raw.caseId as string,
    startedAt: raw.startedAt as string,
    submittedAt: raw.submittedAt as string,
    finalizedAt: raw.finalizedAt as string,
    finalizedLocalDate,
    assisted: raw.assisted as boolean,
    selectedRowIds: [...(raw.selectedRowIds as string[])],
    baseDebtVnd,
    variantDebtVnd,
    exclusionReasonText: raw.exclusionReasonText as string,
    threeGatesText: raw.threeGatesText as string,
    variantReasonText: raw.variantReasonText as string,
    rubricConfirmed: [...(raw.rubricConfirmed as boolean[])],
    rubricScore: recomputed.rubricScore,
    rubricMax: recomputed.rubricMax,
    hasCriticalError: recomputed.hasCriticalError,
    passedIndependent: recomputed.passedIndependent,
  };
}

function validateMilestonesAndPhaseIntegrity(
  rawMilestones: unknown,
  lesson: LessonPackage,
  firstStudyLocalDate: string | null,
  quizAttempts: CompletedQuizAttempt[],
  options: RecordValidationOptions,
  errors: string[],
  migrationNotes: string[],
  onMigratedBuild02: () => void,
  onMigratedLegacyEarly: () => void
): { milestones: MilestoneRecord[]; quizAttempts: CompletedQuizAttempt[] } {
  const allowLegacyEarlyMigration = Boolean(options.allowLegacyEarlyMigration);
  const mutableAttempts = quizAttempts.map((a) => ({ ...a }));
  const attemptById = new Map(mutableAttempts.map((a) => [a.attemptId, a]));

  const expectedScheduledMap = new Map<ScheduledReviewPhase, { dayOffset: number; scheduledDate: string | null }>();
  for (const { phase, dayOffset } of getScheduledPhasesFromLesson(lesson)) {
    expectedScheduledMap.set(phase, {
      dayOffset,
      scheduledDate: firstStudyLocalDate ? addLocalCalendarDays(firstStudyLocalDate, dayOffset) : null,
    });
  }

  // First check standalone quizAttempts phase vs firstStudyLocalDate + scheduledDate
  for (const attempt of mutableAttempts) {
    if (attempt.phase === 'T0' || attempt.phase === 'extra') continue;
    const expected = expectedScheduledMap.get(attempt.phase);
    if (!expected) {
      errors.push(`quizAttempt ${attempt.attemptId} có phase ${attempt.phase} không thuộc cấu hình bài học.`);
      continue;
    }
    if (firstStudyLocalDate === null || expected.scheduledDate === null) {
      errors.push(
        `quizAttempt ${attempt.attemptId} thuộc mốc ${attempt.phase} nhưng chưa có firstStudyLocalDate.`
      );
      continue;
    }
    if (compareLocalDates(attempt.finalizedLocalDate, expected.scheduledDate) < 0) {
      if (allowLegacyEarlyMigration) {
        const origPhase = attempt.phase;
        attempt.phase = 'extra';
        onMigratedLegacyEarly();
        migrationNotes.push(
          `Đã giữ lịch sử lượt ${attempt.attemptId} (hoàn tất ngày ${attempt.finalizedLocalDate}, trước hạn mốc ${origPhase} ngày ${expected.scheduledDate}) nhưng chuyển sang chế độ 'extra' và loại khỏi mốc ${origPhase}.`
        );
      } else {
        errors.push(
          `quizAttempt ${attempt.attemptId} (mốc ${attempt.phase}) có ngày hoàn tất ${attempt.finalizedLocalDate} sớm hơn ngày mở mốc ${expected.scheduledDate}.`
        );
      }
    }
  }

  if (rawMilestones === undefined) {
    onMigratedBuild02();
    return {
      milestones: createInitialMilestones(lesson),
      quizAttempts: mutableAttempts,
    };
  }
  if (!Array.isArray(rawMilestones)) {
    errors.push('milestones phải là mảng.');
    return { milestones: [], quizAttempts: mutableAttempts };
  }

  const seenPhases = new Set<string>();
  const usedAttemptIdsAcrossMilestones = new Set<string>();
  const validated: MilestoneRecord[] = [];

  for (let i = 0; i < rawMilestones.length; i++) {
    const m = rawMilestones[i];
    const prefix = `milestones[${i}]`;
    if (!isPlainObject(m)) {
      errors.push(`${prefix} phải là đối tượng.`);
      continue;
    }
    if (
      typeof m.phase !== 'string' ||
      !VALID_MILESTONE_PHASES.has(m.phase as 'T0' | ScheduledReviewPhase)
    ) {
      errors.push(`${prefix}.phase không hợp lệ: ${String(m.phase)}`);
      continue;
    }
    const phase = m.phase as 'T0' | ScheduledReviewPhase;
    if (seenPhases.has(phase)) {
      errors.push(`${prefix}.phase bị trùng lặp: ${phase}`);
      continue;
    }
    seenPhases.add(phase);

    // Strictly validate dayOffset against lesson.review.intervalDays (no self-tampering)
    const expectedOffset = getExpectedDayOffset(lesson, phase);
    if (phase !== 'T0' && expectedOffset === null) {
      errors.push(`${prefix}.phase (${phase}) không thuộc cấu hình review.intervalDays của bài học.`);
      continue;
    }
    if (m.dayOffset !== expectedOffset) {
      errors.push(
        `${prefix}.dayOffset (${String(m.dayOffset)}) không khớp cấu hình bài học (${String(expectedOffset)}).`
      );
    }

    // Strictly validate scheduledDate === firstStudyLocalDate + offset (or null when unstarted / T0)
    const expectedScheduledDate =
      phase === 'T0' || firstStudyLocalDate === null || expectedOffset === null
        ? null
        : addLocalCalendarDays(firstStudyLocalDate, expectedOffset);

    if (m.scheduledDate !== null && !isValidLocalDateString(m.scheduledDate)) {
      errors.push(`${prefix}.scheduledDate không phải ngày YYYY-MM-DD hợp lệ.`);
    } else if (m.scheduledDate !== expectedScheduledDate) {
      errors.push(
        `${prefix}.scheduledDate (${String(m.scheduledDate)}) không khớp ngày dự kiến tính từ ngày bắt đầu (${String(expectedScheduledDate)}).`
      );
    }

    if (m.actualDate !== null && !isValidLocalDateString(m.actualDate)) {
      errors.push(`${prefix}.actualDate không phải ngày YYYY-MM-DD hợp lệ.`);
    }
    if (typeof m.skipped !== 'boolean') errors.push(`${prefix}.skipped phải là boolean.`);
    if (typeof m.missed !== 'boolean') errors.push(`${prefix}.missed phải là boolean.`);

    if (!Array.isArray(m.attemptIds) || !m.attemptIds.every((id) => typeof id === 'string')) {
      errors.push(`${prefix}.attemptIds phải là mảng chuỗi.`);
      continue;
    }

    const localIds = new Set<string>();
    const keptAttemptIds: string[] = [];

    for (const aid of m.attemptIds) {
      const attempt = attemptById.get(aid);
      if (!attempt) {
        errors.push(`${prefix}.attemptIds tham chiếu attemptId không tồn tại trong lịch sử: ${aid}`);
        continue;
      }
      if (localIds.has(aid)) {
        errors.push(`${prefix}.attemptIds chứa attemptId trùng lặp: ${aid}`);
        continue;
      }
      if (usedAttemptIdsAcrossMilestones.has(aid)) {
        errors.push(`attemptId ${aid} bị dùng lại cho nhiều mốc ôn tập khác nhau.`);
        continue;
      }
      localIds.add(aid);
      usedAttemptIdsAcrossMilestones.add(aid);

      // If legacy early migration demoted this attempt to 'extra', remove from milestone cleanly
      if (allowLegacyEarlyMigration && attempt.phase === 'extra') {
        continue;
      }

      // Attempt phase MUST match milestone phase!
      if (attempt.phase !== phase) {
        errors.push(
          `${prefix}.attemptIds chứa lượt ${aid} có phase "${attempt.phase}" không khớp mốc "${phase}".`
        );
        continue;
      }

      // Scheduled milestone attempt date MUST NOT be before scheduledDate
      if (
        phase !== 'T0' &&
        expectedScheduledDate !== null &&
        compareLocalDates(attempt.finalizedLocalDate, expectedScheduledDate) < 0
      ) {
        errors.push(
          `${prefix}.attemptIds chứa lượt ${aid} hoàn tất ngày ${attempt.finalizedLocalDate} trước hạn mở mốc ${expectedScheduledDate}.`
        );
        continue;
      }

      keptAttemptIds.push(aid);
    }

    const milestoneDraft: MilestoneRecord = {
      phase,
      dayOffset: expectedOffset,
      scheduledDate: expectedScheduledDate,
      actualDate: (m.actualDate as string | null) ?? null,
      attemptIds: keptAttemptIds,
      skipped: Boolean(m.skipped),
      missed: Boolean(m.missed),
    };

    // Validate actualDate consistency against FIRST valid passing independent attempt (or T0 first attempt)
    const computedAchievedDate = computeMilestoneAchievedDate(milestoneDraft, mutableAttempts);

    if (milestoneDraft.actualDate !== null) {
      if (
        phase !== 'T0' &&
        expectedScheduledDate !== null &&
        compareLocalDates(milestoneDraft.actualDate, expectedScheduledDate) < 0
      ) {
        if (allowLegacyEarlyMigration) {
          milestoneDraft.actualDate = computedAchievedDate;
          onMigratedLegacyEarly();
          migrationNotes.push(
            `Đã điều chỉnh ngày hoàn thành của mốc ${phase} theo lượt đạt độc lập hợp lệ đầu tiên (${computedAchievedDate ?? 'chưa đạt'}).`
          );
        } else {
          errors.push(
            `${prefix}.actualDate (${milestoneDraft.actualDate}) sớm hơn ngày mở mốc ${expectedScheduledDate}.`
          );
        }
      } else if (milestoneDraft.actualDate !== computedAchievedDate) {
        if (allowLegacyEarlyMigration) {
          milestoneDraft.actualDate = computedAchievedDate;
          onMigratedLegacyEarly();
          migrationNotes.push(
            `Đã chuẩn hóa ngày đạt của mốc ${phase} từ dữ liệu lượt làm thực tế (${computedAchievedDate ?? 'chưa đạt'}).`
          );
        } else {
          errors.push(
            `${prefix}.actualDate (${milestoneDraft.actualDate}) không khớp ngày đạt của lượt độc lập hợp lệ đầu tiên (${String(computedAchievedDate)}).`
          );
        }
      }
    } else if (computedAchievedDate !== null) {
      if (allowLegacyEarlyMigration) {
        milestoneDraft.actualDate = computedAchievedDate;
      } else {
        errors.push(
          `${prefix}.actualDate đang rỗng nhưng có lượt đạt độc lập hợp lệ ngày ${computedAchievedDate}.`
        );
      }
    }

    validated.push(milestoneDraft);
  }

  return {
    milestones: validated,
    quizAttempts: mutableAttempts,
  };
}

/**
 * Deep typed validator + Build 02 & optional legacy Patch-5C migrator for GuidedStudyRecord.
 * Never trusts stored/imported scores, passedIndependent flags, or milestone dates; recomputes from raw data.
 */
export function validateGuidedStudyRecord(
  raw: unknown,
  lesson: LessonPackage,
  expectedProfile: string,
  options: RecordValidationOptions = {}
): RecordValidationResult {
  const errors: string[] = [];
  const migrationNotes: string[] = [];
  let migratedFromBuild02 = false;
  let migratedLegacyEarlyAttempts = false;

  const markMigratedBuild02 = () => {
    migratedFromBuild02 = true;
  };
  const markMigratedLegacyEarly = () => {
    migratedLegacyEarlyAttempts = true;
  };

  if (!isPlainObject(raw)) {
    return {
      valid: false,
      record: null,
      migratedFromBuild02: false,
      migratedLegacyEarlyAttempts: false,
      migrationNotes: [],
      errors: ['Dữ liệu tiến độ không phải đối tượng JSON hợp lệ.'],
    };
  }

  if (raw.recordVersion !== 1) {
    errors.push(`recordVersion không được hỗ trợ: ${String(raw.recordVersion)} (yêu cầu 1).`);
  }
  if (!isNonEmptySafeId(raw.profile) || raw.profile !== expectedProfile) {
    errors.push(`profile không khớp (${String(raw.profile)} !== ${expectedProfile}).`);
  }
  if (raw.courseId !== lesson.courseId) {
    errors.push(`courseId không khớp (${String(raw.courseId)} !== ${lesson.courseId}).`);
  }
  if (raw.lessonId !== lesson.id) {
    errors.push(`lessonId không khớp (${String(raw.lessonId)} !== ${lesson.id}).`);
  }
  if (raw.contentVersion !== lesson.contentVersion) {
    errors.push(`contentVersion không khớp (${String(raw.contentVersion)} !== ${lesson.contentVersion}).`);
  }

  const validSectionIds = new Set(lesson.sections.map((s) => s.id));
  const readSectionIds: string[] = [];
  if (!Array.isArray(raw.readSectionIds) || !raw.readSectionIds.every((id) => typeof id === 'string')) {
    errors.push('readSectionIds phải là mảng chuỗi.');
  } else {
    const seen = new Set<string>();
    for (const sid of raw.readSectionIds) {
      if (!validSectionIds.has(sid)) {
        errors.push(`readSectionIds chứa mục bài giảng không tồn tại: ${sid}`);
      } else if (!seen.has(sid)) {
        seen.add(sid);
        readSectionIds.push(sid);
      }
    }
  }

  if (typeof raw.videoMarkedWatched !== 'boolean') {
    errors.push('videoMarkedWatched phải là boolean.');
  }

  if (typeof raw.lastTab !== 'string' || !VALID_LESSON_TABS.has(raw.lastTab as LessonTabId)) {
    errors.push(`lastTab không thuộc danh sách tab hợp lệ: ${String(raw.lastTab)}`);
  }

  const validCardIds = new Set(lesson.flashcards.map((c) => c.id));
  const flashcardRatings: Record<string, FlashcardRating> = {};
  if (!isPlainObject(raw.flashcardRatings)) {
    errors.push('flashcardRatings phải là đối tượng.');
  } else {
    for (const [cardId, rating] of Object.entries(raw.flashcardRatings)) {
      if (!validCardIds.has(cardId)) {
        errors.push(`flashcardRatings chứa mã thẻ không tồn tại: ${cardId}`);
      } else if (rating !== 'remembered' && rating !== 'needs_review') {
        errors.push(`flashcardRatings.${cardId} có giá trị không hợp lệ: ${String(rating)}`);
      } else {
        flashcardRatings[cardId] = rating;
      }
    }
  }

  if (typeof raw.updatedAt !== 'string' || (raw.updatedAt !== '' && !isValidIsoTimestamp(raw.updatedAt))) {
    errors.push('updatedAt phải là chuỗi rỗng hoặc ISO timestamp hợp lệ.');
  }

  let firstStudyLocalDate: string | null = null;
  if (raw.firstStudyLocalDate === undefined) {
    markMigratedBuild02();
    firstStudyLocalDate = null;
  } else if (raw.firstStudyLocalDate === null) {
    firstStudyLocalDate = null;
  } else if (isValidLocalDateString(raw.firstStudyLocalDate)) {
    firstStudyLocalDate = raw.firstStudyLocalDate;
  } else {
    errors.push(`firstStudyLocalDate không phải ngày YYYY-MM-DD hợp lệ: ${String(raw.firstStudyLocalDate)}`);
  }

  const activeQuizDraft = validateQuizDraft(
    raw.activeQuizDraft,
    lesson,
    firstStudyLocalDate,
    errors,
    markMigratedBuild02
  );
  const activePracticeDraft = validatePracticeDraft(raw.activePracticeDraft, lesson, errors);

  if (
    activeQuizDraft &&
    activeQuizDraft.submittedAt === null &&
    activePracticeDraft &&
    activePracticeDraft.submittedAt === null
  ) {
    errors.push('Không được tồn tại đồng thời hai lượt nháp chưa nộp (quiz và thực hành).');
  }

  // Unique attemptId across ALL quizAttempts, practiceAttempts, activeQuizDraft, activePracticeDraft
  const seenAttemptIds = new Set<string>();
  const quizAttempts: CompletedQuizAttempt[] = [];
  if (!Array.isArray(raw.quizAttempts)) {
    errors.push('quizAttempts phải là mảng.');
  } else {
    for (let i = 0; i < raw.quizAttempts.length; i++) {
      const attempt = validateCompletedQuizAttempt(
        raw.quizAttempts[i],
        i,
        lesson,
        errors,
        markMigratedBuild02
      );
      if (attempt) {
        if (seenAttemptIds.has(attempt.attemptId)) {
          errors.push(`quizAttempts chứa attemptId trùng lặp: ${attempt.attemptId}`);
        } else {
          seenAttemptIds.add(attempt.attemptId);
          quizAttempts.push(attempt);
        }
      }
    }
  }

  const practiceAttempts: CompletedPracticeAttempt[] = [];
  if (!Array.isArray(raw.practiceAttempts)) {
    errors.push('practiceAttempts phải là mảng.');
  } else {
    for (let i = 0; i < raw.practiceAttempts.length; i++) {
      const attempt = validateCompletedPracticeAttempt(
        raw.practiceAttempts[i],
        i,
        lesson,
        errors,
        markMigratedBuild02
      );
      if (attempt) {
        if (seenAttemptIds.has(attempt.attemptId)) {
          errors.push(`practiceAttempts chứa attemptId trùng lặp: ${attempt.attemptId}`);
        } else {
          seenAttemptIds.add(attempt.attemptId);
          practiceAttempts.push(attempt);
        }
      }
    }
  }

  if (activeQuizDraft) {
    if (seenAttemptIds.has(activeQuizDraft.attemptId)) {
      errors.push(`activeQuizDraft.attemptId (${activeQuizDraft.attemptId}) trùng với lượt đã chốt trong lịch sử.`);
    } else {
      seenAttemptIds.add(activeQuizDraft.attemptId);
    }
  }
  if (activePracticeDraft) {
    if (seenAttemptIds.has(activePracticeDraft.attemptId)) {
      errors.push(`activePracticeDraft.attemptId (${activePracticeDraft.attemptId}) trùng với lượt khác.`);
    } else {
      seenAttemptIds.add(activePracticeDraft.attemptId);
    }
  }

  const { milestones, quizAttempts: normalizedQuizAttempts } = validateMilestonesAndPhaseIntegrity(
    raw.milestones,
    lesson,
    firstStudyLocalDate,
    quizAttempts,
    options,
    errors,
    migrationNotes,
    markMigratedBuild02,
    markMigratedLegacyEarly
  );

  if (errors.length > 0) {
    return {
      valid: false,
      record: null,
      migratedFromBuild02: false,
      migratedLegacyEarlyAttempts: false,
      migrationNotes: [],
      errors,
    };
  }

  return {
    valid: true,
    migratedFromBuild02,
    migratedLegacyEarlyAttempts,
    migrationNotes,
    errors: [],
    record: {
      recordVersion: 1,
      profile: expectedProfile,
      courseId: lesson.courseId,
      lessonId: lesson.id,
      contentVersion: lesson.contentVersion,
      readSectionIds,
      videoMarkedWatched: raw.videoMarkedWatched as boolean,
      lastTab: raw.lastTab as LessonTabId,
      flashcardRatings,
      firstStudyLocalDate,
      milestones,
      activeQuizDraft,
      quizAttempts: normalizedQuizAttempts,
      activePracticeDraft,
      practiceAttempts,
      updatedAt: raw.updatedAt as string,
    },
  };
}
