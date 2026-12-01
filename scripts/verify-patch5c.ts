import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createInitialContentRegistry } from '../src/content/catalogStore';
import { evaluatePracticeAttempt, type CompletedPracticeAttempt } from '../src/domain/practice';
import { evaluateQuizAttempt, type CompletedQuizAttempt } from '../src/domain/quiz';
import {
  addLocalCalendarDays,
  applyQuizAttemptFinalization,
  computeMilestoneAchievedDate,
  createInitialMilestones,
  evaluateLessonReviewSummary,
  isPhaseEligibleForDate,
  scheduleMilestonesFromStartDate,
} from '../src/domain/review';
import {
  DEFAULT_PROFILE,
  buildLessonStorageKey,
  createEmptyGuidedRecord,
  listAllOtherContentVersionKeysForLessons,
  loadGuidedStudyRecord,
  resetLessonProgressInStorage,
  saveGuidedStudyRecord,
  type GuidedStudyRecord,
} from '../src/storage/localStore';
import {
  PROGRESS_EXPORT_SCOPE,
  analyzeProgressImport,
  applyProgressImportValidated,
  exportProgressBundle,
  previewAndValidateMergedImport,
  type ProgressExportBundle,
} from '../src/storage/progressTransfer';
import { validateGuidedStudyRecord } from '../src/storage/progressValidator';
import { LessonQuizTab } from '../src/ui/lesson/LessonQuizTab';
import { LessonReviewTab } from '../src/ui/lesson/LessonReviewTab';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  public throwOnAccess = false;

  get length(): number {
    if (this.throwOnAccess) throw new Error('Storage blocked');
    return this.map.size;
  }
  clear(): void {
    if (this.throwOnAccess) throw new Error('Storage blocked');
    this.map.clear();
  }
  getItem(key: string): string | null {
    if (this.throwOnAccess) throw new Error('Storage blocked');
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  key(index: number): string | null {
    if (this.throwOnAccess) throw new Error('Storage blocked');
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    if (this.throwOnAccess) throw new Error('Storage blocked');
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    if (this.throwOnAccess) throw new Error('QuotaExceededError');
    this.map.set(key, value);
  }
}

function installMockStorage(): MemoryStorage {
  const storage = new MemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    configurable: true,
    writable: true,
  });
  return storage;
}

function buildQuizAttempt(
  lesson: ReturnType<typeof createInitialContentRegistry>['lessons'][string],
  opts: {
    attemptId: string;
    phase: CompletedQuizAttempt['phase'];
    finalizedLocalDate: string;
    startedAt?: string;
    submittedAt?: string;
    finalizedAt?: string;
    assisted?: boolean;
    passing?: boolean;
  }
): CompletedQuizAttempt {
  const passing = opts.passing ?? true;
  const assisted = opts.assisted ?? false;
  const responses = {
    q01: { selectedOptionId: 'b', explanationText: 'Khoản thu khác theo Điều 4 khoản 2' },
    q02: {
      selectedOptionId: passing ? 'b' : 'a',
      explanationText: 'Chưa hết thời hạn nộp nên chưa là tiền thuế nợ',
    },
    q03: { selectedOptionId: 'a', explanationText: 'Tiền phạt do CQ thuế quản lý thu đã hết hạn' },
    q04: { selectedOptionId: 'b', explanationText: 'Ngoài phạm vi quản lý thu của CQ thuế' },
    q05: { explanationText: '4 loại khoản và 3 cửa lọc đầy đủ' },
  };
  const selfChecks = {
    q01: { explanationConfirmed: true },
    q02: { explanationConfirmed: passing },
    q03: { explanationConfirmed: true },
    q04: { explanationConfirmed: true },
    q05: { rubricConfirmed: [true, true] },
  };
  const ev = evaluateQuizAttempt(lesson.quiz, lesson.review, responses, selfChecks, assisted);
  return {
    attemptId: opts.attemptId,
    phase: opts.phase,
    startedAt: opts.startedAt ?? `${opts.finalizedLocalDate}T08:00:00.000Z`,
    submittedAt: opts.submittedAt ?? `${opts.finalizedLocalDate}T08:04:00.000Z`,
    finalizedAt: opts.finalizedAt ?? `${opts.finalizedLocalDate}T08:05:00.000Z`,
    finalizedLocalDate: opts.finalizedLocalDate,
    assisted,
    score: ev.score,
    maxScore: ev.maxScore,
    hasCriticalError: ev.hasCriticalError,
    passedIndependent: ev.passedIndependent,
    responses,
    selfChecks,
  };
}

function buildPracticeAttempt(
  lesson: ReturnType<typeof createInitialContentRegistry>['lessons'][string],
  opts: {
    attemptId: string;
    finalizedLocalDate: string;
    assisted?: boolean;
    rubricConfirmed?: boolean[];
  }
): CompletedPracticeAttempt {
  const practiceCase = lesson.cases.find((c) => c.mode === 'practice')!;
  const assisted = opts.assisted ?? false;
  const rubricConfirmed = opts.rubricConfirmed ?? [true, true, true, true];
  const draft = {
    attemptId: opts.attemptId,
    caseId: practiceCase.id,
    startedAt: `${opts.finalizedLocalDate}T09:00:00.000Z`,
    assisted,
    selectedRowIds: ['vat', 'land', 'late', 'fine'],
    baseDebtMillionsInput: '46',
    exclusionReasonText: 'Loại TNDN 20 triệu chưa hết hạn và phạt 5 triệu ngoài phạm vi CQ thuế',
    threeGatesText: 'Đúng loại & phạm vi, hết hạn hợp pháp, còn chưa nộp ngân sách',
    variantDebtMillionsInput: '34',
    variantReasonText: 'Tiền thuê đất 12 triệu được gia hạn hợp lệ nên chưa hết hạn, còn 34 triệu',
    submittedAt: `${opts.finalizedLocalDate}T09:10:00.000Z`,
    rubricConfirmed,
  };
  const ev = evaluatePracticeAttempt(practiceCase, lesson.review, draft);
  return {
    attemptId: opts.attemptId,
    caseId: practiceCase.id,
    startedAt: draft.startedAt,
    submittedAt: draft.submittedAt,
    finalizedAt: `${opts.finalizedLocalDate}T09:12:00.000Z`,
    finalizedLocalDate: opts.finalizedLocalDate,
    assisted,
    selectedRowIds: draft.selectedRowIds,
    baseDebtVnd: ev.objective.parsedBaseDebtVnd,
    variantDebtVnd: ev.objective.parsedVariantDebtVnd,
    exclusionReasonText: draft.exclusionReasonText,
    threeGatesText: draft.threeGatesText,
    variantReasonText: draft.variantReasonText,
    rubricConfirmed,
    rubricScore: ev.rubricScore,
    rubricMax: ev.rubricMax,
    hasCriticalError: ev.hasCriticalError,
    passedIndependent: ev.passedIndependent,
  };
}

