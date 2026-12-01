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
  /**
   * For D0/D1/D7/D30: finalizedLocalDate of the FIRST valid independent passing attempt (or null).
   * For T0: finalizedLocalDate of the first T0 baseline attempt (or null).
   * Never overwritten by later retakes.
   */
  actualDate: string | null;
  attemptIds: string[];
  skipped: boolean;
  missed: boolean;
}

export interface PhaseEligibility {
  phase: ReviewPhase;
  eligible: boolean;
  reason: string | null;
  scheduledDate: string | null;
  opensOnDate: string | null;
}

export interface ComputedMilestoneView extends MilestoneRecord {
  status: MilestoneStatus;
  /** Date of the first valid eligible independent passing attempt (or first T0 attempt); never overwritten by retakes */
  achievedDate: string | null;
  /** Date of the most recent valid attempt linked to this milestone (for informational display) */
  latestAttemptDate: string | null;
  bestIndependentScore: number | null;
  latestAttempt: CompletedQuizAttempt | null;
  passedIndependent: boolean;
  eligibleNow: boolean;
  opensOnDate: string | null;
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

export function getExpectedDayOffset(
  lesson: LessonPackage,
  phase: 'T0' | ScheduledReviewPhase
): number | null {
  if (phase === 'T0') return null;
  const found = getScheduledPhasesFromLesson(lesson).find((item) => item.phase === phase);
  return found ? found.dayOffset : null;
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
      // Always derive scheduledDate strictly from locked firstStudyLocalDate + review config offset
      scheduledDate,
    };
  });
}

function compareAttemptsChronologically(a: CompletedQuizAttempt, b: CompletedQuizAttempt): number {
  const dateCmp = compareLocalDates(a.finalizedLocalDate, b.finalizedLocalDate);
  if (dateCmp !== 0) return dateCmp;
  return a.finalizedAt.localeCompare(b.finalizedAt);
}

/**
 * Centralized domain rule for whether a review phase is eligible on `todayLocalDate`.
 * Enforced across UI selectors, ReviewView, LessonReviewTab, launch/start, finalize, summary, and validator.
 */
