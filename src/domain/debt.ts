import type { CaseRow, CaseVariant, DebtRowKind, LessonCase } from '../content/types';

const ALLOWED_KINDS = new Set<DebtRowKind>(['tax', 'other', 'late', 'fine']);

export interface RowDebtEvaluation {
  rowId: string;
  balanceVnd: number;
  eligibleDebtVnd: number;
  isEligible: boolean;
  exclusionReason: 'out_of_scope' | 'not_overdue' | 'zero_balance' | null;
}

export interface CaseDebtEvaluation {
  totalUnpaidVnd: number;
  totalDebtVnd: number;
  rows: RowDebtEvaluation[];
}

export function isSafeNonNegativeInteger(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0
  );
}

export function evaluateRowDebt(row: CaseRow): RowDebtEvaluation {
  if (!ALLOWED_KINDS.has(row.kind)) {
    throw new Error(`Loại khoản không hợp lệ: ${String(row.kind)}`);
  }
  if (!isSafeNonNegativeInteger(row.amountVnd) || !isSafeNonNegativeInteger(row.paidVnd)) {
    throw new Error(`Số tiền VND phải là số nguyên an toàn không âm ở dòng ${row.id}`);
  }
  if (row.paidVnd > row.amountVnd) {
    throw new Error(`paidVnd (${row.paidVnd}) vượt quá amountVnd (${row.amountVnd}) ở dòng ${row.id}`);
  }

  const balanceVnd = row.amountVnd - row.paidVnd;

  if (!row.inScope) {
    return {
      rowId: row.id,
      balanceVnd,
      eligibleDebtVnd: 0,
      isEligible: false,
      exclusionReason: 'out_of_scope',
    };
  }

  if (!row.overdue) {
    return {
      rowId: row.id,
      balanceVnd,
      eligibleDebtVnd: 0,
      isEligible: false,
      exclusionReason: 'not_overdue',
    };
  }

  if (balanceVnd <= 0) {
    return {
      rowId: row.id,
      balanceVnd: 0,
      eligibleDebtVnd: 0,
      isEligible: false,
      exclusionReason: 'zero_balance',
    };
  }

  return {
    rowId: row.id,
    balanceVnd,
    eligibleDebtVnd: balanceVnd,
    isEligible: true,
    exclusionReason: null,
  };
}

export function evaluateCaseRows(rows: CaseRow[]): CaseDebtEvaluation {
  const evaluated = rows.map(evaluateRowDebt);
  let totalUnpaidVnd = 0;
  let totalDebtVnd = 0;

  for (const r of evaluated) {
    totalUnpaidVnd += r.balanceVnd;
    totalDebtVnd += r.eligibleDebtVnd;
  }

  return {
    totalUnpaidVnd,
    totalDebtVnd,
    rows: evaluated,
  };
}

export function applyVariantToRows(rows: CaseRow[], variant: CaseVariant): CaseRow[] {
  let found = false;
  const nextRows = rows.map((row) => {
    if (row.id !== variant.rowId) return row;
    found = true;

    if (variant.kind === 'additional_payment') {
      if (!isSafeNonNegativeInteger(variant.valueVnd)) {
        throw new Error(`Giá trị nộp thêm không hợp lệ ở biến thể ${variant.id}`);
      }
      const nextPaid = row.paidVnd + variant.valueVnd;
      if (nextPaid > row.amountVnd) {
        throw new Error(
          `Biến thể ${variant.id} làm tổng số đã nộp (${nextPaid}) vượt số phải nộp (${row.amountVnd}) ở dòng ${row.id}`
        );
      }
      return { ...row, paidVnd: nextPaid };
    }

    if (variant.kind === 'valid_extension_not_due') {
      return { ...row, overdue: false };
    }

    throw new Error(`Loại biến thể không hỗ trợ: ${String(variant.kind)}`);
  });

  if (!found) {
    throw new Error(`Biến thể ${variant.id} tham chiếu rowId không tồn tại: ${variant.rowId}`);
  }

  return nextRows;
}

export function verifyCaseExpectedDebts(lessonCase: LessonCase): {
  baseDebtVnd: number;
  variantDebtVnd: number;
  baseMatches: boolean;
  variantMatches: boolean;
} {
  const baseEval = evaluateCaseRows(lessonCase.rows);
  const variantRows = applyVariantToRows(lessonCase.rows, lessonCase.variant);
  const variantEval = evaluateCaseRows(variantRows);

  return {
    baseDebtVnd: baseEval.totalDebtVnd,
    variantDebtVnd: variantEval.totalDebtVnd,
    baseMatches: baseEval.totalDebtVnd === lessonCase.expectedDebtVnd,
    variantMatches: variantEval.totalDebtVnd === lessonCase.variant.expectedDebtVnd,
  };
}

export function formatVndMillions(amountVnd: number): string {
  if (amountVnd % 1_000_000 === 0) {
    return `${(amountVnd / 1_000_000).toLocaleString('vi-VN')} triệu đồng`;
  }
  return `${amountVnd.toLocaleString('vi-VN')} đồng`;
}
