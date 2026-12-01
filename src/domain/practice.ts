import type { LessonCase, LessonReviewConfig } from '../content/types';
import { applyVariantToRows, evaluateCaseRows } from './debt';

export interface PracticeDraft {
  attemptId: string;
  caseId: string;
  startedAt: string;
  assisted: boolean;
  selectedRowIds: string[];
  /** Stored as raw string input in triệu đồng for clean editing, converted to safe integer VND on check */
  baseDebtMillionsInput: string;
  exclusionReasonText: string;
  threeGatesText: string;
  variantDebtMillionsInput: string;
  variantReasonText: string;
  submittedAt: string | null;
  rubricConfirmed: boolean[];
}

export interface PracticeObjectiveCheck {
  expectedEligibleRowIds: string[];
  selectedRowsExactMatch: boolean;
  missingRowIds: string[];
  extraRowIds: string[];
  parsedBaseDebtVnd: number | null;
  expectedBaseDebtVnd: number;
  baseDebtExactMatch: boolean;
  parsedVariantDebtVnd: number | null;
  expectedVariantDebtVnd: number;
  variantDebtExactMatch: boolean;
  /** True when learner typed the right total but selected the wrong rows (N03 rule) */
  rightTotalWrongRows: boolean;
}

export interface PracticeEvaluation {
  objective: PracticeObjectiveCheck;
  rubricScore: number;
  rubricMax: number;
  hasCriticalError: boolean;
  passedIndependent: boolean;
  assisted: boolean;
}

export interface CompletedPracticeAttempt {
  attemptId: string;
  caseId: string;
  startedAt: string;
  submittedAt: string;
  finalizedAt: string;
  finalizedLocalDate: string;
  assisted: boolean;
  selectedRowIds: string[];
  baseDebtVnd: number | null;
  variantDebtVnd: number | null;
  exclusionReasonText: string;
  threeGatesText: string;
  variantReasonText: string;
  rubricConfirmed: boolean[];
  rubricScore: number;
  rubricMax: number;
  hasCriticalError: boolean;
  passedIndependent: boolean;
}

/**
 * Parses a learner-entered number in triệu đồng (supports integer or up to 6 decimals,
 * e.g. 46 or 46.5, no negatives, no NaN) into an exact safe integer VND amount.
 */
export function parseMillionsInputToVnd(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (!cleaned || !/^\d+(\.\d{1,6})?$/.test(cleaned)) {
    return null;
  }
  const [wholePart, fracPart = ''] = cleaned.split('.');
  const paddedFrac = fracPart.padEnd(6, '0');
  const combined = Number(wholePart) * 1_000_000 + Number(paddedFrac);
  if (!Number.isSafeInteger(combined) || combined < 0) {
    return null;
  }
  return combined;
}

export function formatVndToMillionsInput(amountVnd: number | null): string {
  if (amountVnd === null || !Number.isSafeInteger(amountVnd) || amountVnd < 0) return '';
  const whole = Math.floor(amountVnd / 1_000_000);
  const rem = amountVnd % 1_000_000;
  if (rem === 0) return String(whole);
  const frac = String(rem).padStart(6, '0').replace(/0+$/, '');
  return `${whole}.${frac}`;
}

/**
 * Evaluates a practice attempt strictly against package case rows, variant math, and
 * learner rubric self-verification. No keyword matching or LLM grading.
 *
 * Critical rules (A.2 / N01-N03):
 * - Right total with wrong row selection NEVER satisfies base credit and flags critical error.
 * - Missing exclusion reason, 3-gate reason, or variant reason blocks independent pass.
 * - Unconfirmed critical rubric items (exclusion reasoning / 3-gate reasoning when present)
 *   flag critical error and block independent pass.
 */