export function isPhaseEligibleForDate(
  lesson: LessonPackage,
  firstStudyLocalDate: string | null,
  milestones: MilestoneRecord[],
  phase: ReviewPhase,
  todayLocalDate: string = getTodayLocalDate()
): PhaseEligibility {
  if (!isValidLocalDateString(todayLocalDate)) {
    return {
      phase,
      eligible: false,
      reason: 'Ngày địa phương không hợp lệ.',
      scheduledDate: null,
      opensOnDate: null,
    };
  }

  if (phase === 'extra') {
    return {
      phase,
      eligible: true,
      reason: null,
      scheduledDate: null,
      opensOnDate: null,
    };
  }

  if (phase === 'T0') {
    if (firstStudyLocalDate !== null) {
      return {
        phase,
        eligible: false,
        reason: 'Ngày bắt đầu học đã được chốt; mốc đầu vào T0 chỉ dùng trước khi bắt đầu học.',
        scheduledDate: null,
        opensOnDate: null,
      };
    }
    const t0 = milestones.find((m) => m.phase === 'T0');
    if (t0?.skipped) {
      return {
        phase,
        eligible: false,
        reason: 'Mốc đầu vào T0 đã được bỏ qua.',
        scheduledDate: null,
        opensOnDate: null,
      };
    }
    if (t0 && t0.attemptIds.length > 0) {
      return {
        phase,
        eligible: false,
        reason: 'Mốc đầu vào T0 đã được hoàn thành.',
        scheduledDate: null,
        opensOnDate: null,
      };
    }
    return {
      phase,
      eligible: true,
      reason: null,
      scheduledDate: null,
      opensOnDate: null,
    };
  }

  const dayOffset = getExpectedDayOffset(lesson, phase);
  if (dayOffset === null) {
    return {
      phase,
      eligible: false,
      reason: `Mốc ${phase} không nằm trong cấu hình ôn tập của bài học.`,
      scheduledDate: null,
      opensOnDate: null,
    };
  }

  if (phase === 'D0') {
    if (firstStudyLocalDate === null) {
      return {
        phase,
        eligible: true,
        reason: null,
        scheduledDate: todayLocalDate,
        opensOnDate: null,
      };
    }
    const scheduledDate = addLocalCalendarDays(firstStudyLocalDate, dayOffset);
    if (compareLocalDates(todayLocalDate, scheduledDate) < 0) {
      return {
        phase,
        eligible: false,
        reason: `Mốc D0 chỉ mở từ ngày ${scheduledDate}. Hãy dùng chế độ Luyện thêm (extra) nếu muốn ôn sớm.`,
        scheduledDate,
        opensOnDate: scheduledDate,
      };
    }
    return {
      phase,
      eligible: true,
      reason: null,
      scheduledDate,
      opensOnDate: null,
    };
  }

  // D1, D7, D30 require locked firstStudyLocalDate AND todayLocalDate >= scheduledDate
  if (firstStudyLocalDate === null) {
    return {
      phase,
      eligible: false,
      reason: `Cần chốt ngày bắt đầu học (làm T0, bỏ qua T0 hoặc hoàn thành D0) trước khi mở mốc ${phase}.`,
      scheduledDate: null,
      opensOnDate: null,
    };
  }

  const scheduledDate = addLocalCalendarDays(firstStudyLocalDate, dayOffset);
  if (compareLocalDates(todayLocalDate, scheduledDate) < 0) {
    return {
      phase,
      eligible: false,
      reason: `Mốc ${phase} chỉ mở từ ngày ${scheduledDate} (không thể hoàn thành trước hạn). Nếu muốn ôn sớm, hãy dùng chế độ Luyện thêm (extra — không tính mốc).`,
      scheduledDate,
      opensOnDate: scheduledDate,
    };
  }

  return {
    phase,
    eligible: true,
    reason: null,
    scheduledDate,
    opensOnDate: null,
  };
}

/**
 * Pure domain helper computing milestone actualDate from chronological valid attempts:
 * - For D0/D1/D7/D30: finalizedLocalDate of the FIRST valid eligible independent passing attempt (or null).
 * - For T0: finalizedLocalDate of the first T0 attempt (or null).
 */
export function computeMilestoneAchievedDate(
  milestone: MilestoneRecord,
  quizAttempts: CompletedQuizAttempt[]
): string | null {
  const attemptById = new Map(quizAttempts.map((a) => [a.attemptId, a]));
  const eligible = milestone.attemptIds
    .map((id) => attemptById.get(id))
    .filter((a): a is CompletedQuizAttempt => {
      if (!a) return false;
      if (a.phase !== milestone.phase) return false;
      if (milestone.phase !== 'T0') {
        if (!milestone.scheduledDate) return false;
        if (compareLocalDates(a.finalizedLocalDate, milestone.scheduledDate) < 0) return false;
      }
      return true;
    })
    .sort(compareAttemptsChronologically);

  if (milestone.phase === 'T0') {
    return eligible[0]?.finalizedLocalDate ?? null;
  }

  const firstPass = eligible.find(
    (a) => !a.assisted && a.passedIndependent && !a.hasCriticalError
  );
  return firstPass?.finalizedLocalDate ?? null;
}

export interface QuizFinalizeTransitionInput {
  firstStudyLocalDate: string | null;
  milestones: MilestoneRecord[];
  quizAttempts: CompletedQuizAttempt[];
}

export interface QuizFinalizeTransitionResult {
  firstStudyLocalDate: string | null;
  milestones: MilestoneRecord[];
  quizAttempts: CompletedQuizAttempt[];
  effectiveAttempt: CompletedQuizAttempt;
  demotedToExtra: boolean;
  notice: string | null;
}

