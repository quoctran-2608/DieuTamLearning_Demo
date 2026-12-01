import assert from 'node:assert/strict';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  commitImportedLessonPackage,
  createInitialContentRegistry,
  previewImportLessonPackage,
  removeImportedLessonPackage,
  tryImportLessonPackage,
} from '../src/content/catalogStore';
import { sha256Utf8Hex } from '../src/domain/sha256';
import {
  addLocalCalendarDays,
  createInitialMilestones,
  evaluateLessonReviewSummary,
  scheduleMilestonesFromStartDate,
} from '../src/domain/review';
import {
  evaluateRouteGuard,
  getLockedRouteForDraft,
  type ActiveDraftLock,
} from '../src/domain/routeGuard';
import { evaluatePracticeAttempt, type CompletedPracticeAttempt } from '../src/domain/practice';
import { evaluateQuizAttempt, type CompletedQuizAttempt } from '../src/domain/quiz';
import {
  DEFAULT_PROFILE,
  buildLessonStorageKey,
  createEmptyGuidedRecord,
  findActiveUnsubmittedDraftAcrossProfile,
  listOtherContentVersionKeys,
  loadGuidedStudyRecord,
  markDraftAssistedInRecord,
  resetLessonProgressInStorage,
  saveGuidedStudyRecord,
  type GuidedStudyRecord,
} from '../src/storage/localStore';
import { validateGuidedStudyRecord } from '../src/storage/progressValidator';
import {
  analyzeProgressImport,
  applyProgressImport,
  exportProgressBundle,
} from '../src/storage/progressTransfer';
import { LessonQuizTab } from '../src/ui/lesson/LessonQuizTab';
import { LessonVideoTab } from '../src/ui/lesson/LessonVideoTab';
import { LessonReviewTab } from '../src/ui/lesson/LessonReviewTab';
import { ReviewView } from '../src/ui/ReviewView';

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