export function evaluatePracticeAttempt(
  practiceCase: LessonCase,
  review: LessonReviewConfig,
  draft: PracticeDraft
): PracticeEvaluation {
  const baseEval = evaluateCaseRows(practiceCase.rows);
  const variantRows = applyVariantToRows(practiceCase.rows, practiceCase.variant);
  const variantEval = evaluateCaseRows(variantRows);

  const expectedEligibleRowIds = baseEval.rows
    .filter((r) => r.isEligible)
    .map((r) => r.rowId);

  const selectedSet = new Set(draft.selectedRowIds);
  const expectedSet = new Set(expectedEligibleRowIds);

  const missingRowIds = expectedEligibleRowIds.filter((id) => !selectedSet.has(id));
  const extraRowIds = draft.selectedRowIds.filter((id) => !expectedSet.has(id));
  const selectedRowsExactMatch = missingRowIds.length === 0 && extraRowIds.length === 0;

  const parsedBaseDebtVnd = parseMillionsInputToVnd(draft.baseDebtMillionsInput);
  const parsedVariantDebtVnd = parseMillionsInputToVnd(draft.variantDebtMillionsInput);

  const baseDebtExactMatch = parsedBaseDebtVnd === baseEval.totalDebtVnd;
  const variantDebtExactMatch = parsedVariantDebtVnd === variantEval.totalDebtVnd;
  const rightTotalWrongRows = baseDebtExactMatch && !selectedRowsExactMatch;

  const rubricMax = review.practiceMax;
  const rubricCount = review.practiceRubric.length;

  const hasExclusionText = draft.exclusionReasonText.trim().length > 0;
  const hasThreeGatesText = draft.threeGatesText.trim().length > 0;
  const hasVariantText = draft.variantReasonText.trim().length > 0;

  // Compute rubric score from learner self-check, strictly gated by objective criteria and written text
  let rubricScore = 0;
  const awarded: boolean[] = [];
  for (let i = 0; i < rubricCount; i++) {
    const confirmed = Boolean(draft.rubricConfirmed[i]);
    let canAward = confirmed;

    // Item 0: base debt total & exact row selection (enforces N03)
    if (i === 0 && (!baseDebtExactMatch || !selectedRowsExactMatch)) {
      canAward = false;
    }
    // Item 1: exclusion reasoning requires written explanation
    if (i === 1 && !hasExclusionText) {
      canAward = false;
    }
    // Item 2: 3-gate reasoning requires written explanation
    if (i === 2 && !hasThreeGatesText) {
      canAward = false;
    }
    // Last item: variant total & written explanation
    if (i === rubricCount - 1 && (!variantDebtExactMatch || !hasVariantText)) {
      canAward = false;
    }

    awarded.push(canAward);
    if (canAward) rubricScore += 1;
  }

  // Key exclusion & 3-gate rubric confirmation required to avoid critical reasoning omission
  const keyReasoningRubricMissing =
    (rubricCount >= 2 && !awarded[1]) || (rubricCount >= 3 && !awarded[2]);

  const hasCriticalError =
    !selectedRowsExactMatch ||
    !baseDebtExactMatch ||
    !variantDebtExactMatch ||
    !hasExclusionText ||
    !hasThreeGatesText ||
    !hasVariantText ||
    keyReasoningRubricMissing;

  const passedIndependent =
    !draft.assisted &&
    rubricScore >= review.practicePass &&
    (!review.blockOnCriticalError || !hasCriticalError);

  return {
    objective: {
      expectedEligibleRowIds,
      selectedRowsExactMatch,
      missingRowIds,
      extraRowIds,
      parsedBaseDebtVnd,
      expectedBaseDebtVnd: baseEval.totalDebtVnd,
      baseDebtExactMatch,
      parsedVariantDebtVnd,
      expectedVariantDebtVnd: variantEval.totalDebtVnd,
      variantDebtExactMatch,
      rightTotalWrongRows,
    },
    rubricScore,
    rubricMax,
    hasCriticalError,
    passedIndependent,
    assisted: draft.assisted,
  };
}