function main() {
  const storage = installMockStorage();
  const registry = createInitialContentRegistry();
  const lesson = registry.lessons['QLT-002'];
  assert(lesson, 'Seeded QLT-002 must load');

  // =========================================================================
  // 1. P1 — PREVENT EARLY REVIEW MILESTONE COMPLETION & PHASE ELIGIBILITY
  // =========================================================================
  const emptyRec = createEmptyGuidedRecord(lesson, DEFAULT_PROFILE);

  // Page open / video watched NEVER locks firstStudyLocalDate or grants pass
  const videoOnlyRec: GuidedStudyRecord = {
    ...emptyRec,
    readSectionIds: lesson.sections.map((s) => s.id),
    videoMarkedWatched: true,
    flashcardRatings: Object.fromEntries(lesson.flashcards.map((c) => [c.id, 'remembered'])),
  };
  const videoOnlySummary = evaluateLessonReviewSummary(
    lesson,
    videoOnlyRec.firstStudyLocalDate,
    videoOnlyRec.milestones,
    videoOnlyRec.quizAttempts,
    videoOnlyRec.practiceAttempts,
    '2026-12-01'
  );
  assert.equal(videoOnlySummary.firstStudyLocalDate, null, 'Viewing/video must NOT lock start date');
  assert.equal(videoOnlySummary.pilotThresholdMet, false, 'Video/read/flashcards must NOT pass');
  assert.equal(videoOnlySummary.d0Passed, false);
  assert.equal(videoOnlySummary.d1Passed, false);

  // Before start: T0, D0, extra eligible; D1/D7/D30 ineligible
  assert.equal(isPhaseEligibleForDate(lesson, null, emptyRec.milestones, 'T0', '2026-12-01').eligible, true);
  assert.equal(isPhaseEligibleForDate(lesson, null, emptyRec.milestones, 'D0', '2026-12-01').eligible, true);
  assert.equal(isPhaseEligibleForDate(lesson, null, emptyRec.milestones, 'extra', '2026-12-01').eligible, true);
  assert.equal(isPhaseEligibleForDate(lesson, null, emptyRec.milestones, 'D1', '2026-12-01').eligible, false);
  assert.equal(isPhaseEligibleForDate(lesson, null, emptyRec.milestones, 'D7', '2026-12-01').eligible, false);
  assert.equal(isPhaseEligibleForDate(lesson, null, emptyRec.milestones, 'D30', '2026-12-01').eligible, false);

  // Start on 2026-12-01 via T0 -> locks start date = 2026-12-01 -> D0 01/12, D1 02/12, D7 08/12, D30 31/12
  const t0Attempt = buildQuizAttempt(lesson, {
    attemptId: 'p5c-t0',
    phase: 'T0',
    finalizedLocalDate: '2026-12-01',
    passing: true,
  });
  let state = applyQuizAttemptFinalization(
    lesson,
    { firstStudyLocalDate: null, milestones: emptyRec.milestones, quizAttempts: [] },
    t0Attempt
  );
  assert.equal(state.firstStudyLocalDate, '2026-12-01');
  assert.equal(state.demotedToExtra, false);
  assert.equal(state.milestones.find((m) => m.phase === 'D0')?.scheduledDate, '2026-12-01');
  assert.equal(state.milestones.find((m) => m.phase === 'D1')?.scheduledDate, '2026-12-02');
  assert.equal(state.milestones.find((m) => m.phase === 'D7')?.scheduledDate, '2026-12-08');
  assert.equal(state.milestones.find((m) => m.phase === 'D30')?.scheduledDate, '2026-12-31');

  // After start: T0 is no longer eligible & T0 never passes
  assert.equal(
    isPhaseEligibleForDate(lesson, state.firstStudyLocalDate, state.milestones, 'T0', '2026-12-01').eligible,
    false
  );

  // On D0 (2026-12-01): D1, D7, D30 MUST be ineligible with exact opensOnDate
  const d1CheckDay0 = isPhaseEligibleForDate(lesson, state.firstStudyLocalDate, state.milestones, 'D1', '2026-12-01');
  const d7CheckDay0 = isPhaseEligibleForDate(lesson, state.firstStudyLocalDate, state.milestones, 'D7', '2026-12-01');
  const d30CheckDay0 = isPhaseEligibleForDate(lesson, state.firstStudyLocalDate, state.milestones, 'D30', '2026-12-01');
  assert.equal(d1CheckDay0.eligible, false);
  assert.equal(d1CheckDay0.opensOnDate, '2026-12-02');
  assert.equal(d7CheckDay0.eligible, false);
  assert.equal(d7CheckDay0.opensOnDate, '2026-12-08');
  assert.equal(d30CheckDay0.eligible, false);
  assert.equal(d30CheckDay0.opensOnDate, '2026-12-31');

  // Attempting to finalize D1/D7/D30 early on 2026-12-01 MUST demote to 'extra' & NEVER pass those milestones
  for (const earlyPhase of ['D1', 'D7', 'D30'] as const) {
    const earlyAttempt = buildQuizAttempt(lesson, {
      attemptId: `p5c-early-${earlyPhase}`,
      phase: earlyPhase,
      finalizedLocalDate: '2026-12-01',
      passing: true,
    });
    state = applyQuizAttemptFinalization(lesson, state, earlyAttempt);
    assert.equal(state.demotedToExtra, true, `Early ${earlyPhase} on D0 must demote to extra`);
    assert.equal(state.effectiveAttempt.phase, 'extra');
    assert.equal(
      state.milestones.find((m) => m.phase === earlyPhase)?.attemptIds.length,
      0,
      `Early ${earlyPhase} must NOT attach to milestone`
    );
  }

  // Extra mode works on D0 and NEVER passes any milestone
  const extraAttempt = buildQuizAttempt(lesson, {
    attemptId: 'p5c-extra-1',
    phase: 'extra',
    finalizedLocalDate: '2026-12-01',
    passing: true,
  });
  state = applyQuizAttemptFinalization(lesson, state, extraAttempt);
  assert.equal(state.demotedToExtra, false);

  // Pass D0 on 2026-12-01
  const d0Pass = buildQuizAttempt(lesson, {
    attemptId: 'p5c-d0-pass',
    phase: 'D0',
    finalizedLocalDate: '2026-12-01',
    passing: true,
  });
  state = applyQuizAttemptFinalization(lesson, state, d0Pass);
  const summaryDay0 = evaluateLessonReviewSummary(
    lesson,
    state.firstStudyLocalDate,
    state.milestones,
    state.quizAttempts,
    [],
    '2026-12-01'
  );
  assert.equal(summaryDay0.d0Passed, true);
  assert.equal(summaryDay0.d1Passed, false, 'D1 must NOT pass on D0');
  assert.equal(summaryDay0.d7Retention, 'upcoming');
  assert.equal(summaryDay0.d30Retention, 'upcoming');
  assert.equal(summaryDay0.pilotThresholdMet, false);

  // UI SSR check on 2026-12-01: future milestones show opening dates and disabled buttons/options
  const quizHtmlDay0 = renderToStaticMarkup(
    React.createElement(LessonQuizTab, {
      lesson,
      activeDraft: null,
      history: state.quizAttempts,
      firstStudyLocalDate: state.firstStudyLocalDate,
      milestones: state.milestones,
      todayLocalDate: '2026-12-01',
      preferredPhase: 'D0',
      activeDraftLock: null,
      onSaveDraft: () => {},
      onFinalizeAttempt: () => {},
      onRequestExitWithHelp: () => {},
      onReturnToLockedDraft: () => {},
      onOpenReference: () => {},
    })
  );
  assert(quizHtmlDay0.includes('Mở từ 02/12/2026'), 'Quiz selector must show D1 opening date');
  assert(quizHtmlDay0.includes('Mở từ 08/12/2026'), 'Quiz selector must show D7 opening date');
  assert(quizHtmlDay0.includes('Mở từ 31/12/2026'), 'Quiz selector must show D30 opening date');

  const reviewHtmlDay0 = renderToStaticMarkup(
    React.createElement(LessonReviewTab, {
      lesson,
      studyRecord: {
        ...emptyRec,
        firstStudyLocalDate: state.firstStudyLocalDate,
        milestones: state.milestones,
        quizAttempts: state.quizAttempts,
      },
      activeDraftLock: null,
      todayLocalDate: '2026-12-01',
      onStartQuizForPhase: () => {},
      onSkipT0AndStartToday: () => {},
      onOpenPracticeTab: () => {},
      onReturnToLockedDraft: () => {},
    })
  );
  assert(reviewHtmlDay0.includes('Mở từ 02/12/2026'), 'Review tab must display D1 opening date');
  assert(reviewHtmlDay0.includes('Ôn sớm / Luyện thêm'), 'Review tab must guide early practice to extra');

  // Midnight rollover: started 2026-12-01T23:55, finalized on actual calendar date 2026-12-02 -> locks 2026-12-02
  const midnightD0 = buildQuizAttempt(lesson, {
    attemptId: 'p5c-midnight-d0',
    phase: 'D0',
    startedAt: '2026-12-01T23:55:00.000Z',
    submittedAt: '2026-12-02T00:02:00.000Z',
    finalizedAt: '2026-12-02T00:03:00.000Z',
    finalizedLocalDate: '2026-12-02',
    passing: true,
  });
  const midnightState = applyQuizAttemptFinalization(
    lesson,
    { firstStudyLocalDate: null, milestones: emptyRec.milestones, quizAttempts: [] },
    midnightD0
  );
  assert.equal(midnightState.firstStudyLocalDate, '2026-12-02', 'Midnight rollover uses actual finalizedLocalDate');
  assert.equal(midnightState.milestones.find((m) => m.phase === 'D1')?.scheduledDate, '2026-12-03');
  console.log('[PASS] 1. P1 Early milestone prevention, T0/D0/extra rules & midnight rollover verified');

  // =========================================================================
  // 2. P1 — PASSING DATE FROM FIRST VALID INDEPENDENT PASSING ATTEMPT (NO OVERWRITE ON RETAKE)
  // =========================================================================
  // D1 passes on time on 2026-12-02
  const d1PassOnTime = buildQuizAttempt(lesson, {
    attemptId: 'p5c-d1-pass-02',
    phase: 'D1',
    finalizedLocalDate: '2026-12-02',
    passing: true,
  });
  state = applyQuizAttemptFinalization(lesson, state, d1PassOnTime);
  assert.equal(state.milestones.find((m) => m.phase === 'D1')?.actualDate, '2026-12-02');

  // Retake D1 on 2026-12-04 and FAIL -> MUST keep completed_on_time and achievedDate = 2026-12-02!
  const d1RetakeFail = buildQuizAttempt(lesson, {
    attemptId: 'p5c-d1-retake-fail-04',
    phase: 'D1',
    finalizedLocalDate: '2026-12-04',
    finalizedAt: '2026-12-04T08:05:00.000Z',
    passing: false,
  });
  state = applyQuizAttemptFinalization(lesson, state, d1RetakeFail);
  let summaryDay04 = evaluateLessonReviewSummary(
    lesson,
    state.firstStudyLocalDate,
    state.milestones,
    state.quizAttempts,
    [],
    '2026-12-04'
  );
  let d1View = summaryDay04.milestones.find((m) => m.phase === 'D1')!;
  assert.equal(d1View.status, 'completed_on_time', 'Retake FAIL must NOT downgrade completed_on_time');
  assert.equal(d1View.achievedDate, '2026-12-02', 'Passing date must stay first passing attempt 2026-12-02');
  assert.equal(d1View.actualDate, '2026-12-02', 'Stored actualDate must NOT be overwritten by retake');
  assert.equal(d1View.latestAttemptDate, '2026-12-04', 'latestAttemptDate may reflect retake date');

  // Retake D1 again on 2026-12-04 and PASS -> MUST STILL keep completed_on_time and achievedDate = 2026-12-02!
  const d1RetakePassLate = buildQuizAttempt(lesson, {
    attemptId: 'p5c-d1-retake-pass-04',
    phase: 'D1',
    finalizedLocalDate: '2026-12-04',
    finalizedAt: '2026-12-04T09:05:00.000Z',
    passing: true,
  });
  state = applyQuizAttemptFinalization(lesson, state, d1RetakePassLate);
  summaryDay04 = evaluateLessonReviewSummary(
    lesson,
    state.firstStudyLocalDate,
    state.milestones,
    state.quizAttempts,
    [],
    '2026-12-04'
  );
  d1View = summaryDay04.milestones.find((m) => m.phase === 'D1')!;
  assert.equal(d1View.status, 'completed_on_time', 'Late retake PASS must NOT turn on-time into completed_late');
  assert.equal(d1View.achievedDate, '2026-12-02');
  assert.equal(d1View.actualDate, '2026-12-02');
  assert.equal(d1View.latestAttemptDate, '2026-12-04');

  // UI renders BOTH achievedDate (02/12/2026) and latestAttemptDate (04/12/2026)
  const reviewHtmlDay04 = renderToStaticMarkup(
    React.createElement(LessonReviewTab, {
      lesson,
      studyRecord: {
        ...emptyRec,
        firstStudyLocalDate: state.firstStudyLocalDate,
        milestones: state.milestones,
        quizAttempts: state.quizAttempts,
      },
      activeDraftLock: null,
      todayLocalDate: '2026-12-04',
      onStartQuizForPhase: () => {},
      onSkipT0AndStartToday: () => {},
      onOpenPracticeTab: () => {},
      onReturnToLockedDraft: () => {},
    })
  );
  assert(reviewHtmlDay04.includes('02/12/2026'), 'Review tab must show achievedDate 02/12/2026');
  assert(reviewHtmlDay04.includes('04/12/2026'), 'Review tab must show latestAttemptDate 04/12/2026');

  // D7 overdue/missed on 2026-12-09: failed make-up does NOT pass; valid independent make-up -> completed_late (2026-12-09)
  const summaryDay09Before = evaluateLessonReviewSummary(
    lesson,
    state.firstStudyLocalDate,
    state.milestones,
    state.quizAttempts,
    [],
    '2026-12-09'
  );
  assert.equal(summaryDay09Before.d7Retention, 'overdue');

  const d7MakeupFail = buildQuizAttempt(lesson, {
    attemptId: 'p5c-d7-fail-09',
    phase: 'D7',
    finalizedLocalDate: '2026-12-09',
    finalizedAt: '2026-12-09T08:05:00.000Z',
    passing: false,
  });
  state = applyQuizAttemptFinalization(lesson, state, d7MakeupFail);
  assert.equal(state.milestones.find((m) => m.phase === 'D7')?.actualDate, null);

  const d7MakeupPass = buildQuizAttempt(lesson, {
    attemptId: 'p5c-d7-pass-09',
    phase: 'D7',
    finalizedLocalDate: '2026-12-09',
    finalizedAt: '2026-12-09T10:05:00.000Z',
    passing: true,
  });
  state = applyQuizAttemptFinalization(lesson, state, d7MakeupPass);
  const summaryDay09After = evaluateLessonReviewSummary(
    lesson,
    state.firstStudyLocalDate,
    state.milestones,
    state.quizAttempts,
    [],
    '2026-12-09'
  );
  const d7View = summaryDay09After.milestones.find((m) => m.phase === 'D7')!;
  assert.equal(d7View.status, 'completed_late');
  assert.equal(d7View.scheduledDate, '2026-12-08', 'scheduledDate remains immutable');
  assert.equal(d7View.achievedDate, '2026-12-09');
  assert.equal(d7View.actualDate, '2026-12-09');

  // Duplicate attemptId finalized again must be a no-op
  const beforeLen = state.quizAttempts.length;
  state = applyQuizAttemptFinalization(lesson, state, d7MakeupPass);
  assert.equal(state.quizAttempts.length, beforeLen, 'Duplicate attemptId must not be appended');

  // Reload persistence keeps locked start date and passing dates intact
  const goodRec: GuidedStudyRecord = {
    ...emptyRec,
    firstStudyLocalDate: state.firstStudyLocalDate,
    milestones: state.milestones,
    quizAttempts: state.quizAttempts,
    practiceAttempts: [buildPracticeAttempt(lesson, { attemptId: 'p5c-prac-1', finalizedLocalDate: '2026-12-02' })],
    updatedAt: '2026-12-09T10:06:00.000Z',
  };
  const saveRes = saveGuidedStudyRecord(lesson, goodRec, DEFAULT_PROFILE);
  assert.equal(saveRes.saved, true);
  const reloadedGood = loadGuidedStudyRecord(lesson, DEFAULT_PROFILE);
  assert.equal(reloadedGood.status, 'ok');
  assert.equal(reloadedGood.record.firstStudyLocalDate, '2026-12-01');
  assert.equal(reloadedGood.record.milestones.find((m) => m.phase === 'D1')?.actualDate, '2026-12-02');
  assert.equal(reloadedGood.record.milestones.find((m) => m.phase === 'D7')?.actualDate, '2026-12-09');
  console.log('[PASS] 2. P1 First-passing-attempt actualDate, retake protection, D7 make-up & reload persistence verified');

  // =========================================================================
  // 3. P1 — DEEP VALIDATOR REJECTIONS & TRANSPARENT LEGACY MIGRATION
  // =========================================================================
  // 3a. Wrong phase in milestone
  const wrongPhaseRec: GuidedStudyRecord = {
    ...goodRec,
    milestones: goodRec.milestones.map((m) =>
      m.phase === 'D30' ? { ...m, attemptIds: ['p5c-extra-1'] } : m
    ),
  };
  assert.equal(
    validateGuidedStudyRecord(wrongPhaseRec, lesson, DEFAULT_PROFILE).valid,
    false,
    'Milestone containing wrong-phase attempt must be rejected'
  );

  // 3b. Early attempt date in strict mode
  const earlyD1RawAttempt = buildQuizAttempt(lesson, {
    attemptId: 'p5c-strict-early-d1',
    phase: 'D1',
    finalizedLocalDate: '2026-12-01',
    passing: true,
  });
  const earlyD1Record: GuidedStudyRecord = {
    ...emptyRec,
    firstStudyLocalDate: '2026-12-01',
    quizAttempts: [t0Attempt, earlyD1RawAttempt],
    milestones: scheduleMilestonesFromStartDate(lesson, createInitialMilestones(lesson), '2026-12-01').map((m) => {
      if (m.phase === 'T0') return { ...m, attemptIds: ['p5c-t0'], actualDate: '2026-12-01' };
      if (m.phase === 'D1') return { ...m, attemptIds: ['p5c-strict-early-d1'], actualDate: '2026-12-01' };
      return m;
    }),
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
  assert.equal(
    validateGuidedStudyRecord(earlyD1Record, lesson, DEFAULT_PROFILE, { allowLegacyEarlyMigration: false }).valid,
    false,
    'Strict validator must reject early milestone attempt'
  );

  // 3c. Transparent migration of legacy Build 03 early attempt on boot (allowLegacyEarlyMigration: true)
  const key = buildLessonStorageKey(lesson, DEFAULT_PROFILE);
  storage.setItem(key, JSON.stringify(earlyD1Record));
  const migratedBoot = loadGuidedStudyRecord(lesson, DEFAULT_PROFILE);
  assert.equal(migratedBoot.status, 'ok', `Legacy early boot migration failed: ${migratedBoot.validationErrors.join('; ')}`);
  assert.equal(migratedBoot.migratedLegacyEarlyAttempts, true);
  assert(migratedBoot.migrationNotes.length > 0, 'Must explain legacy migration transparently');
  const convertedAttempt = migratedBoot.record.quizAttempts.find((a) => a.attemptId === 'p5c-strict-early-d1');
  assert.equal(convertedAttempt?.phase, 'extra', 'Early attempt preserved as extra');
  const migratedD1 = migratedBoot.record.milestones.find((m) => m.phase === 'D1')!;
  assert.equal(migratedD1.attemptIds.length, 0, 'Early attempt removed from D1 milestone');
  assert.equal(migratedD1.actualDate, null, 'D1 actualDate cleared (never elevated to pass)');
  const migratedSummary = evaluateLessonReviewSummary(
    lesson,
    migratedBoot.record.firstStudyLocalDate,
    migratedBoot.record.milestones,
    migratedBoot.record.quizAttempts,
    [],
    '2026-12-01'
  );
  assert.equal(migratedSummary.d1Passed, false, 'Migrated early D1 must NOT pass');

  // 3d. Drifted scheduledDate & modified dayOffset rejected
  const driftedScheduleRec: GuidedStudyRecord = {
    ...goodRec,
    milestones: goodRec.milestones.map((m) =>
      m.phase === 'D7' ? { ...m, scheduledDate: '2026-12-05' } : m
    ),
  };
  assert.equal(validateGuidedStudyRecord(driftedScheduleRec, lesson, DEFAULT_PROFILE).valid, false);

  const badOffsetRec: GuidedStudyRecord = {
    ...goodRec,
    milestones: goodRec.milestones.map((m) => (m.phase === 'D7' ? { ...m, dayOffset: 3 } : m)),
  };
  assert.equal(validateGuidedStudyRecord(badOffsetRec, lesson, DEFAULT_PROFILE).valid, false);

  // 3e. Bad timestamps (submittedAt < startedAt, finalizedAt < submittedAt) rejected
  const badTsAttempt1 = buildQuizAttempt(lesson, {
    attemptId: 'p5c-bad-ts-1',
    phase: 'extra',
    finalizedLocalDate: '2026-12-01',
    startedAt: '2026-12-01T10:00:00.000Z',
    submittedAt: '2026-12-01T09:50:00.000Z',
    finalizedAt: '2026-12-01T10:05:00.000Z',
  });
  assert.equal(
    validateGuidedStudyRecord({ ...emptyRec, quizAttempts: [badTsAttempt1] }, lesson, DEFAULT_PROFILE).valid,
    false,
    'submittedAt < startedAt must be rejected'
  );

  const badTsAttempt2 = buildQuizAttempt(lesson, {
    attemptId: 'p5c-bad-ts-2',
    phase: 'extra',
    finalizedLocalDate: '2026-12-01',
    startedAt: '2026-12-01T10:00:00.000Z',
    submittedAt: '2026-12-01T10:05:00.000Z',
    finalizedAt: '2026-12-01T10:04:00.000Z',
  });
  assert.equal(
    validateGuidedStudyRecord({ ...emptyRec, quizAttempts: [badTsAttempt2] }, lesson, DEFAULT_PROFILE).valid,
    false,
    'finalizedAt < submittedAt must be rejected'
  );

  // 3f. Duplicate attemptId across quiz & practice or draft rejected
  const dupAcrossQuizPrac: GuidedStudyRecord = {
    ...emptyRec,
    quizAttempts: [extraAttempt],
    practiceAttempts: [
      buildPracticeAttempt(lesson, { attemptId: extraAttempt.attemptId, finalizedLocalDate: '2026-12-01' }),
    ],
  };
  assert.equal(
    validateGuidedStudyRecord(dupAcrossQuizPrac, lesson, DEFAULT_PROFILE).valid,
    false,
    'Same attemptId across quiz & practice must be rejected'
  );

  // 3g. Corrupt record quarantined without overwriting raw payload
  const badPayload = '{"recordVersion":1,"broken":true';
  storage.setItem(key, badPayload);
  const quarantined = loadGuidedStudyRecord(lesson, DEFAULT_PROFILE);
  assert.equal(quarantined.status, 'corrupt_data');
  assert.equal(storage.getItem(key), badPayload, 'Raw corrupt payload must remain untouched');
  const refuseOverwrite = saveGuidedStudyRecord(lesson, emptyRec, DEFAULT_PROFILE, {
    allowOverwriteCorrupt: false,
  });
  assert.equal(refuseOverwrite.saved, false);
  assert.equal(storage.getItem(key), badPayload);
  storage.removeItem(key);

  // 3h. Storage unavailable cleanly separated
  storage.throwOnAccess = true;
  const unavail = loadGuidedStudyRecord(lesson, DEFAULT_PROFILE);
  assert.equal(unavail.status, 'storage_unavailable');
  assert.equal(unavail.storageAvailable, false);
  storage.throwOnAccess = false;
  console.log('[PASS] 3. P1 Deep validator rejections, legacy early-attempt migration & quarantine verified');

  // =========================================================================
  // 4. P2 — HARDENED PROGRESS MERGE & CONTENTVERSION SCOPING
  // =========================================================================
  // 4a. Unmergeable timeline conflict refused BEFORE commit (existing good record untouched)
  const timelineA: GuidedStudyRecord = {
    ...emptyRec,
    firstStudyLocalDate: '2026-12-01',
    quizAttempts: [t0Attempt, d0Pass, d1PassOnTime],
    milestones: scheduleMilestonesFromStartDate(lesson, createInitialMilestones(lesson), '2026-12-01').map((m) => {
      if (m.phase === 'T0') return { ...m, attemptIds: ['p5c-t0'], actualDate: '2026-12-01' };
      if (m.phase === 'D0') return { ...m, attemptIds: ['p5c-d0-pass'], actualDate: '2026-12-01' };
      if (m.phase === 'D1') return { ...m, attemptIds: ['p5c-d1-pass-02'], actualDate: '2026-12-02' };
      return m;
    }),
    updatedAt: '2026-12-02T10:00:00.000Z',
  };
  const d0OnDay5 = buildQuizAttempt(lesson, {
    attemptId: 'p5c-d0-day5',
    phase: 'D0',
    finalizedLocalDate: '2026-12-05',
    passing: true,
  });
  const timelineB: GuidedStudyRecord = {
    ...emptyRec,
    firstStudyLocalDate: '2026-12-05',
    quizAttempts: [d0OnDay5],
    milestones: scheduleMilestonesFromStartDate(lesson, createInitialMilestones(lesson), '2026-12-05').map((m) => {
      if (m.phase === 'T0') return { ...m, skipped: true };
      if (m.phase === 'D0') return { ...m, attemptIds: ['p5c-d0-day5'], actualDate: '2026-12-05' };
      return m;
    }),
    updatedAt: '2026-12-05T10:00:00.000Z',
  };
  const bundleB = exportProgressBundle(DEFAULT_PROFILE, { 'QLT-002': timelineB }, registry.lessons);
  const analysisAB = analyzeProgressImport(
    bundleB,
    DEFAULT_PROFILE,
    registry.lessons,
    { 'QLT-002': timelineA },
    false
  );
  assert.equal(analysisAB.valid, true);
  assert(analysisAB.conflicts.some((c) => c.kind === 'first_study_date_mismatch'));

  // Picking use_imported (2026-12-05) makes timelineA's D1 (2026-12-02) earlier than D1 scheduled (2026-12-06) -> MUST REFUSE!
  const refusedTimeline = applyProgressImportValidated(
    analysisAB,
    'use_imported',
    { 'QLT-002': timelineA },
    registry.lessons,
    DEFAULT_PROFILE
  );
  assert.equal(refusedTimeline.valid, false, 'Incompatible timeline merge must fail validation');
  assert.equal(refusedTimeline.applied, false, 'Incompatible timeline merge must NOT commit');
  assert.equal(
    refusedTimeline.mergedRecordsByLessonId['QLT-002'].firstStudyLocalDate,
    '2026-12-01',
    'Refused merge must keep existing good record intact'
  );

  // 4b. Harmonize assisted=true vs assisted=false for same attemptId (NEVER downgrade assisted=true!)
  const assistedD0 = buildQuizAttempt(lesson, {
    attemptId: 'p5c-d0-pass', // SAME attemptId as timelineA's independent pass!
    phase: 'D0',
    finalizedLocalDate: '2026-12-01',
    assisted: true,
    passing: true,
  });
  assert.equal(assistedD0.passedIndependent, false);
  const recordWithAssistedSameId: GuidedStudyRecord = {
    ...emptyRec,
    firstStudyLocalDate: '2026-12-01',
    quizAttempts: [t0Attempt, assistedD0],
    milestones: scheduleMilestonesFromStartDate(lesson, createInitialMilestones(lesson), '2026-12-01').map((m) => {
      if (m.phase === 'T0') return { ...m, attemptIds: ['p5c-t0'], actualDate: '2026-12-01' };
      if (m.phase === 'D0') return { ...m, attemptIds: ['p5c-d0-pass'], actualDate: null };
      return m;
    }),
    updatedAt: '2026-12-01T11:00:00.000Z',
  };
  const assistedBundle = exportProgressBundle(
    DEFAULT_PROFILE,
    { 'QLT-002': recordWithAssistedSameId },
    registry.lessons
  );
  const assistedAnalysis = analyzeProgressImport(
    assistedBundle,
    DEFAULT_PROFILE,
    registry.lessons,
    { 'QLT-002': timelineA },
    false
  );
  assert.equal(assistedAnalysis.valid, true);
  assert(
    assistedAnalysis.conflicts.some((c) => c.kind === 'assisted_mismatch'),
    'Must explicitly surface assisted=true vs false conflict'
  );
  // Even under keep_existing, assisted MUST harmonize to true & recompute passedIndependent=false!
  const harmonizedRes = applyProgressImportValidated(
    assistedAnalysis,
    'keep_existing',
    { 'QLT-002': timelineA },
    registry.lessons,
    DEFAULT_PROFILE
  );
  assert.equal(harmonizedRes.valid, true, `Harmonized merge errors: ${harmonizedRes.errors.join('; ')}`);
  const mergedD0 = harmonizedRes.mergedRecordsByLessonId['QLT-002'].quizAttempts.find(
    (a) => a.attemptId === 'p5c-d0-pass'
  )!;
  assert.equal(mergedD0.assisted, true, 'assisted=true must NEVER downgrade to false');
  assert.equal(mergedD0.passedIndependent, false, 'passedIndependent must be recomputed to false');
  assert.equal(
    harmonizedRes.mergedRecordsByLessonId['QLT-002'].milestones.find((m) => m.phase === 'D0')?.actualDate,
    null,
    'D0 actualDate must be recomputed to null when harmonized to assisted'
  );

  // 4c. Draft attemptId colliding with completed attemptId (and propagating assisted=true from draft!)
  const recWithCollidingAssistedDraft: GuidedStudyRecord = {
    ...emptyRec,
    firstStudyLocalDate: '2026-12-01',
    milestones: scheduleMilestonesFromStartDate(lesson, createInitialMilestones(lesson), '2026-12-01'),
    activeQuizDraft: {
      attemptId: 'p5c-d0-pass', // collides with completed attempt in timelineA!
      phase: 'D0',
      startedAt: '2026-12-01T08:00:00.000Z',
      assisted: true,
      shuffleOptions: false,
      optionOrderByQuestion: {},
      responses: {},
      submittedAt: null,
      selfChecks: {},
    },
    updatedAt: '2026-12-01T08:01:00.000Z',
  };
  const draftCollisionBundle = exportProgressBundle(
    DEFAULT_PROFILE,
    { 'QLT-002': recWithCollidingAssistedDraft },
    registry.lessons
  );
  const draftCollisionAnalysis = analyzeProgressImport(
    draftCollisionBundle,
    DEFAULT_PROFILE,
    registry.lessons,
    { 'QLT-002': timelineA },
    false
  );
  assert.equal(draftCollisionAnalysis.valid, true);
  assert(
    draftCollisionAnalysis.conflicts.some((c) => c.kind === 'draft_vs_completed_collision'),
    'Must flag draft-vs-completed attemptId collision'
  );
  const resolvedCollision = applyProgressImportValidated(
    draftCollisionAnalysis,
    'use_imported',
    { 'QLT-002': timelineA },
    registry.lessons,
    DEFAULT_PROFILE
  );
  assert.equal(resolvedCollision.valid, true, `Collision resolution errors: ${resolvedCollision.errors.join('; ')}`);
  assert.equal(resolvedCollision.mergedRecordsByLessonId['QLT-002'].activeQuizDraft, null, 'Stale colliding draft dropped');
  assert.equal(
    resolvedCollision.mergedRecordsByLessonId['QLT-002'].quizAttempts.find((a) => a.attemptId === 'p5c-d0-pass')?.assisted,
    true,
    'assisted=true propagated from colliding draft to completed attempt'
  );

  // 4d. Multiple unsubmitted drafts refusal before commit
  const existingWithQuizDraft: GuidedStudyRecord = {
    ...emptyRec,
    activeQuizDraft: {
      attemptId: 'p5c-draft-quiz-open',
      phase: 'D0',
      startedAt: '2026-12-01T08:00:00.000Z',
      assisted: false,
      shuffleOptions: false,
      optionOrderByQuestion: {},
      responses: {},
      submittedAt: null,
      selfChecks: {},
    },
    updatedAt: '2026-12-01T08:01:00.000Z',
  };
  const importedWithPracDraft: GuidedStudyRecord = {
    ...emptyRec,
    activePracticeDraft: {
      attemptId: 'p5c-draft-prac-open',
      caseId: 'case-n',
      startedAt: '2026-12-01T08:02:00.000Z',
      assisted: false,
      selectedRowIds: ['vat'],
      baseDebtMillionsInput: '46',
      exclusionReasonText: 'test',
      threeGatesText: 'test',
      variantDebtMillionsInput: '34',
      variantReasonText: 'test',
      submittedAt: null,
      rubricConfirmed: [false, false, false, false],
    },
    updatedAt: '2026-12-01T08:03:00.000Z',
  };
  const pracDraftBundle = exportProgressBundle(
    DEFAULT_PROFILE,
    { 'QLT-002': importedWithPracDraft },
    registry.lessons
  );
  // Even if someone bypasses hasActiveUnsubmittedDraft=true in analyzeProgressImport, post-merge validation MUST refuse!
  const multiDraftAnalysis = analyzeProgressImport(
    pracDraftBundle,
    DEFAULT_PROFILE,
    registry.lessons,
    { 'QLT-002': existingWithQuizDraft },
    false
  );
  const multiDraftPreview = previewAndValidateMergedImport(
    multiDraftAnalysis,
    'use_imported',
    { 'QLT-002': existingWithQuizDraft },
    registry.lessons,
    DEFAULT_PROFILE
  );
  assert.equal(multiDraftPreview.valid, false, 'Merging into 2 unsubmitted drafts MUST be refused');
  assert.equal(multiDraftPreview.applied, false);

  // 4e. ContentVersion v1 vs v2 scoping: export metadata, import skip & warning, scoped reset preservation
  const olderKey = `dtlearning:v1:${DEFAULT_PROFILE}:QLT108:QLT-002:0.9.0`;
  storage.setItem(olderKey, '{"legacyVersion":"0.9.0"}');
  saveGuidedStudyRecord(lesson, timelineA, DEFAULT_PROFILE);

  const exportText = exportProgressBundle(DEFAULT_PROFILE, { 'QLT-002': timelineA }, registry.lessons);
  const parsedExport = JSON.parse(exportText) as ProgressExportBundle;
  assert.equal(parsedExport.scope, PROGRESS_EXPORT_SCOPE);
  assert.equal(parsedExport.activeVersions['QLT-002'], lesson.contentVersion);
  assert.deepEqual(parsedExport.skippedOtherVersionKeys, [olderKey]);
  assert.equal(Object.keys(parsedExport.records).length, 1);

  // Import bundle from a DIFFERENT contentVersion (2.0.0) into active 1.0.0 app -> skipped with warning, v1 untouched
  const v2Bundle = JSON.stringify({
    bundleSchema: 'dtlearning-progress-v1',
    scope: PROGRESS_EXPORT_SCOPE,
    exportedAt: '2026-12-10T00:00:00.000Z',
    profile: DEFAULT_PROFILE,
    activeVersions: { 'QLT-002': '2.0.0' },
    skippedOtherVersionKeys: [],
    records: {
      [`dtlearning:v1:${DEFAULT_PROFILE}:QLT108:QLT-002:2.0.0`]: {
        ...timelineA,
        contentVersion: '2.0.0',
      },
    },
  });
  const v2Analysis = analyzeProgressImport(
    v2Bundle,
    DEFAULT_PROFILE,
    registry.lessons,
    { 'QLT-002': timelineA },
    false
  );
  assert.equal(v2Analysis.valid, false, 'Bundle with only mismatched contentVersion must not apply');
  assert.equal(v2Analysis.skippedOtherVersionRecords.length, 1);
  assert.equal(v2Analysis.skippedOtherVersionRecords[0].importedContentVersion, '2.0.0');
  assert(v2Analysis.warnings.some((w) => w.includes('2.0.0') && w.includes(lesson.contentVersion)));

  // Scoped reset of active v1.0.0 leaves v0.9.0 untouched in storage!
  resetLessonProgressInStorage(lesson, DEFAULT_PROFILE);
  assert.equal(storage.getItem(olderKey), '{"legacyVersion":"0.9.0"}', 'Older contentVersion must stay intact after scoped reset');
  assert.deepEqual(listAllOtherContentVersionKeysForLessons(registry.lessons, DEFAULT_PROFILE), [olderKey]);
  storage.removeItem(olderKey);
  console.log('[PASS] 4. P2 Hardened merge validation, assisted harmonization, draft collision, multi-draft refusal & contentVersion scoping verified');

  // =========================================================================
  // 5. CALENDAR EDGE CASES & PURE HELPER CONSISTENCY
  // =========================================================================
  assert.equal(addLocalCalendarDays('2026-01-31', 1), '2026-02-01');
  assert.equal(addLocalCalendarDays('2026-02-28', 1), '2026-03-01');
  assert.equal(addLocalCalendarDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addLocalCalendarDays('2028-02-28', 30), '2028-03-29');
  assert.equal(addLocalCalendarDays('2026-12-28', 7), '2027-01-04');
  assert.equal(
    computeMilestoneAchievedDate(
      {
        phase: 'D1',
        dayOffset: 1,
        scheduledDate: '2026-12-02',
        actualDate: null,
        attemptIds: ['p5c-d1-pass-02', 'p5c-d1-retake-fail-04', 'p5c-d1-retake-pass-04'],
        skipped: false,
        missed: false,
      },
      [d1RetakePassLate, d1RetakeFail, d1PassOnTime] // unsorted order on purpose!
    ),
    '2026-12-02',
    'computeMilestoneAchievedDate must sort chronologically and pick first valid passing attempt'
  );
  console.log('[PASS] 5. Calendar edge cases & chronological passing date computation verified');
  console.log('\nALL PATCH 5C R1 REGRESSION CHECKS PASSED.');
}

main();
