import type { LessonPackage } from '../content/types';
import type { CompletedQuizAttempt } from './quiz';
import type { CompletedPracticeAttempt } from './practice';

export type ReviewPhase = 'T0' | 'D0' | 'D1' | 'D7' | 'D30' | 'extra';
export type ScheduledReviewPhase = 'D0' | 'D1' | 'D7' | 'D30';

export type MilestoneStatus =
  | 'unscheduled'
  | 'upcoming'
  | 'due'
  | 'overdue'
  | 'completed_on_time'
  | 'completed_late'
  | 'attempted_not_passed'
  | 'skipped'
  | 'missed';

export interface MilestoneRecord {
  phase: 'T0' | ScheduledReviewPhase;
  dayOffset: number | null;
  scheduledDate: string | null;
  actualDate: string | null;
  attemptIds: string[];
  skipped: boolean;
  missed: boolean;
}

export interface ComputedMilestoneView extends MilestoneRecord {
  status: MilestoneStatus;
  bestIndependentScore: number | null;
  latestAttempt: CompletedQuizAttempt | null;
  passedIndependent: boolean;
}

export type LessonLearningStatus =
  | 'chua_hoc'
  | 'dang_hoc'
  | 'can_on'
  | 'dat_nguong_pilot';

export interface LessonReviewSummary {
  firstStudyLocalDate: string | null;
  learningStatus: LessonLearningStatus;
  learningStatusLabel: string;
  milestones: ComputedMilestoneView[];
  dueOrOverduePhases: ScheduledReviewPhase[];
  d0Passed: boolean;
  d1Passed: boolean;
  practiceRequired: boolean;
  practicePassed: boolean;
  pilotThresholdMet: boolean;
  d7Retention: MilestoneStatus;
  d30Retention: MilestoneStatus;
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidLocalDateString(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = ISO_DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const check = new Date(year, month - 1, day);
  return (
    check.getFullYear() === year &&
    check.getMonth() === month - 1 &&
    check.getDate() === day
  );
}

export function getTodayLocalDate(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Pure local calendar date addition (never adds 86400000ms), safe across DST,
 * month-end, leap years, and year boundaries.
 */
export function addLocalCalendarDays(baseLocalDate: string, days: number): string {
  if (!isValidLocalDateString(baseLocalDate) || !Number.isSafeInteger(days)) {
    throw new Error(`Ngày hoặc số ngày cộng không hợp lệ: ${baseLocalDate}, ${days}`);
  }
  const [y, m, d] = baseLocalDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  const ry = dt.getFullYear();
  const rm = String(dt.getMonth() + 1).padStart(2, '0');
  const rd = String(dt.getDate()).padStart(2, '0');
  return `${ry}-${rm}-${rd}`;
}

export function compareLocalDates(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

export function dayOffsetToPhase(day: number): ScheduledReviewPhase {
  if (day === 0) return 'D0';
  if (day === 1) return 'D1';
  if (day === 7) return 'D7';
  return 'D30';
}

export function getScheduledPhasesFromLesson(lesson: LessonPackage): Array<{
  phase: ScheduledReviewPhase;
  dayOffset: number;
}> {
  const sorted = [...lesson.review.intervalDays].sort((a, b) => a - b);
  return sorted.map((dayOffset) => ({
    phase: dayOffsetToPhase(dayOffset),
    dayOffset,
  }));
}

export function createInitialMilestones(lesson: LessonPackage): MilestoneRecord[] {
  const t0: MilestoneRecord = {
    phase: 'T0',
    dayOffset: null,
    scheduledDate: null,
    actualDate: null,
    attemptIds: [],
    skipped: false,
    missed: false,
  };
  const scheduled = getScheduledPhasesFromLesson(lesson).map(({ phase, dayOffset }) => ({
    phase,
    dayOffset,
    scheduledDate: null,
    actualDate: null,
    attemptIds: [],
    skipped: false,
    missed: false,
  }));
  return [t0, ...scheduled];
}

export function scheduleMilestonesFromStartDate(
  lesson: LessonPackage,
  existing: MilestoneRecord[],
  firstStudyLocalDate: string
): MilestoneRecord[] {
  if (!isValidLocalDateString(firstStudyLocalDate)) {
    throw new Error(`firstStudyLocalDate không hợp lệ: ${firstStudyLocalDate}`);
  }
  const byPhase = new Map(existing.map((m) => [m.phase, m]));
  const base = createInitialMilestones(lesson);

  return base.map((template) => {
    const prev = byPhase.get(template.phase);
    const scheduledDate =
      template.dayOffset !== null
        ? addLocalCalendarDays(firstStudyLocalDate, template.dayOffset)
        : null;

    if (!prev) {
      return { ...template, scheduledDate };
    }
    return {
      ...prev,
      dayOffset: template.dayOffset,
      // Keep original scheduledDate once set, or compute from locked firstStudyLocalDate
      scheduledDate: prev.scheduledDate ?? scheduledDate,
    };
  });
}

export function evaluateLessonReviewSummary(
  lesson: LessonPackage,
  firstStudyLocalDate: string | null,
  milestones: MilestoneRecord[],
  quizAttempts: CompletedQuizAttempt[],
  practiceAttempts: CompletedPracticeAttempt[],
  todayLocalDate: string = getTodayLocalDate()
): LessonReviewSummary {
  const attemptById = new Map(quizAttempts.map((a) => [a.attemptId, a]));
  const normalizedMilestones = firstStudyLocalDate
    ? scheduleMilestonesFromStartDate(lesson, milestones, firstStudyLocalDate)
    : createInitialMilestones(lesson).map((tpl) => {
        const existing = milestones.find((m) => m.phase === tpl.phase);
        return existing ? { ...tpl, ...existing } : tpl;
      });

  const computedMilestones: ComputedMilestoneView[] = normalizedMilestones.map((m) => {
    const linkedAttempts = m.attemptIds
      .map((id) => attemptById.get(id))
      .filter((a): a is CompletedQuizAttempt => Boolean(a));

    const latestAttempt =
      linkedAttempts.length > 0 ? linkedAttempts[linkedAttempts.length - 1] : null;
    const independentAttempts = linkedAttempts.filter((a) => !a.assisted);
    const passingIndependent = independentAttempts.find((a) => a.passedIndependent) ?? null;
    const bestIndependentScore =
      independentAttempts.length > 0
        ? Math.max(...independentAttempts.map((a) => a.score))
        : null;

    let status: MilestoneStatus = 'unscheduled';

    if (m.phase === 'T0') {
      if (m.skipped) {
        status = 'skipped';
      } else if (linkedAttempts.length > 0) {
        status = 'completed_on_time';
      } else {
        status = 'unscheduled';
      }
    } else if (!m.scheduledDate) {
      status = 'unscheduled';
    } else if (passingIndependent) {
      const doneDate = m.actualDate ?? passingIndependent.finalizedLocalDate;
      status =
        doneDate && compareLocalDates(doneDate, m.scheduledDate) > 0
          ? 'completed_late'
          : 'completed_on_time';
    } else if (m.missed) {
      status = 'missed';
    } else if (linkedAttempts.length > 0) {
      const cmp = compareLocalDates(todayLocalDate, m.scheduledDate);
      status = cmp > 0 ? 'overdue' : 'attempted_not_passed';
    } else {
      const cmp = compareLocalDates(todayLocalDate, m.scheduledDate);
      if (cmp < 0) status = 'upcoming';
      else if (cmp === 0) status = 'due';
      else status = 'overdue';
    }

    return {
      ...m,
      status,
      bestIndependentScore,
      latestAttempt,
      passedIndependent: m.phase === 'T0' ? false : Boolean(passingIndependent),
    };
  });

  const d0 = computedMilestones.find((m) => m.phase === 'D0');
  const d1 = computedMilestones.find((m) => m.phase === 'D1');
  const d7 = computedMilestones.find((m) => m.phase === 'D7');
  const d30 = computedMilestones.find((m) => m.phase === 'D30');

  const d0Passed = Boolean(d0?.passedIndependent);
  const d1Passed = Boolean(d1?.passedIndependent);
  const practiceRequired = lesson.cases.some((c) => c.mode === 'practice');
  const practicePassed = !practiceRequired
    ? true
    : practiceAttempts.some((a) => a.passedIndependent && !a.assisted && !a.hasCriticalError);

  const pilotThresholdMet = d0Passed && d1Passed && practicePassed;

  const dueOrOverduePhases = computedMilestones
    .filter(
      (m): m is ComputedMilestoneView & { phase: ScheduledReviewPhase } =>
        m.phase !== 'T0' &&
        (m.status === 'due' || m.status === 'overdue' || m.status === 'attempted_not_passed')
    )
    .map((m) => m.phase);

  let learningStatus: LessonLearningStatus = 'chua_hoc';
  if (!firstStudyLocalDate && quizAttempts.length === 0 && practiceAttempts.length === 0) {
    learningStatus = 'chua_hoc';
  } else if (pilotThresholdMet) {
    // Even if pilot threshold is met, if D7 or D30 is currently due/overdue, flag cần ôn for maintenance
    const retentionDue =
      d7?.status === 'due' ||
      d7?.status === 'overdue' ||
      d30?.status === 'due' ||
      d30?.status === 'overdue';
    learningStatus = retentionDue ? 'can_on' : 'dat_nguong_pilot';
  } else if (dueOrOverduePhases.length > 0) {
    learningStatus = 'can_on';
  } else {
    learningStatus = 'dang_hoc';
  }

  const STATUS_LABELS: Record<LessonLearningStatus, string> = {
    chua_hoc: 'Chưa học',
    dang_hoc: 'Đang học',
    can_on: 'Cần ôn',
    dat_nguong_pilot: 'Đạt ngưỡng pilot',
  };

  return {
    firstStudyLocalDate,
    learningStatus,
    learningStatusLabel: STATUS_LABELS[learningStatus],
    milestones: computedMilestones,
    dueOrOverduePhases,
    d0Passed,
    d1Passed,
    practiceRequired,
    practicePassed,
    pilotThresholdMet,
    d7Retention: d7?.status ?? 'unscheduled',
    d30Retention: d30?.status ?? 'unscheduled',
  };
}

export function getMilestoneStatusLabel(status: MilestoneStatus): string {
  switch (status) {
    case 'unscheduled':
      return 'Chưa chốt mốc';
    case 'upcoming':
      return 'Sắp tới';
    case 'due':
      return 'Đến hạn hôm nay';
    case 'overdue':
      return 'Quá hạn — cần ôn';
    case 'completed_on_time':
      return 'Đã hoàn thành đúng hạn';
    case 'completed_late':
      return 'Đã hoàn thành (muộn so với lịch)';
    case 'attempted_not_passed':
      return 'Đã làm — chưa đạt ngưỡng độc lập';
    case 'skipped':
      return 'Đã bỏ qua (không tính điểm)';
    case 'missed':
      return 'Bỏ lỡ mốc';
  }
}