function buildValidQuizAttempt(
  lesson: ReturnType<typeof createInitialContentRegistry>['lessons'][string],
  opts: {
    attemptId: string;
    phase: CompletedQuizAttempt['phase'];
    finalizedLocalDate: string;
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
    startedAt: `${opts.finalizedLocalDate}T08:00:00.000Z`,
    submittedAt: `${opts.finalizedLocalDate}T08:04:00.000Z`,
    finalizedAt: `${opts.finalizedLocalDate}T08:05:00.000Z`,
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

function buildValidPracticeAttempt(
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
  // A.1 CENTRALIZED ROUTE GUARD & SINGLE ACTIVE DRAFT INVARIANT
  // =========================================================================
  const quizLock: ActiveDraftLock = {
    kind: 'quiz',
    lessonId: 'QLT-002',
    attemptId: 'q-lock-1',
    assisted: false,
  };

  // Every escape vector (direct hash to bai-giang/tra-cuu/vi-du, home, settings, review, other lesson) must intercept
  const escapeRoutes = [
    { name: 'lesson', lessonId: 'QLT-002', tab: 'bai-giang' },
    { name: 'lesson', lessonId: 'QLT-002', tab: 'tra-cuu' },
    { name: 'lesson', lessonId: 'QLT-002', tab: 'thuc-hanh' },
    { name: 'home' },
    { name: 'settings' },
    { name: 'review' },
    { name: 'course', courseId: 'QLT108' },
  ] as const;

  for (const target of escapeRoutes) {
    const res = evaluateRouteGuard(target, quizLock);
    assert.equal(res.decision, 'intercept', `Must intercept ${JSON.stringify(target)}`);
    if (res.decision === 'intercept') {
      assert.deepEqual(res.lockedRoute, { name: 'lesson', lessonId: 'QLT-002', tab: 'trac-nghiem' });
    }
  }

  // Exact locked route is allowed
  assert.equal(
    evaluateRouteGuard({ name: 'lesson', lessonId: 'QLT-002', tab: 'trac-nghiem' }, quizLock).decision,
    'allow'
  );

  // Marking assisted=true permanently persists and allows visiting help + returning without reverting
  const baseRec = createEmptyGuidedRecord(lesson, DEFAULT_PROFILE);
  const recWithDraft: GuidedStudyRecord = {
    ...baseRec,
    activeQuizDraft: {
      attemptId: 'q-lock-1',
      phase: 'D0',
      startedAt: '2026-12-01T08:00:00.000Z',
      assisted: false,
      shuffleOptions: false,
      optionOrderByQuestion: {},
      responses: { q01: { selectedOptionId: 'b', explanationText: 'nháp đang làm' } },
      submittedAt: null,
      selfChecks: {},
    },
    updatedAt: '2026-12-01T08:01:00.000Z',
  };
  const assistedRec = markDraftAssistedInRecord(recWithDraft, 'quiz');
  assert.equal(assistedRec.activeQuizDraft?.assisted, true);
  assert.equal(
    assistedRec.activeQuizDraft?.responses.q01.explanationText,
    'nháp đang làm',
    'Confirming assisted exit must preserve learner answers'
  );
  // Calling markDraftAssistedInRecord again keeps assisted=true (never reverts to false)
  assert.equal(markDraftAssistedInRecord(assistedRec, 'quiz').activeQuizDraft?.assisted, true);

  const assistedLock = findActiveUnsubmittedDraftAcrossProfile({ 'QLT-002': assistedRec });
  assert(assistedLock && assistedLock.assisted === true);
  assert.equal(
    evaluateRouteGuard({ name: 'lesson', lessonId: 'QLT-002', tab: 'bai-giang' }, assistedLock).decision,
    'allow',
    'Already-assisted draft may consult help freely'
  );
  assert.deepEqual(getLockedRouteForDraft(assistedLock), {
    name: 'lesson',
    lessonId: 'QLT-002',
    tab: 'trac-nghiem',
  });
  console.log('[PASS] A.1 Centralized route guard & assisted persistence verified');

  // =========================================================================
  // A.2 DEEP TYPED STORAGE VALIDATOR, CORRUPT vs UNAVAILABLE, RECOMPUTATION, RUBRIC
  // =========================================================================
  const key = buildLessonStorageKey(lesson, DEFAULT_PROFILE);

  // 1. Corrupt JSON preserved untouched (never overwritten)
  const rawCorrupt = '{"recordVersion": 1, BROKEN';
  storage.setItem(key, rawCorrupt);
  const corruptLoad = loadGuidedStudyRecord(lesson, DEFAULT_PROFILE);
  assert.equal(corruptLoad.status, 'corrupt_data');
  assert.equal(corruptLoad.storageAvailable, true);
  assert.equal(corruptLoad.rawCorruptPayload, rawCorrupt);
  assert.equal(storage.getItem(key), rawCorrupt, 'Corrupt payload must NOT be overwritten');

  // 2. Storage unavailable cleanly separated from corrupt_data
  storage.throwOnAccess = true;
  const unavailLoad = loadGuidedStudyRecord(lesson, DEFAULT_PROFILE);
  assert.equal(unavailLoad.status, 'storage_unavailable');
  assert.equal(unavailLoad.storageAvailable, false);
  storage.throwOnAccess = false;
  storage.removeItem(key);

  // 3. Reject tampered score / passedIndependent via recomputation
  const realFailQuiz = buildValidQuizAttempt(lesson, {
    attemptId: 'q-tamper-1',
    phase: 'D0',
    finalizedLocalDate: '2026-12-01',
    passing: false,
  });
  assert.equal(realFailQuiz.passedIndependent, false);
  const tamperedRecord: GuidedStudyRecord = {
    ...baseRec,
    firstStudyLocalDate: '2026-12-01',
    quizAttempts: [
      {
        ...realFailQuiz,
        score: 5,
        hasCriticalError: false,
        passedIndependent: true,
      },
    ],
  };
  const tamperCheck = validateGuidedStudyRecord(tamperedRecord, lesson, DEFAULT_PROFILE);
  assert.equal(tamperCheck.valid, false, 'Tampered quiz score/pass MUST be rejected');

  // 4. Reject invalid calendar date, bad tab enum, unknown question/option/card IDs, duplicate attemptId, dual drafts, milestone reuse
  const badDateCheck = validateGuidedStudyRecord(
    { ...baseRec, firstStudyLocalDate: '2026-02-30' },
    lesson,
    DEFAULT_PROFILE
  );
  assert.equal(badDateCheck.valid, false, 'Invalid date 2026-02-30 must be rejected');

  const badTabCheck = validateGuidedStudyRecord(
    { ...baseRec, lastTab: 'hacked-tab' },
    lesson,
    DEFAULT_PROFILE
  );
  assert.equal(badTabCheck.valid, false, 'Invalid tab enum must be rejected');

  const validPassQuiz = buildValidQuizAttempt(lesson, {
    attemptId: 'q-dup-1',
    phase: 'D0',
    finalizedLocalDate: '2026-12-01',
  });
  const dupAttemptCheck = validateGuidedStudyRecord(
    { ...baseRec, quizAttempts: [validPassQuiz, validPassQuiz] },
    lesson,
    DEFAULT_PROFILE
  );
  assert.equal(dupAttemptCheck.valid, false, 'Duplicate attemptId must be rejected');

  const reusedMilestoneCheck = validateGuidedStudyRecord(
    {
      ...baseRec,
      firstStudyLocalDate: '2026-12-01',
      quizAttempts: [validPassQuiz],
      milestones: scheduleMilestonesFromStartDate(
        lesson,
        createInitialMilestones(lesson),
        '2026-12-01'
      ).map((m) =>
        m.phase === 'D0' || m.phase === 'D1' ? { ...m, attemptIds: ['q-dup-1'] } : m
      ),
    },
    lesson,
    DEFAULT_PROFILE
  );
  assert.equal(
    reusedMilestoneCheck.valid,
    false,
    'Reusing one attemptId across D0 and D1 MUST be rejected'
  );

  // Dual unsubmitted drafts rejected
  const dualDraftCheck = validateGuidedStudyRecord(
    {
      ...recWithDraft,
      activePracticeDraft: {
        attemptId: 'p-dual-1',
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
    },
    lesson,
    DEFAULT_PROFILE
  );
  assert.equal(dualDraftCheck.valid, false, 'Dual unsubmitted drafts must be rejected');

  // 5. Build 02 -> Build 03 safe migration preserves valid attempts/flashcards/read marks
  const build02Record = {
    recordVersion: 1,
    profile: DEFAULT_PROFILE,
    courseId: lesson.courseId,
    lessonId: lesson.id,
    contentVersion: lesson.contentVersion,
    readSectionIds: ['s01', 's02'],
    videoMarkedWatched: true,
    lastTab: 'trac-nghiem',
    flashcardRatings: { fc01: 'remembered' },
    activeQuizDraft: null,
    quizAttempts: [
      {
        attemptId: validPassQuiz.attemptId,
        startedAt: validPassQuiz.startedAt,
        submittedAt: validPassQuiz.submittedAt,
        finalizedAt: validPassQuiz.finalizedAt,
        assisted: false,
        score: validPassQuiz.score,
        maxScore: validPassQuiz.maxScore,
        hasCriticalError: false,
        passedIndependent: true,
        responses: validPassQuiz.responses,
        selfChecks: validPassQuiz.selfChecks,
      },
    ],
    activePracticeDraft: null,
    practiceAttempts: [],
    updatedAt: '2026-12-01T08:05:00.000Z',
  };
  const migrationRes = validateGuidedStudyRecord(build02Record, lesson, DEFAULT_PROFILE);
  assert.equal(migrationRes.valid, true, `Build 02 migration failed: ${migrationRes.errors.join('; ')}`);
  assert.equal(migrationRes.migratedFromBuild02, true);
  assert.equal(migrationRes.record?.firstStudyLocalDate, null);
  assert.equal(migrationRes.record?.quizAttempts[0].phase, 'extra');
  assert.deepEqual(migrationRes.record?.readSectionIds, ['s01', 's02']);

  // 6. Practice rubric hardening: unconfirmed exclusion (idx 1) or 3-gate (idx 2) blocks independent pass
  const pracMissingExclusionRubric = buildValidPracticeAttempt(lesson, {
    attemptId: 'p-no-excl',
    finalizedLocalDate: '2026-12-01',
    rubricConfirmed: [true, false, true, true],
  });
  assert.equal(pracMissingExclusionRubric.rubricScore, 3);
  assert.equal(pracMissingExclusionRubric.hasCriticalError, true);
  assert.equal(pracMissingExclusionRubric.passedIndependent, false);

  const pracMissingGatesRubric = buildValidPracticeAttempt(lesson, {
    attemptId: 'p-no-gates',
    finalizedLocalDate: '2026-12-01',
    rubricConfirmed: [true, true, false, true],
  });
  assert.equal(pracMissingGatesRubric.hasCriticalError, true);
  assert.equal(pracMissingGatesRubric.passedIndependent, false);
  console.log('[PASS] A.2 Deep typed validator, corrupt isolation, recomputation, Build 02 migration & practice rubric verified');

  // =========================================================================
  // B.1 PURE LOCAL CALENDAR ARITHMETIC & SPACED REPETITION RULES
  // =========================================================================
  assert.equal(addLocalCalendarDays('2026-01-31', 1), '2026-02-01', 'Month-end rollover');
  assert.equal(addLocalCalendarDays('2026-02-28', 1), '2026-03-01', 'Non-leap Feb rollover');
  assert.equal(addLocalCalendarDays('2028-02-28', 1), '2028-02-29', 'Leap year Feb 29');
  assert.equal(addLocalCalendarDays('2028-02-28', 30), '2028-03-29', 'Leap year +30 days');
  assert.equal(addLocalCalendarDays('2026-12-28', 7), '2027-01-04', 'Year-end rollover');

  // Unstarted lesson -> chua_hoc (reading/video/flashcards never pass)
  const unstartedSummary = evaluateLessonReviewSummary(
    lesson,
    null,
    createInitialMilestones(lesson),
    [],
    [],
    '2026-12-01'
  );
  assert.equal(unstartedSummary.learningStatus, 'chua_hoc');
  assert.equal(unstartedSummary.pilotThresholdMet, false);

  // T0 completed only -> locks start date, T0 NEVER counts as pass
  const t0Attempt = buildValidQuizAttempt(lesson, {
    attemptId: 'q-t0',
    phase: 'T0',
    finalizedLocalDate: '2026-12-01',
  });
  const milestonesAfterT0 = scheduleMilestonesFromStartDate(
    lesson,
    createInitialMilestones(lesson),
    '2026-12-01'
  ).map((m) => (m.phase === 'T0' ? { ...m, attemptIds: ['q-t0'], actualDate: '2026-12-01' } : m));
  const afterT0Summary = evaluateLessonReviewSummary(
    lesson,
    '2026-12-01',
    milestonesAfterT0,
    [t0Attempt],
    [],
    '2026-12-01'
  );
  assert.equal(afterT0Summary.d0Passed, false);
  assert.equal(afterT0Summary.pilotThresholdMet, false);
  assert.equal(afterT0Summary.milestones.find((m) => m.phase === 'T0')?.passedIndependent, false);

  // Complete D0 on time (2026-12-01), D1 late (2026-12-03 vs scheduled 2026-12-02), Practice independent -> dat_nguong_pilot, while D7/D30 remain upcoming!
  const d0Attempt = buildValidQuizAttempt(lesson, {
    attemptId: 'q-d0',
    phase: 'D0',
    finalizedLocalDate: '2026-12-01',
  });
  const d1LateAttempt = buildValidQuizAttempt(lesson, {
    attemptId: 'q-d1-late',
    phase: 'D1',
    finalizedLocalDate: '2026-12-03',
  });
  const pracPassAttempt = buildValidPracticeAttempt(lesson, {
    attemptId: 'p-pass-1',
    finalizedLocalDate: '2026-12-01',
  });

  const milestonesPilot = milestonesAfterT0.map((m) => {
    if (m.phase === 'D0') return { ...m, attemptIds: ['q-d0'], actualDate: '2026-12-01' };
    if (m.phase === 'D1') return { ...m, attemptIds: ['q-d1-late'], actualDate: '2026-12-03' };
    return m;
  });

  const pilotSummary = evaluateLessonReviewSummary(
    lesson,
    '2026-12-01',
    milestonesPilot,
    [t0Attempt, d0Attempt, d1LateAttempt],
    [pracPassAttempt],
    '2026-12-03'
  );
  assert.equal(pilotSummary.d0Passed, true);
  assert.equal(pilotSummary.d1Passed, true);
  assert.equal(pilotSummary.practicePassed, true);
  assert.equal(pilotSummary.pilotThresholdMet, true);
  assert.equal(pilotSummary.learningStatus, 'dat_nguong_pilot');
  const d1View = pilotSummary.milestones.find((m) => m.phase === 'D1')!;
  assert.equal(d1View.scheduledDate, '2026-12-02', 'Scheduled date must never shift');
  assert.equal(d1View.actualDate, '2026-12-03', 'Actual late date recorded separately');
  assert.equal(d1View.status, 'completed_late');
  assert.equal(pilotSummary.d7Retention, 'upcoming', 'D7 retention must NOT be inferred from D1');
  assert.equal(pilotSummary.d30Retention, 'upcoming', 'D30 retention must NOT be inferred from D1');

  // Multi-contentVersion isolation check
  storage.setItem(`dtlearning:v1:${DEFAULT_PROFILE}:QLT108:QLT-002:0.9.0`, '{"old":true}');
  const olderKeys = listOtherContentVersionKeys('QLT108', 'QLT-002', lesson.contentVersion, DEFAULT_PROFILE);
  assert.equal(olderKeys.length, 1);
  assert.equal(olderKeys[0], `dtlearning:v1:${DEFAULT_PROFILE}:QLT108:QLT-002:0.9.0`);
  storage.removeItem(olderKeys[0]);
  console.log('[PASS] B.1 Pure calendar arithmetic, spaced repetition milestones, pilot threshold & version isolation verified');

  // =========================================================================
  // B.2 LESSON PACKAGE IMPORT PERSISTENCE ACROSS RELOAD & PROGRESS TRANSFER
  // =========================================================================
  // Build a second valid lesson package fixture derived from QLT-002 with new ID + valid SHA-256
  const fixtureRaw = JSON.parse(JSON.stringify(lesson));
  fixtureRaw.id = 'QLT-099';
  fixtureRaw.order = 99;
  fixtureRaw.title = 'Bài kiểm thử kỹ thuật nạp gói qua reload';
  fixtureRaw.sources[0].sha256 = sha256Utf8Hex(fixtureRaw.sources[0].text);

  const preview = previewImportLessonPackage(registry, JSON.stringify(fixtureRaw));
  assert.equal(preview.result.valid, true, 'Fixture package must validate cleanly');
  const committed = commitImportedLessonPackage(registry, preview.result.data!, preview.result);
  assert.equal(committed.persisted, true);

  // Simulate full reload by constructing a brand new initial registry from localStorage
  const reloadedRegistry = createInitialContentRegistry();
  assert(
    reloadedRegistry.lessons['QLT-099'],
    'Valid imported lesson package MUST persist across reload'
  );
  assert(
    reloadedRegistry.importedLessonIds.includes('QLT-099'),
    'Reloaded registry must track importedLessonIds'
  );

  // Invalid package rejected keeping existing valid QLT-002 & QLT-099 intact
  const badPkg = tryImportLessonPackage(reloadedRegistry, '{"id": "QLT-002", "broken": true}');
  assert.equal(badPkg.result.valid, false);
  assert.equal(badPkg.nextState.lessons['QLT-002'].title, lesson.title);
  assert(badPkg.nextState.lessons['QLT-099']);

  // Clean up fixture package via removeImportedLessonPackage (seeded QLT-002 untouched)
  const cleanedRegistry = removeImportedLessonPackage(reloadedRegistry, 'QLT-099');
  assert.equal(cleanedRegistry.lessons['QLT-099'], undefined);
  assert(cleanedRegistry.lessons['QLT-002'], 'Seeded QLT-002 must remain intact');

  // Progress Export works even when localStorage is blocked/full
  const recordA: GuidedStudyRecord = {
    ...baseRec,
    firstStudyLocalDate: '2026-12-01',
    milestones: milestonesPilot,
    quizAttempts: [t0Attempt, d0Attempt, d1LateAttempt],
    practiceAttempts: [pracPassAttempt],
    flashcardRatings: { fc01: 'remembered' },
    updatedAt: '2026-12-03T10:00:00.000Z',
  };
  storage.throwOnAccess = true;
  const exportedJson = exportProgressBundle(DEFAULT_PROFILE, { 'QLT-002': recordA }, registry.lessons);
  storage.throwOnAccess = false;
  assert(exportedJson.includes('dtlearning-progress-v1'));

  // Import blocked while an active unsubmitted draft exists
  const blockedAnalysis = analyzeProgressImport(
    exportedJson,
    DEFAULT_PROFILE,
    registry.lessons,
    { 'QLT-002': recWithDraft },
    true
  );
  assert.equal(blockedAnalysis.valid, false);
  assert.equal(blockedAnalysis.blockedByActiveAttempt, true);

  // Identical attemptId deduplicated cleanly with zero conflicts
  const dedupAnalysis = analyzeProgressImport(
    exportedJson,
    DEFAULT_PROFILE,
    registry.lessons,
    { 'QLT-002': recordA },
    false
  );
  assert.equal(dedupAnalysis.valid, true, `dedupAnalysis errors: ${dedupAnalysis.errors.join('; ')}`);
  assert.equal(dedupAnalysis.deduplicatedAttemptCount, 4);
  assert.equal(dedupAnalysis.newAttemptCount, 0);
  assert.equal(dedupAnalysis.conflicts.length, 0);

  // Conflict detection when same attemptId has differing content or flashcard differs
  const recordBMilestones = scheduleMilestonesFromStartDate(
    lesson,
    createInitialMilestones(lesson),
    '2026-12-02'
  ).map((m) => {
    if (m.phase === 'T0') return { ...m, attemptIds: ['q-t0'], actualDate: '2026-12-01' };
    if (m.phase === 'D0') return { ...m, attemptIds: ['q-d0'], actualDate: null };
    if (m.phase === 'D1') return { ...m, attemptIds: ['q-d1-late'], actualDate: '2026-12-03' };
    return m;
  });
  const recordB: GuidedStudyRecord = {
    ...recordA,
    firstStudyLocalDate: '2026-12-02',
    milestones: recordBMilestones,
    flashcardRatings: { fc01: 'needs_review' },
    quizAttempts: [
      t0Attempt,
      buildValidQuizAttempt(lesson, {
        attemptId: 'q-d0', // SAME attemptId, different responses/score
        phase: 'D0',
        finalizedLocalDate: '2026-12-02',
        passing: false,
      }),
      d1LateAttempt,
    ],
  };
  const conflictBundle = exportProgressBundle(DEFAULT_PROFILE, { 'QLT-002': recordB }, registry.lessons);
  const conflictAnalysis = analyzeProgressImport(
    conflictBundle,
    DEFAULT_PROFILE,
    registry.lessons,
    { 'QLT-002': recordA },
    false
  );
  assert.equal(
    conflictAnalysis.valid,
    true,
    `conflictAnalysis errors: ${conflictAnalysis.errors.join('; ')}`
  );
  assert(conflictAnalysis.conflicts.length >= 3, 'Must surface attemptId, start date & flashcard conflicts');

  const mergedKeepExisting = applyProgressImport(conflictAnalysis, 'keep_existing', { 'QLT-002': recordA });
  assert.equal(mergedKeepExisting['QLT-002'].firstStudyLocalDate, '2026-12-01');
  assert.equal(mergedKeepExisting['QLT-002'].flashcardRatings.fc01, 'remembered');
  assert.equal(mergedKeepExisting['QLT-002'].quizAttempts.find((a) => a.attemptId === 'q-d0')?.score, 5);

  const mergedUseImported = applyProgressImport(conflictAnalysis, 'use_imported', { 'QLT-002': recordA });
  assert.equal(mergedUseImported['QLT-002'].firstStudyLocalDate, '2026-12-02');
  assert.equal(mergedUseImported['QLT-002'].flashcardRatings.fc01, 'needs_review');

  // Scoped reset clears progress but NEVER deletes seeded lesson content
  saveGuidedStudyRecord(lesson, recordA, DEFAULT_PROFILE);
  const resetRes = resetLessonProgressInStorage(lesson, DEFAULT_PROFILE);
  assert.equal(resetRes.record.quizAttempts.length, 0);
  assert.equal(resetRes.record.firstStudyLocalDate, null);
  assert(createInitialContentRegistry().lessons['QLT-002'], 'Scoped reset must not touch content repository');
  console.log('[PASS] B.2 Package persistence across reload, in-memory export, conflict-aware import & scoped reset verified');

  // =========================================================================
  // C. VIDEO HONESTY, ZERO ANSWER LEAK SSR CHECK & DIST HYGIENE
  // =========================================================================
  const activeQuizHtml = renderToStaticMarkup(
    React.createElement(LessonQuizTab, {
      lesson,
      activeDraft: recWithDraft.activeQuizDraft,
      history: [],
      firstStudyLocalDate: null,
      preferredPhase: 'D0',
      activeDraftLock: quizLock,
      onSaveDraft: () => {},
      onFinalizeAttempt: () => {},
      onRequestExitWithHelp: () => {},
      onReturnToLockedDraft: () => {},
      onOpenReference: () => {},
    })
  );
  assert(
    !activeQuizHtml.includes(lesson.quiz[0].explanation),
    'Active unsubmitted quiz HTML must NOT leak official explanation'
  );

  const videoHtml = renderToStaticMarkup(
    React.createElement(LessonVideoTab, {
      lesson,
      videoMarkedWatched: false,
      onToggleVideoWatched: () => {},
      onSelectTab: () => {},
    })
  );
  assert(videoHtml.includes('5gnUUE0-5KM'), 'Video tab must reference locked YouTube ID 5gnUUE0-5KM');
  assert(!videoHtml.includes('bJ_3ywgxsXA'), 'Video tab must NOT reference old video ID bJ_3ywgxsXA');
  assert(
    videoHtml.includes('chưa được đối chiếu với tệp MP4/SRT cũ'),
    'Video tab must explicitly state new video is unverified against old MP4/SRT'
  );
  assert(
    videoHtml.includes('101 / 150 / 153'),
    'Video tab must mention YouTube embed error fallback'
  );

  const reviewTabHtml = renderToStaticMarkup(
    React.createElement(LessonReviewTab, {
      lesson,
      studyRecord: recordA,
      activeDraftLock: null,
      onStartQuizForPhase: () => {},
      onSkipT0AndStartToday: () => {},
      onOpenPracticeTab: () => {},
      onReturnToLockedDraft: () => {},
    })
  );
  assert(reviewTabHtml.includes('Ngưỡng đạt thử nghiệm (Pilot)'));
  assert(reviewTabHtml.includes('Đo duy trì dài hạn (D7 &amp; D30)'));

  const reviewViewHtml = renderToStaticMarkup(
    React.createElement(ReviewView, {
      catalog: registry.catalog!,
      lessons: registry.lessons,
      recordsByLessonId: { 'QLT-002': recordA },
      firstAvailableEntry: registry.catalog!.lessons.find((l) => l.id === 'QLT-002') ?? null,
      activeDraftLock: null,
      onOpenLessonTab: () => {},
      onLaunchMilestoneQuiz: () => {},
      onNavigateCatalog: () => {},
    })
  );
  assert(reviewViewHtml.includes('Lịch ôn tập'));

  if (fs.existsSync('dist')) {
    assert.equal(
      fs.existsSync('dist/assets/aistudio'),
      false,
      'dist/assets/aistudio must remain excluded from production build'
    );
  }
  console.log('[PASS] C. Video honesty, SSR zero-leak render & build hygiene verified');
  console.log('\nALL GATE 03 REGRESSION CHECKS PASSED.');
}

main();