/**
 * Pure domain transition for finalizing a completed quiz attempt.
 * - Uses the attempt's actual finalizedLocalDate (midnight-safe, never fakes dates).
 * - Prevents duplicate attemptId finalization.
 * - Re-enforces phase eligibility at finalize time; any early/ineligible milestone attempt
 *   is preserved in history as 'extra' and NEVER attached to the milestone.
 * - Locks actualDate strictly from the FIRST valid independent passing attempt (never overwritten by retakes).
 */
export function applyQuizAttemptFinalization(
  lesson: LessonPackage,
  state: QuizFinalizeTransitionInput,
  attempt: CompletedQuizAttempt
): QuizFinalizeTransitionResult {
  if (state.quizAttempts.some((a) => a.attemptId === attempt.attemptId)) {
    return {
      firstStudyLocalDate: state.firstStudyLocalDate,
      milestones: state.milestones,
      quizAttempts: state.quizAttempts,
      effectiveAttempt: attempt,
      demotedToExtra: false,
      notice: null,
    };
  }

  const eligibility = isPhaseEligibleForDate(
    lesson,
    state.firstStudyLocalDate,
    state.milestones,
    attempt.phase,
    attempt.finalizedLocalDate
  );

  if (!eligibility.eligible) {
    const demoted: CompletedQuizAttempt = {
      ...attempt,
      phase: 'extra',
    };
    const normalizedMilestones = state.firstStudyLocalDate
      ? scheduleMilestonesFromStartDate(lesson, state.milestones, state.firstStudyLocalDate)
      : state.milestones;

    return {
      firstStudyLocalDate: state.firstStudyLocalDate,
      milestones: normalizedMilestones,
      quizAttempts: [...state.quizAttempts, demoted],
      effectiveAttempt: demoted,
      demotedToExtra: true,
      notice:
        eligibility.reason ??
        `Lượt làm cho mốc ${attempt.phase} chưa đủ điều kiện ngày mở nên đã được lưu ở chế độ Luyện thêm (extra — không tính mốc).`,
    };
  }

  let firstStudyLocalDate = state.firstStudyLocalDate;
  let milestones = [...state.milestones];

  if (firstStudyLocalDate === null && (attempt.phase === 'T0' || attempt.phase === 'D0')) {
    firstStudyLocalDate = attempt.finalizedLocalDate;
    milestones = scheduleMilestonesFromStartDate(lesson, milestones, firstStudyLocalDate);
    if (attempt.phase === 'D0') {
      milestones = milestones.map((m) => (m.phase === 'T0' ? { ...m, skipped: true } : m));
    }
  } else if (firstStudyLocalDate !== null) {
    milestones = scheduleMilestonesFromStartDate(lesson, milestones, firstStudyLocalDate);
  }

  const nextQuizAttempts = [...state.quizAttempts, attempt];

  if (attempt.phase !== 'extra') {
    const alreadyUsedInAnyMilestone = milestones.some((m) =>
      m.attemptIds.includes(attempt.attemptId)
    );
    if (!alreadyUsedInAnyMilestone) {
      milestones = milestones.map((m) => {
        if (m.phase !== attempt.phase) return m;
        const updated: MilestoneRecord = {
          ...m,
          attemptIds: [...m.attemptIds, attempt.attemptId],
        };
        return {
          ...updated,
          actualDate: computeMilestoneAchievedDate(updated, nextQuizAttempts),
        };
      });
    }
  }

  return {
    firstStudyLocalDate,
    milestones,
    quizAttempts: nextQuizAttempts,
    effectiveAttempt: attempt,
    demotedToExtra: false,
    notice: null,
  };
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
        return existing
          ? {
              ...tpl,
              ...existing,
              dayOffset: tpl.dayOffset,
              scheduledDate: null,
            }
          : tpl;
      });

  const computedMilestones: ComputedMilestoneView[] = normalizedMilestones.map((m) => {
    // Strictly enforce phase match AND finalizedLocalDate >= scheduledDate (never count early or mismatched attempts!)
    const eligibleLinkedAttempts = m.attemptIds
      .map((id) => attemptById.get(id))
      .filter((a): a is CompletedQuizAttempt => {
        if (!a) return false;
        if (a.phase !== m.phase) return false;
        if (m.phase !== 'T0') {
          if (!m.scheduledDate) return false;
          if (compareLocalDates(a.finalizedLocalDate, m.scheduledDate) < 0) return false;
        }
        return true;
      })
      .sort(compareAttemptsChronologically);

    const latestAttempt =
      eligibleLinkedAttempts.length > 0
        ? eligibleLinkedAttempts[eligibleLinkedAttempts.length - 1]
        : null;
    const latestAttemptDate = latestAttempt?.finalizedLocalDate ?? null;

    const independentAttempts = eligibleLinkedAttempts.filter((a) => !a.assisted);
    // Passing date MUST come from the FIRST valid eligible independent passing attempt (never overwritten by retakes)
    const firstPassingIndependent =
      independentAttempts.find((a) => a.passedIndependent && !a.hasCriticalError) ?? null;

    const bestIndependentScore =
      independentAttempts.length > 0
        ? Math.max(...independentAttempts.map((a) => a.score))
        : null;

    const eligibility = isPhaseEligibleForDate(
      lesson,
      firstStudyLocalDate,
      normalizedMilestones,
      m.phase,
      todayLocalDate
    );

    let status: MilestoneStatus = 'unscheduled';
    let achievedDate: string | null = null;

    if (m.phase === 'T0') {
      if (m.skipped) {
        status = 'skipped';
      } else if (eligibleLinkedAttempts.length > 0) {
        status = 'completed_on_time';
        achievedDate = eligibleLinkedAttempts[0].finalizedLocalDate;
      } else {
        status = 'unscheduled';
      }
    } else if (!m.scheduledDate) {
      status = 'unscheduled';
    } else if (firstPassingIndependent) {
      achievedDate = firstPassingIndependent.finalizedLocalDate;
      status =
        compareLocalDates(achievedDate, m.scheduledDate) > 0
          ? 'completed_late'
          : 'completed_on_time';
    } else if (m.skipped) {
      status = 'skipped';
    } else if (m.missed) {
      status = 'missed';
    } else if (eligibleLinkedAttempts.length > 0) {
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
      actualDate: achievedDate,
      achievedDate,
      latestAttemptDate,
      status,
      bestIndependentScore,
      latestAttempt,
      passedIndependent: m.phase === 'T0' ? false : Boolean(firstPassingIndependent),
      eligibleNow: eligibility.eligible,
      opensOnDate: eligibility.opensOnDate,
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
        (m.status === 'due' ||
          m.status === 'overdue' ||
          m.status === 'attempted_not_passed' ||
          m.status === 'missed')
    )
    .map((m) => m.phase);

  let learningStatus: LessonLearningStatus = 'chua_hoc';
  if (!firstStudyLocalDate && quizAttempts.length === 0 && practiceAttempts.length === 0) {
    learningStatus = 'chua_hoc';
  } else if (pilotThresholdMet) {
    const retentionDue =
      d7?.status === 'due' ||
      d7?.status === 'overdue' ||
      d7?.status === 'missed' ||
      d30?.status === 'due' ||
      d30?.status === 'overdue' ||
      d30?.status === 'missed';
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
      return 'Chưa tới hạn mở';
    case 'due':
      return 'Đến hạn hôm nay';
    case 'overdue':
      return 'Quá hạn — cần ôn';
    case 'completed_on_time':
      return 'Đã đạt đúng hạn';
    case 'completed_late':
      return 'Đã đạt (làm bù muộn hơn lịch)';
    case 'attempted_not_passed':
      return 'Đã làm — chưa đạt ngưỡng độc lập';
    case 'skipped':
      return 'Đã bỏ qua (không tính đạt)';
    case 'missed':
      return 'Bỏ lỡ mốc (có thể làm bù muộn)';
  }
}
