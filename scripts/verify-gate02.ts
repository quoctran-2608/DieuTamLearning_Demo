import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createInitialContentRegistry } from '../src/content/catalogStore';
import { evaluateCaseRows } from '../src/domain/debt';
import { orderFlashcardsDeterministically } from '../src/domain/flashcard';
import { buildOptionOrderMap, evaluateQuizAttempt } from '../src/domain/quiz';
import { evaluatePracticeAttempt, parseMillionsInputToVnd } from '../src/domain/practice';
import { buildYouTubeEmbedUrl, isYouTubeVideo } from '../src/domain/video';

function main() {
  const registry = createInitialContentRegistry();
  const lesson = registry.lessons['QLT-002'];
  assert(lesson, 'QLT-002 must load cleanly');

  // 1. Video link update verification (Item 0 & Item 6)
  assert(isYouTubeVideo(lesson.video));
  assert.equal(lesson.video.videoId, '5gnUUE0-5KM');
  assert.equal(lesson.video.url, 'https://www.youtube.com/watch?v=5gnUUE0-5KM');
  assert.equal(
    buildYouTubeEmbedUrl(lesson.video.videoId),
    'https://www.youtube-nocookie.com/embed/5gnUUE0-5KM'
  );
  assert.equal(lesson.video.status, 'unreviewed');
  assert.equal(lesson.video.transcriptStatus, 'missing');
  console.log('[PASS] Video updated to 5gnUUE0-5KM with unreviewed/missing statuses preserved');

  // 2. Worked Example M (M01, M02, M03)
  const caseM = lesson.cases.find((c) => c.mode === 'worked_example');
  assert(caseM, 'Worked example M must exist');

  const mBase = evaluateCaseRows(caseM.rows);
  assert.equal(mBase.totalUnpaidVnd, 157_000_000, 'M01: total unpaid must be 157M');
  assert.equal(mBase.totalDebtVnd, 101_000_000, 'M01: total debt must be 101M');

  const mPay30 = evaluateCaseRows(
    caseM.rows.map((r) => (r.id === 'vat' ? { ...r, paidVnd: 30_000_000 } : r))
  );
  assert.equal(mPay30.totalUnpaidVnd, 127_000_000, 'M02: unpaid after +30M must be 127M');
  assert.equal(mPay30.totalDebtVnd, 71_000_000, 'M02: debt after +30M must be 71M');

  const mPay80 = evaluateCaseRows(
    caseM.rows.map((r) => (r.id === 'vat' ? { ...r, paidVnd: 80_000_000 } : r))
  );
  assert.equal(mPay80.totalUnpaidVnd, 77_000_000, 'M02: unpaid after +80M must be 77M');
  assert.equal(mPay80.totalDebtVnd, 21_000_000, 'M02: debt after +80M must be 21M');

  assert.throws(
    () => evaluateCaseRows(caseM.rows.map((r) => (r.id === 'vat' ? { ...r, paidVnd: 80_000_001 } : r))),
    'M03: paid > amount must throw'
  );
  assert.throws(
    () => evaluateCaseRows(caseM.rows.map((r) => (r.id === 'vat' ? { ...r, paidVnd: -1 } : r))),
    'M03: negative paid must throw'
  );
  console.log('[PASS] Worked Example M (M01-M03): 157/101M, +30M->127/71M, +80M->77/21M, bounds guarded');

  // 3. Flashcard deterministic prioritization (FC01)
  const ordered = orderFlashcardsDeterministically(lesson.flashcards, {
    fc01: 'remembered',
    fc03: 'needs_review',
  });
  assert.deepEqual(
    ordered.map((c) => c.id),
    ['fc03', 'fc02', 'fc01'],
    'FC01: needs_review first, unrated second, remembered last'
  );
  console.log('[PASS] Flashcard deterministic ordering (FC01): needs_review -> unrated -> remembered');

  // 4. Quiz grading by option ID + explanation self-check + critical error + assisted (Q01-Q05)
  const shuffledMap = buildOptionOrderMap(lesson.quiz, true, 'seed-test-1');
  assert.equal(Object.keys(shuffledMap).length, 4, '4 single_choice questions shuffled');

  // Q01: All 5 correct + self-verified => 5/5 pass
  const qAllCorrect = evaluateQuizAttempt(
    lesson.quiz,
    lesson.review,
    {
      q01: { selectedOptionId: 'b', explanationText: 'Khoản thu khác theo Điều 4 k.2 và Điều 38 k.1 b' },
      q02: { selectedOptionId: 'b', explanationText: 'Chưa hết hạn nộp nên chưa là tiền thuế nợ' },
      q03: { selectedOptionId: 'a', explanationText: 'Tiền phạt do CQ thuế quản lý thu đã hết hạn' },
      q04: { selectedOptionId: 'b', explanationText: 'Ngoài phạm vi quản lý thu của CQ thuế' },
      q05: { explanationText: '4 loại khoản và 3 cửa lọc đầy đủ' },
    },
    {
      q01: { explanationConfirmed: true },
      q02: { explanationConfirmed: true },
      q03: { explanationConfirmed: true },
      q04: { explanationConfirmed: true },
      q05: { rubricConfirmed: [true, true] },
    },
    false
  );
  assert.equal(qAllCorrect.score, 5);
  assert.equal(qAllCorrect.hasCriticalError, false);
  assert.equal(qAllCorrect.passedIndependent, true);

  // Q02a: Correct choice on critical q02 but explanation NOT confirmed => 4/5 with critical error => NOT passed
  const qMissingCriticalExp = evaluateQuizAttempt(
    lesson.quiz,
    lesson.review,
    {
      q01: { selectedOptionId: 'b', explanationText: 'ok' },
      q02: { selectedOptionId: 'b', explanationText: 'sai lý do' },
      q03: { selectedOptionId: 'a', explanationText: 'ok' },
      q04: { selectedOptionId: 'b', explanationText: 'ok' },
      q05: { explanationText: 'đủ 2 nhóm' },
    },
    {
      q01: { explanationConfirmed: true },
      q02: { explanationConfirmed: false },
      q03: { explanationConfirmed: true },
      q04: { explanationConfirmed: true },
      q05: { rubricConfirmed: [true, true] },
    },
    false
  );
  assert.equal(qMissingCriticalExp.score, 4);
  assert.equal(qMissingCriticalExp.hasCriticalError, true);
  assert.equal(qMissingCriticalExp.passedIndependent, false);

  // Q05: Assisted attempt with 5/5 cannot pass independently
  const qAssisted = evaluateQuizAttempt(
    lesson.quiz,
    lesson.review,
    {
      q01: { selectedOptionId: 'b', explanationText: 'ok' },
      q02: { selectedOptionId: 'b', explanationText: 'ok' },
      q03: { selectedOptionId: 'a', explanationText: 'ok' },
      q04: { selectedOptionId: 'b', explanationText: 'ok' },
      q05: { explanationText: 'ok' },
    },
    {
      q01: { explanationConfirmed: true },
      q02: { explanationConfirmed: true },
      q03: { explanationConfirmed: true },
      q04: { explanationConfirmed: true },
      q05: { rubricConfirmed: [true, true] },
    },
    true
  );
  assert.equal(qAssisted.score, 5);
  assert.equal(qAssisted.passedIndependent, false);
  console.log('[PASS] Quiz grading (Q01-Q05): option-ID grading, self-check gating, critical error block, assisted block');

  // 5. Practice N evaluation (N01, N02, N03)
  const caseN = lesson.cases.find((c) => c.mode === 'practice');
  assert(caseN, 'Practice case N must exist');
  assert.equal(parseMillionsInputToVnd('46'), 46_000_000);
  assert.equal(parseMillionsInputToVnd('-5'), null);
  assert.equal(parseMillionsInputToVnd('abc'), null);

  // N01 + N02: exact rows + 46M + 34M + all 4 rubric confirmed => 4/4 independent pass
  const nPass = evaluatePracticeAttempt(caseN, lesson.review, {
    attemptId: 'p1',
    caseId: caseN.id,
    startedAt: '2026-12-01T00:00:00Z',
    assisted: false,
    selectedRowIds: ['vat', 'land', 'late', 'fine'],
    baseDebtMillionsInput: '46',
    exclusionReasonText: 'Loại TNDN 20 triệu chưa hết hạn và phạt 5 triệu ngoài phạm vi CQ thuế',
    threeGatesText: 'Đúng loại và phạm vi, đã hết hạn hợp pháp, còn chưa nộp ngân sách',
    variantDebtMillionsInput: '34',
    variantReasonText: 'Thuê đất 12 triệu được gia hạn hợp lệ nên chưa hết hạn, còn 34 triệu',
    submittedAt: '2026-12-01T00:05:00Z',
    rubricConfirmed: [true, true, true, true],
  });
  assert.equal(nPass.objective.selectedRowsExactMatch, true);
  assert.equal(nPass.objective.baseDebtExactMatch, true);
  assert.equal(nPass.objective.variantDebtExactMatch, true);
  assert.equal(nPass.rubricScore, 4);
  assert.equal(nPass.hasCriticalError, false);
  assert.equal(nPass.passedIndependent, true);

  // N03: Right total (46M) but WRONG rows (included cit instead of land) => flagged & blocked
  const nWrongRows = evaluatePracticeAttempt(caseN, lesson.review, {
    attemptId: 'p2',
    caseId: caseN.id,
    startedAt: '2026-12-01T00:00:00Z',
    assisted: false,
    selectedRowIds: ['vat', 'cit', 'late', 'fine'],
    baseDebtMillionsInput: '46',
    exclusionReasonText: 'Thiếu lý do đúng',
    threeGatesText: '3 cửa',
    variantDebtMillionsInput: '34',
    variantReasonText: 'Gia hạn',
    submittedAt: '2026-12-01T00:05:00Z',
    rubricConfirmed: [true, true, true, true],
  });
  assert.equal(nWrongRows.objective.rightTotalWrongRows, true);
  assert.equal(nWrongRows.hasCriticalError, true);
  assert.equal(nWrongRows.passedIndependent, false);
  assert.equal(nWrongRows.rubricScore, 3, 'Item 0 must not award credit when rows are wrong');
  console.log('[PASS] Practice N (N01-N03): 46M/34M exact check, wrong-rows-right-total guard, rubric gating');

  // 6. Verify production build hygiene (dist/assets/aistudio must NOT exist after build)
  if (fs.existsSync('dist')) {
    assert.equal(
      fs.existsSync('dist/assets/aistudio'),
      false,
      'Internal public/assets/aistudio must be excluded from dist/ build output'
    );
    console.log('[PASS] Build hygiene verified: dist/assets/aistudio is excluded from production bundle');
  }

  console.log('\nALL GATE 02 INTERACTIVE & HYGIENE CHECKS PASSED.');
}

main();
