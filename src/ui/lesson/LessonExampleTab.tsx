import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Info,
  RotateCcw,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
import type { CaseRow, DebtRowKind, LessonCase, LessonPackage } from '../../content/types';
import { resolveLessonReferences } from '../../content/referenceResolver';
import { evaluateCaseRows, formatVndMillions } from '../../domain/debt';

interface LessonExampleTabProps {
  lesson: LessonPackage;
  onOpenReference: (refId: string) => void;
}

const KIND_LABELS: Record<DebtRowKind, string> = {
  tax: 'Thuế',
  other: 'Khoản thu khác',
  late: 'Tiền chậm nộp',
  fine: 'Tiền phạt',
};

function exclusionReasonText(
  reason: 'out_of_scope' | 'not_overdue' | 'zero_balance' | null
): string {
  switch (reason) {
    case 'out_of_scope':
      return 'Loại: ngoài phạm vi cơ quan quản lý thuế quản lý thu';
    case 'not_overdue':
      return 'Loại: chưa hết thời hạn nộp theo quy định';
    case 'zero_balance':
      return 'Không còn số dư chưa nộp';
    default:
      return 'Đủ cả 3 cửa — cộng vào tiền thuế nợ';
  }
}

const WorkedExampleCard: React.FC<{
  lesson: LessonPackage;
  exampleCase: LessonCase;
  onOpenReference: (refId: string) => void;
}> = ({ lesson, exampleCase, onOpenReference }) => {
  const targetRow = React.useMemo(
    () => exampleCase.rows.find((r) => r.id === exampleCase.variant.rowId) ?? null,
    [exampleCase]
  );

  const maxAdditionalVnd = targetRow ? targetRow.amountVnd - targetRow.paidVnd : 0;
  const maxAdditionalMillions = Math.floor(maxAdditionalVnd / 1_000_000);
  const variantMillions = Math.floor(exampleCase.variant.valueVnd / 1_000_000);

  const [additionalVnd, setAdditionalVnd] = React.useState<number>(0);
  const [inputText, setInputText] = React.useState<string>('0');
  const [inputError, setInputError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setAdditionalVnd(0);
    setInputText('0');
    setInputError(null);
  }, [exampleCase.id]);

  const applyMillionsValue = (millions: number) => {
    const vnd = millions * 1_000_000;
    if (!Number.isSafeInteger(vnd) || vnd < 0 || vnd > maxAdditionalVnd) {
      setInputError(
        `Vui lòng nhập số nguyên từ 0 đến ${maxAdditionalMillions.toLocaleString('vi-VN')} triệu đồng.`
      );
      return;
    }
    setAdditionalVnd(vnd);
    setInputText(String(millions));
    setInputError(null);
  };

  const handleTextInputChange = (raw: string) => {
    setInputText(raw);
    const trimmed = raw.trim();
    if (trimmed === '') {
      setInputError(
        `Chưa nhập số tiền. Giá trị hợp lệ: 0 đến ${maxAdditionalMillions.toLocaleString('vi-VN')} triệu đồng.`
      );
      return;
    }
    if (!/^-?\d+$/.test(trimmed)) {
      setInputError('Chỉ chấp nhận số nguyên (đơn vị: triệu đồng), không nhập chữ hoặc số thập phân.');
      return;
    }
    const parsedMillions = Number(trimmed);
    if (!Number.isSafeInteger(parsedMillions) || parsedMillions < 0) {
      setInputError('Không được nhập số âm. Vui lòng nhập từ 0 triệu đồng trở lên.');
      return;
    }
    const vnd = parsedMillions * 1_000_000;
    if (vnd > maxAdditionalVnd) {
      setInputError(
        `Số nộp thêm vượt quá số còn phải nộp của ${targetRow?.label ?? 'khoản này'} (tối đa ${maxAdditionalMillions.toLocaleString('vi-VN')} triệu đồng).`
      );
      return;
    }
    setAdditionalVnd(vnd);
    setInputError(null);
  };

  const adjustedRows: CaseRow[] = React.useMemo(() => {
    if (
      exampleCase.variant.kind !== 'additional_payment' ||
      !targetRow ||
      additionalVnd === 0
    ) {
      return exampleCase.rows;
    }
    return exampleCase.rows.map((row) =>
      row.id === targetRow.id ? { ...row, paidVnd: row.paidVnd + additionalVnd } : row
    );
  }, [exampleCase.rows, exampleCase.variant.kind, targetRow, additionalVnd]);

  const evaluation = React.useMemo(() => evaluateCaseRows(adjustedRows), [adjustedRows]);
  const resolvedRefs = React.useMemo(
    () => resolveLessonReferences(lesson, exampleCase.refs),
    [lesson, exampleCase.refs]
  );

  const rowEvalMap = React.useMemo(() => {
    const map = new Map<string, (typeof evaluation.rows)[number]>();
    for (const r of evaluation.rows) {
      map.set(r.rowId, r);
    }
    return map;
  }, [evaluation.rows]);

  return (
    <section className="rounded-2xl border border-line bg-surface card-elevated p-5 sm:p-7 space-y-6">
      <div className="space-y-2">
        <div className="text-xs font-semibold text-brand">Ví dụ minh họa tương tác (VND nguyên)</div>
        <h2 className="text-xl sm:text-2xl font-bold text-ink">{exampleCase.title}</h2>
        <div className="flex items-start gap-2 rounded-xl border border-line bg-surface-subtle px-4 py-3 text-sm text-muted">
          <Info className="h-4 w-4 shrink-0 mt-0.5 text-brand" aria-hidden="true" />
          <span>
            <strong className="font-semibold text-ink">Giả định:</strong> {exampleCase.assumptions}
          </span>
        </div>
      </div>

      {/* Live summary KPIs (2-column clean cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-line bg-surface-subtle p-4 sm:p-5 space-y-1">
          <div className="text-sm text-muted">Tổng nghĩa vụ còn chưa thanh toán</div>
          <div className="text-2xl sm:text-[30px] font-bold text-ink tabular-nums">
            {formatVndMillions(evaluation.totalUnpaidVnd)}
          </div>
          <div className="text-xs text-muted tabular-nums">
            Chính xác: {evaluation.totalUnpaidVnd.toLocaleString('vi-VN')} đồng
          </div>
        </div>

        <div className="rounded-2xl border border-ok/35 bg-ok-soft/55 p-4 sm:p-5 space-y-1">
          <div className="text-sm font-medium text-ok">Tiền thuế nợ theo khoản 4 Điều 4</div>
          <div className="text-2xl sm:text-[30px] font-bold text-ok tabular-nums">
            {formatVndMillions(evaluation.totalDebtVnd)}
          </div>
          <div className="text-xs text-ok/90 tabular-nums">
            Chính xác: {evaluation.totalDebtVnd.toLocaleString('vi-VN')} đồng · Loại{' '}
            {formatVndMillions(evaluation.totalUnpaidVnd - evaluation.totalDebtVnd)}
          </div>
        </div>
      </div>

      {/* Interactive Additional Payment Simulator for worked_example variant */}
      {exampleCase.variant.kind === 'additional_payment' && targetRow && (
        <div className="rounded-2xl border border-brand/25 bg-brand-soft/35 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-ink">
              <SlidersHorizontal className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
              <span>
                Thử nghiệm nộp thêm cho khoản: {targetRow.label}
              </span>
            </div>
            <span className="text-sm font-bold text-brand tabular-nums">
              Đang nộp thêm: {(additionalVnd / 1_000_000).toLocaleString('vi-VN')} triệu đồng
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[1fr_200px] gap-4 items-center">
            <div className="space-y-1.5">
              <label htmlFor={`slider-${exampleCase.id}`} className="sr-only">
                Thanh trượt số tiền nộp thêm (triệu đồng)
              </label>
              <input
                id={`slider-${exampleCase.id}`}
                type="range"
                min={0}
                max={maxAdditionalMillions}
                step={1}
                value={additionalVnd / 1_000_000}
                onChange={(e) => applyMillionsValue(Number(e.target.value))}
                className="w-full accent-brand h-2.5 cursor-pointer"
              />
              <div className="flex justify-between text-xs text-muted tabular-nums">
                <span>0 triệu</span>
                <span>Biến thể: {variantMillions} triệu</span>
                <span>Tối đa: {maxAdditionalMillions} triệu</span>
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor={`num-${exampleCase.id}`}
                className="block text-xs font-semibold text-ink"
              >
                Nhập số nộp thêm (triệu đồng)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id={`num-${exampleCase.id}`}
                  type="text"
                  inputMode="numeric"
                  value={inputText}
                  onChange={(e) => handleTextInputChange(e.target.value)}
                  aria-invalid={Boolean(inputError)}
                  className={`w-full min-h-[44px] rounded-xl border bg-surface px-3.5 text-base font-semibold text-ink tabular-nums ${
                    inputError ? 'border-danger' : 'border-line focus:border-brand'
                  }`}
                />
                <span className="text-xs font-semibold text-muted whitespace-nowrap">triệu</span>
              </div>
            </div>
          </div>

          {inputError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-danger/35 bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{inputError}</span>
            </div>
          )}

          {/* Quick preset buttons derived strictly from data */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => applyMillionsValue(0)}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                additionalVnd === 0
                  ? 'border-brand bg-brand text-white'
                  : 'border-line bg-surface text-ink hover:bg-surface-subtle'
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mặc định (0 triệu)</span>
            </button>

            <button
              type="button"
              onClick={() => applyMillionsValue(variantMillions)}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                additionalVnd === exampleCase.variant.valueVnd
                  ? 'border-brand bg-brand text-white'
                  : 'border-line bg-surface text-ink hover:bg-surface-subtle'
              }`}
            >
              <span>
                Biến thể bài học (+{variantMillions.toLocaleString('vi-VN')} triệu)
              </span>
            </button>

            <button
              type="button"
              onClick={() => applyMillionsValue(maxAdditionalMillions)}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                additionalVnd === maxAdditionalVnd
                  ? 'border-brand bg-brand text-white'
                  : 'border-line bg-surface text-ink hover:bg-surface-subtle'
              }`}
            >
              <span>Nộp đủ {targetRow.label} ({maxAdditionalMillions.toLocaleString('vi-VN')} triệu)</span>
            </button>
          </div>
        </div>
      )}

      {/* Desktop / Tablet Row Breakdown Table */}
      <div className="hidden md:block overflow-x-auto rounded-xl border border-line">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-line bg-surface-subtle text-ink">
              <th className="px-4 py-3 font-semibold">Khoản nghĩa vụ</th>
              <th className="px-3 py-3 font-semibold text-right">Còn chưa nộp</th>
              <th className="px-3 py-3 font-semibold">Phạm vi / Hạn nộp</th>
              <th className="px-3 py-3 font-semibold text-right">Tính vào nợ</th>
              <th className="px-4 py-3 font-semibold">Lý do phân loại</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {adjustedRows.map((row) => {
              const rowEval = rowEvalMap.get(row.id);
              const eligible = Boolean(rowEval?.isEligible);
              return (
                <tr key={row.id} className="align-top">
                  <td className="px-4 py-3.5">
                    <div className="font-semibold text-ink">{row.label}</div>
                    <div className="text-xs text-muted">{KIND_LABELS[row.kind]}</div>
                  </td>
                  <td className="px-3 py-3.5 text-right tabular-nums">
                    <div className="font-semibold text-ink">
                      {formatVndMillions(rowEval?.balanceVnd ?? 0)}
                    </div>
                    {row.paidVnd > 0 && (
                      <div className="text-xs text-muted">
                        Gốc {formatVndMillions(row.amountVnd)} · Đã nộp {formatVndMillions(row.paidVnd)}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-3.5 text-xs text-ink/90 space-y-0.5">
                    <div>{row.inScope ? 'Thuộc CQ quản lý thuế' : 'Ngoài phạm vi CQ thuế'}</div>
                    <div className={row.overdue ? 'text-danger font-medium' : 'text-ok font-medium'}>
                      {row.overdue ? 'Đã hết hạn nộp' : 'Chưa hết hạn nộp'}
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-right tabular-nums font-bold">
                    <span className={eligible ? 'text-ok' : 'text-muted'}>
                      {formatVndMillions(rowEval?.eligibleDebtVnd ?? 0)}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-xs">
                    <div className="flex items-start gap-1.5">
                      {eligible ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-ok mt-0.5" aria-hidden="true" />
                      ) : (
                        <XCircle className="h-4 w-4 shrink-0 text-warn mt-0.5" aria-hidden="true" />
                      )}
                      <span className={eligible ? 'text-ok font-medium' : 'text-warn font-medium'}>
                        {exclusionReasonText(rowEval?.exclusionReason ?? null)}
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Row Cards (zero clipping, zero horizontal crowding) */}
      <div className="md:hidden space-y-3">
        {adjustedRows.map((row) => {
          const rowEval = rowEvalMap.get(row.id);
          const eligible = Boolean(rowEval?.isEligible);
          return (
            <div
              key={row.id}
              className="rounded-xl border border-line bg-surface-subtle p-4 space-y-2.5 text-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-ink">{row.label}</div>
                  <div className="text-xs text-muted">{KIND_LABELS[row.kind]}</div>
                </div>
                <div className="text-right tabular-nums">
                  <div className="text-xs text-muted">Còn chưa nộp</div>
                  <div className="font-bold text-ink">
                    {formatVndMillions(rowEval?.balanceVnd ?? 0)}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                <span>{row.inScope ? 'Thuộc CQ quản lý thuế' : 'Ngoài phạm vi CQ thuế'}</span>
                <span aria-hidden="true">·</span>
                <span>{row.overdue ? 'Đã hết hạn' : 'Chưa hết hạn'}</span>
                {row.paidVnd > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">Đã nộp {formatVndMillions(row.paidVnd)}</span>
                  </>
                )}
              </div>

              <div className="pt-2 border-t border-line flex items-start justify-between gap-2">
                <div className="flex items-start gap-1.5 text-xs">
                  {eligible ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-ok mt-0.5" aria-hidden="true" />
                  ) : (
                    <XCircle className="h-4 w-4 shrink-0 text-warn mt-0.5" aria-hidden="true" />
                  )}
                  <span className={eligible ? 'text-ok font-medium' : 'text-warn font-medium'}>
                    {exclusionReasonText(rowEval?.exclusionReason ?? null)}
                  </span>
                </div>
                <div className={`text-sm font-bold tabular-nums shrink-0 ${eligible ? 'text-ok' : 'text-muted'}`}>
                  {formatVndMillions(rowEval?.eligibleDebtVnd ?? 0)}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Inline Legal References */}
      {resolvedRefs.length > 0 && (
        <div className="pt-4 border-t border-line space-y-2">
          <div className="text-xs font-semibold text-muted">Căn cứ đối chiếu của ví dụ:</div>
          <div className="flex flex-wrap gap-2">
            {resolvedRefs.map((item) => (
              <button
                key={item.reference.id}
                type="button"
                onClick={() => onOpenReference(item.reference.id)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-surface-subtle px-3.5 py-2 text-left text-sm font-medium text-ink hover:border-brand/50 hover:bg-brand-soft/60 hover:text-brand transition-colors"
              >
                <FileText className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
                <span>{item.reference.locator}</span>
                <span className="text-xs text-muted font-normal">({item.kindLabel})</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

export const LessonExampleTab: React.FC<LessonExampleTabProps> = ({
  lesson,
  onOpenReference,
}) => {
  const workedExamples = React.useMemo(
    () => lesson.cases.filter((c) => c.mode === 'worked_example'),
    [lesson.cases]
  );

  if (workedExamples.length === 0) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-6">
        <h2 className="text-xl font-bold text-ink">Ví dụ minh họa</h2>
        <p className="mt-2 text-muted">Gói bài học này chưa có dữ liệu ví dụ minh họa.</p>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {workedExamples.map((exampleCase) => (
        <WorkedExampleCard
          key={exampleCase.id}
          lesson={lesson}
          exampleCase={exampleCase}
          onOpenReference={onOpenReference}
        />
      ))}
    </div>
  );
};
