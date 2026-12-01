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

  // Compute rubric score from learner self-check, with objective gating on numeric/row criteria
  let rubricScore = 0;
  for (let i = 0; i < rubricCount; i++) {
    const confirmed = Boolean(draft.rubricConfirmed[i]);
    if (!confirmed) continue;
    // Item 0 typically covers base total & rows (enforce N03: wrong rows cannot claim full base credit)
    if (i === 0 && (!baseDebtExactMatch || !selectedRowsExactMatch)) {
      continue;
    }
    // Last item covers variant total if variant exists
    if (i === rubricCount - 1 && !variantDebtExactMatch) {
      continue;
    }
    rubricScore += 1;
  }

  const hasCriticalError =
    !selectedRowsExactMatch ||
    !baseDebtExactMatch ||
    !variantDebtExactMatch ||
    draft.exclusionReasonText.trim().length === 0 ||
    draft.threeGatesText.trim().length === 0;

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
