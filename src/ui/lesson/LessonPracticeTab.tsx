import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  History,
  Info,
  LogOut,
  Play,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type { DebtRowKind, LessonCase, LessonPackage } from '../../content/types';
import { resolveLessonReferences } from '../../content/referenceResolver';
import { applyVariantToRows, evaluateCaseRows, formatVndMillions } from '../../domain/debt';
import {
  evaluatePracticeAttempt,
  parseMillionsInputToVnd,
  type CompletedPracticeAttempt,
  type PracticeDraft,
} from '../../domain/practice';
import { getTodayLocalDate } from '../../domain/review';
import type { ActiveDraftLock } from '../../domain/routeGuard';

interface LessonPracticeTabProps {
  lesson: LessonPackage;
  activeDraft: PracticeDraft | null;
  history: CompletedPracticeAttempt[];
  activeDraftLock: ActiveDraftLock | null;
  onSaveDraft: (draft: PracticeDraft | null) => void;
  onFinalizeAttempt: (attempt: CompletedPracticeAttempt) => void;
  onRequestExitWithHelp: () => void;
  onReturnToLockedDraft: () => void;
  onOpenReference: (refId: string) => void;
}

const KIND_LABELS: Record<DebtRowKind, string> = {
  tax: 'Thuế',
  other: 'Khoản thu khác',
  late: 'Tiền chậm nộp',
  fine: 'Tiền phạt',
};

function describeVariantPrompt(practiceCase: LessonCase): string {
  const row = practiceCase.rows.find((r) => r.id === practiceCase.variant.rowId);
  const rowName = row ? row.label : practiceCase.variant.rowId;
  if (practiceCase.variant.kind === 'valid_extension_not_due') {
    return `Biến thể: Khoản “${rowName}” được gia hạn hợp lệ và thời hạn mới chưa hết (giữ nguyên mọi dữ kiện khác, không tự tính phát sinh mới). Hãy tính lại tổng tiền thuế nợ và nêu rõ lý do.`;
  }
  return `Biến thể: Đã nộp thêm ${formatVndMillions(practiceCase.variant.valueVnd)} cho khoản “${rowName}” (giữ nguyên mọi dữ kiện khác). Hãy tính lại tổng tiền thuế nợ.`;
}

export const LessonPracticeTab: React.FC<LessonPracticeTabProps> = ({
  lesson,
  activeDraft,
  history,
  activeDraftLock,
  onSaveDraft,
  onFinalizeAttempt,
  onRequestExitWithHelp,
  onReturnToLockedDraft,
  onOpenReference,
}) => {
  const practiceCase = React.useMemo(
    () => lesson.cases.find((c) => c.mode === 'practice') ?? null,
    [lesson.cases]
  );

  const [validationError, setValidationError] = React.useState<string | null>(null);
  const [latestCompleted, setLatestCompleted] = React.useState<CompletedPracticeAttempt | null>(null);

  React.useEffect(() => {
    setValidationError(null);
    setLatestCompleted(null);
  }, [lesson.id]);

  if (!practiceCase) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-6">
        <h2 className="text-xl font-bold text-ink">Bài tập thực hành</h2>
        <p className="mt-2 text-muted">Gói bài học này chưa có tình huống thực hành.</p>
      </section>
    );
  }

  const blockedByOtherDraft =
    Boolean(activeDraftLock) &&
    (!activeDraft || activeDraft.attemptId !== activeDraftLock?.attemptId);

  const startNewPractice = () => {
    if (blockedByOtherDraft) return;
    const draft: PracticeDraft = {
      attemptId: `prac-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      caseId: practiceCase.id,
      startedAt: new Date().toISOString(),
      assisted: false,
      selectedRowIds: [],
      baseDebtMillionsInput: '',
      exclusionReasonText: '',
      threeGatesText: '',
      variantDebtMillionsInput: '',
      variantReasonText: '',
      submittedAt: null,
      rubricConfirmed: lesson.review.practiceRubric.map(() => false),
    };
    setLatestCompleted(null);
    setValidationError(null);
    onSaveDraft(draft);
  };

  const toggleRowSelection = (rowId: string) => {
    if (!activeDraft || activeDraft.submittedAt) return;
    const exists = activeDraft.selectedRowIds.includes(rowId);
    const nextIds = exists
      ? activeDraft.selectedRowIds.filter((id) => id !== rowId)
      : [...activeDraft.selectedRowIds, rowId];
    onSaveDraft({ ...activeDraft, selectedRowIds: nextIds });
    setValidationError(null);
  };

  const updateDraftField = (patch: Partial<PracticeDraft>) => {
    if (!activeDraft || activeDraft.submittedAt) return;
    onSaveDraft({ ...activeDraft, ...patch });
    setValidationError(null);
  };

  const handleSubmitPractice = () => {
    if (!activeDraft) return;
    if (activeDraft.selectedRowIds.length === 0) {
      setValidationError('Vui lòng chọn ít nhất một dòng được tính vào tiền thuế nợ.');
      return;
    }
    if (parseMillionsInputToVnd(activeDraft.baseDebtMillionsInput) === null) {
      setValidationError(
        'Vui lòng nhập tổng tiền thuế nợ gốc hợp lệ (số không âm, đơn vị triệu đồng).'
      );
      return;
    }
    if (activeDraft.exclusionReasonText.trim().length < 5) {
      setValidationError('Vui lòng giải thích ngắn lý do loại trừ các dòng không tính vào nợ.');
      return;
    }
    if (activeDraft.threeGatesText.trim().length < 5) {
      setValidationError('Vui lòng trình bày cách áp dụng bộ lọc 3 cửa theo khoản 4 Điều 4.');
      return;
    }
    if (parseMillionsInputToVnd(activeDraft.variantDebtMillionsInput) === null) {
      setValidationError(
        'Vui lòng nhập tổng tiền thuế nợ cho phần biến thể (số không âm, đơn vị triệu đồng).'
      );
      return;
    }
    if (activeDraft.variantReasonText.trim().length < 5) {
      setValidationError('Vui lòng nêu ngắn gọn lý do của kết quả biến thể.');
      return;
    }

    onSaveDraft({
      ...activeDraft,
      submittedAt: new Date().toISOString(),
    });
    setValidationError(null);
  };

  const toggleRubricItem = (index: number, checked: boolean) => {
    if (!activeDraft || !activeDraft.submittedAt) return;
    const next = [...activeDraft.rubricConfirmed];
    next[index] = checked;
    onSaveDraft({ ...activeDraft, rubricConfirmed: next });
  };

  const handleFinalizePractice = () => {
    if (!activeDraft || !activeDraft.submittedAt) return;
    // Prevent double finalize of the same attemptId
    if (history.some((a) => a.attemptId === activeDraft.attemptId)) return;

    const evalResult = evaluatePracticeAttempt(practiceCase, lesson.review, activeDraft);
    const now = new Date();

    const completed: CompletedPracticeAttempt = {
      attemptId: activeDraft.attemptId,
      caseId: practiceCase.id,
      startedAt: activeDraft.startedAt,
      submittedAt: activeDraft.submittedAt,
      finalizedAt: now.toISOString(),
      finalizedLocalDate: getTodayLocalDate(now),
      assisted: activeDraft.assisted,
      selectedRowIds: activeDraft.selectedRowIds,
      baseDebtVnd: evalResult.objective.parsedBaseDebtVnd,
      variantDebtVnd: evalResult.objective.parsedVariantDebtVnd,
      exclusionReasonText: activeDraft.exclusionReasonText,
      threeGatesText: activeDraft.threeGatesText,
      variantReasonText: activeDraft.variantReasonText,
      rubricConfirmed: activeDraft.rubricConfirmed,
      rubricScore: evalResult.rubricScore,
      rubricMax: evalResult.rubricMax,
      hasCriticalError: evalResult.hasCriticalError,
      passedIndependent: evalResult.passedIndependent,
    };

    onFinalizeAttempt(completed);
    setLatestCompleted(completed);
  };

  // STATE 1: Active Practice Attempt (Before Submit — ZERO expectedDebtVnd revealed)
  if (activeDraft && !activeDraft.submittedAt) {
    return (
      <div className="space-y-6">
        <section className="rounded-2xl border border-brand/30 bg-surface p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span className="text-brand">Phiên thực hành đang diễn ra</span>
                {activeDraft.assisted && (
                  <>
                    <span aria-hidden="true" className="text-muted">·</span>
                    <span className="text-warn">Có trợ giúp (Assisted)</span>
                  </>
                )}
              </div>
              <h2 className="text-xl font-bold text-ink">{practiceCase.title}</h2>
              <p className="text-sm text-muted">
                Dữ kiện tình huống được giữ độc lập với Ví dụ minh họa. Đáp án chỉ mở sau khi bạn nộp cả dữ kiện gốc và biến thể.
              </p>
            </div>

            <button
              type="button"
              onClick={onRequestExitWithHelp}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-warn-border bg-warn-soft px-3.5 text-sm font-semibold text-warn hover:bg-warn hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Thoát / Mở tài liệu</span>
            </button>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-line bg-surface-subtle px-4 py-3 text-sm text-muted">
            <Info className="h-4 w-4 shrink-0 mt-0.5 text-brand" aria-hidden="true" />
            <span>
              <strong className="font-semibold text-ink">Giả định:</strong> {practiceCase.assumptions}
            </span>
          </div>
        </section>

        {/* Step 1: Select eligible rows & enter base debt */}
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-5">
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-ink">
              Phần 1: Chọn các khoản tính vào tiền thuế nợ (dữ kiện gốc)
            </h3>
            <p className="text-sm text-muted">
              Đánh dấu vào các dòng đủ điều kiện cộng vào tiền thuế nợ theo khoản 4 Điều 4. Chú ý kiểm tra số đã nộp, phạm vi cơ quan quản lý thu và hạn nộp.
            </p>
          </div>

          <div className="space-y-2.5">
            {practiceCase.rows.map((row) => {
              const checked = activeDraft.selectedRowIds.includes(row.id);
              return (
                <label
                  key={row.id}
                  className={`flex min-h-[56px] cursor-pointer items-start gap-3.5 rounded-xl border p-4 transition-colors ${
                    checked
                      ? 'border-brand bg-brand-soft/50'
                      : 'border-line bg-surface-subtle hover:border-brand/40'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleRowSelection(row.id)}
                    className="mt-1 h-4 w-4 accent-brand shrink-0"
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-bold text-ink">{row.label}</span>
                      <span className="text-sm font-semibold text-ink tabular-nums">
                        Phải nộp: {formatVndMillions(row.amountVnd)}
                        {row.paidVnd > 0 && ` · Đã nộp: ${formatVndMillions(row.paidVnd)}`}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                      <span>Loại: {KIND_LABELS[row.kind]}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {row.inScope
                          ? 'Thuộc cơ quan quản lý thuế'
                          : 'Cơ quan khác quản lý thu (ngoài phạm vi)'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={row.overdue ? 'text-danger font-medium' : 'text-ok font-medium'}>
                        {row.overdue ? 'Đã hết hạn' : 'Chưa hết hạn'}
                      </span>
                    </div>
                  </div>
                </label>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="space-y-1.5">
              <label htmlFor="prac-base-debt" className="block text-sm font-semibold text-ink">
                Tổng tiền thuế nợ theo dữ kiện gốc (triệu đồng):
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="prac-base-debt"
                  type="text"
                  inputMode="decimal"
                  value={activeDraft.baseDebtMillionsInput}
                  onChange={(e) => updateDraftField({ baseDebtMillionsInput: e.target.value })}
                  placeholder="Ví dụ: 46"
                  className="w-full min-h-[46px] rounded-xl border border-line bg-surface-subtle px-3.5 text-base font-semibold text-ink tabular-nums focus:border-brand focus:bg-surface"
                />
                <span className="text-sm font-semibold text-muted whitespace-nowrap">triệu đồng</span>
              </div>
              {parseMillionsInputToVnd(activeDraft.baseDebtMillionsInput) !== null && (
                <div className="text-xs text-muted tabular-nums">
                  Tương đương:{' '}
                  {parseMillionsInputToVnd(activeDraft.baseDebtMillionsInput)!.toLocaleString('vi-VN')}{' '}
                  đồng
                </div>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prac-exclusion" className="block text-sm font-semibold text-ink">
              Nêu rõ các dòng bị loại và lý do loại trừ:
            </label>
            <textarea
              id="prac-exclusion"
              rows={2}
              value={activeDraft.exclusionReasonText}
              onChange={(e) => updateDraftField({ exclusionReasonText: e.target.value })}
              placeholder="Ghi tên khoản bị loại, số tiền và lý do cụ thể..."
              className="w-full rounded-xl border border-line bg-surface-subtle px-3.5 py-2.5 text-[15px] text-ink placeholder:text-muted focus:border-brand focus:bg-surface"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prac-gates" className="block text-sm font-semibold text-ink">
              Giải thích ngắn cách áp dụng bộ lọc 3 cửa &amp; căn cứ khoản 4:
            </label>
            <textarea
              id="prac-gates"
              rows={2}
              value={activeDraft.threeGatesText}
              onChange={(e) => updateDraftField({ threeGatesText: e.target.value })}
              placeholder="Nêu 3 điều kiện để một khoản được tính vào tiền thuế nợ..."
              className="w-full rounded-xl border border-line bg-surface-subtle px-3.5 py-2.5 text-[15px] text-ink placeholder:text-muted focus:border-brand focus:bg-surface"
            />
          </div>
        </section>

        {/* Step 2: Variant */}
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-4">
          <h3 className="text-lg font-bold text-ink">Phần 2: Biến thể tình huống</h3>
          <p className="text-[15px] text-ink/90 leading-relaxed rounded-xl border border-brand/20 bg-brand-soft/35 p-4">
            {describeVariantPrompt(practiceCase)}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="prac-variant-debt" className="block text-sm font-semibold text-ink">
                Tổng tiền thuế nợ sau biến thể (triệu đồng):
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="prac-variant-debt"
                  type="text"
                  inputMode="decimal"
                  value={activeDraft.variantDebtMillionsInput}
                  onChange={(e) => updateDraftField({ variantDebtMillionsInput: e.target.value })}
                  placeholder="Nhập số triệu đồng..."
                  className="w-full min-h-[46px] rounded-xl border border-line bg-surface-subtle px-3.5 text-base font-semibold text-ink tabular-nums focus:border-brand focus:bg-surface"
                />
                <span className="text-sm font-semibold text-muted whitespace-nowrap">triệu đồng</span>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prac-variant-reason" className="block text-sm font-semibold text-ink">
              Giải thích ngắn cho kết quả biến thể:
            </label>
            <textarea
              id="prac-variant-reason"
              rows={2}
              value={activeDraft.variantReasonText}
              onChange={(e) => updateDraftField({ variantReasonText: e.target.value })}
              placeholder="Giải thích vì sao tổng tiền thuế nợ thay đổi và có tính thêm phát sinh mới không..."
              className="w-full rounded-xl border border-line bg-surface-subtle px-3.5 py-2.5 text-[15px] text-ink placeholder:text-muted focus:border-brand focus:bg-surface"
            />
          </div>
        </section>

        {validationError && (
          <div
            role="alert"
            className="rounded-xl border border-danger/35 bg-danger-soft px-4 py-3 text-sm font-medium text-danger flex items-start gap-2"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{validationError}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <span className="text-sm text-muted">
            Phải hoàn thành cả dữ kiện gốc và biến thể trước khi nộp đối chiếu rubric.
          </span>
          <button
            type="button"
            onClick={handleSubmitPractice}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-brand px-5 text-sm sm:text-base font-semibold text-white hover:bg-brand-hover transition-colors whitespace-nowrap shrink-0"
          >
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            <span>Nộp bài thực hành để đối chiếu</span>
          </button>
        </div>
      </div>
    );
  }

  // STATE 2: Post-Submit Objective Check + Rubric Self-Verification
  if (activeDraft && activeDraft.submittedAt) {
    const evaluation = evaluatePracticeAttempt(practiceCase, lesson.review, activeDraft);
    const baseEval = evaluateCaseRows(practiceCase.rows);
    const variantEval = evaluateCaseRows(
      applyVariantToRows(practiceCase.rows, practiceCase.variant)
    );
    const resolvedRefs = resolveLessonReferences(lesson, practiceCase.refs);

    return (
      <div className="space-y-6">
        <section className="rounded-2xl border border-brand/30 bg-surface p-5 sm:p-6 space-y-4">
          <div className="text-xs font-semibold text-brand">
            Đối chiếu dữ liệu &amp; tự chấm rubric ({lesson.review.practiceRubric.length} tiêu chí)
          </div>
          <h2 className="text-xl font-bold text-ink">
            Kết quả đối chiếu tự động số liệu &amp; dòng nợ
          </h2>

          {evaluation.objective.rightTotalWrongRows && (
            <div
              role="alert"
              className="rounded-xl border border-danger/35 bg-danger-soft px-4 py-3 text-sm text-danger font-medium flex items-start gap-2"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Bạn nhập đúng tổng số nợ nhưng chọn sai các dòng cấu thành nợ. Theo nguyên tắc chấm thực hành, chọn sai dòng không được tính đạt tiêu chí tổng nợ.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
            <div
              className={`rounded-xl border p-4 space-y-1 ${
                evaluation.objective.selectedRowsExactMatch
                  ? 'border-ok/35 bg-ok-soft/50'
                  : 'border-danger/35 bg-danger-soft/50'
              }`}
            >
              <div className="text-xs font-semibold text-muted">Chọn các dòng nợ</div>
              <div
                className={`font-bold flex items-center gap-1.5 ${
                  evaluation.objective.selectedRowsExactMatch ? 'text-ok' : 'text-danger'
                }`}
              >
                {evaluation.objective.selectedRowsExactMatch ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {evaluation.objective.selectedRowsExactMatch ? 'Khớp chính xác tất cả dòng' : 'Chưa khớp tập dòng'}
                </span>
              </div>
            </div>

            <div
              className={`rounded-xl border p-4 space-y-1 ${
                evaluation.objective.baseDebtExactMatch
                  ? 'border-ok/35 bg-ok-soft/50'
                  : 'border-danger/35 bg-danger-soft/50'
              }`}
            >
              <div className="text-xs font-semibold text-muted">Tổng nợ gốc</div>
              <div className="font-bold text-ink tabular-nums">
                Bạn nhập:{' '}
                {evaluation.objective.parsedBaseDebtVnd !== null
                  ? formatVndMillions(evaluation.objective.parsedBaseDebtVnd)
                  : 'Không hợp lệ'}
              </div>
              <div className="text-xs font-semibold text-ok tabular-nums">
                Đáp án: {formatVndMillions(baseEval.totalDebtVnd)}
              </div>
            </div>

            <div
              className={`rounded-xl border p-4 space-y-1 ${
                evaluation.objective.variantDebtExactMatch
                  ? 'border-ok/35 bg-ok-soft/50'
                  : 'border-danger/35 bg-danger-soft/50'
              }`}
            >
              <div className="text-xs font-semibold text-muted">Tổng nợ biến thể</div>
              <div className="font-bold text-ink tabular-nums">
                Bạn nhập:{' '}
                {evaluation.objective.parsedVariantDebtVnd !== null
                  ? formatVndMillions(evaluation.objective.parsedVariantDebtVnd)
                  : 'Không hợp lệ'}
              </div>
              <div className="text-xs font-semibold text-ok tabular-nums">
                Đáp án: {formatVndMillions(variantEval.totalDebtVnd)}
              </div>
            </div>
          </div>

          {/* Row-by-row ground truth breakdown */}
          <div className="space-y-2 pt-2">
            <div className="text-xs font-semibold text-muted">Chi tiết từng dòng theo dữ kiện gốc:</div>
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface-subtle">
              {practiceCase.rows.map((row, idx) => {
                const rEval = baseEval.rows[idx];
                const userSelected = activeDraft.selectedRowIds.includes(row.id);
                return (
                  <li
                    key={row.id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                  >
                    <div>
                      <div className="font-semibold text-ink">{row.label}</div>
                      <div className="text-xs text-muted tabular-nums">
                        Còn chưa nộp: {formatVndMillions(rEval.balanceVnd)} ·{' '}
                        {rEval.isEligible
                          ? 'Đủ 3 cửa (tính vào nợ)'
                          : rEval.exclusionReason === 'not_overdue'
                          ? 'Loại: chưa hết hạn'
                          : 'Loại: ngoài phạm vi CQ quản lý thuế'}
                      </div>
                    </div>
                    <div className="text-xs font-semibold tabular-nums shrink-0">
                      <span className={userSelected === rEval.isEligible ? 'text-ok' : 'text-danger'}>
                        Bạn {userSelected ? 'chọn' : 'không chọn'} · Chuẩn:{' '}
                        {formatVndMillions(rEval.eligibleDebtVnd)}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* Learner written explanations + Rubric self-check */}
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-5">
          <div className="space-y-2 text-sm">
            <h3 className="text-lg font-bold text-ink">
              Tự đối chiếu phần diễn giải theo rubric ({lesson.review.practiceRubric.length} mục)
            </h3>
            <p className="text-muted">
              Đọc lại phần giải thích của bạn và tự tích các tiêu chí bạn đã đáp ứng đầy đủ (tự chấm phần diễn giải, không dùng AI).
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
            <div className="rounded-xl border border-line bg-surface-subtle p-3.5 space-y-1">
              <div className="text-xs font-semibold text-muted">Lý do loại trừ bạn viết:</div>
              <p className="text-ink whitespace-pre-wrap">{activeDraft.exclusionReasonText}</p>
            </div>
            <div className="rounded-xl border border-line bg-surface-subtle p-3.5 space-y-1">
              <div className="text-xs font-semibold text-muted">Giải thích 3 cửa bạn viết:</div>
              <p className="text-ink whitespace-pre-wrap">{activeDraft.threeGatesText}</p>
            </div>
            <div className="rounded-xl border border-line bg-surface-subtle p-3.5 space-y-1">
              <div className="text-xs font-semibold text-muted">Giải thích biến thể bạn viết:</div>
              <p className="text-ink whitespace-pre-wrap">{activeDraft.variantReasonText}</p>
            </div>
          </div>

          <div className="space-y-2.5">
            {lesson.review.practiceRubric.map((criterion, idx) => {
              const lockedByBaseMismatch =
                idx === 0 &&
                (!evaluation.objective.baseDebtExactMatch ||
                  !evaluation.objective.selectedRowsExactMatch);
              const lockedByVariantMismatch =
                idx === lesson.review.practiceRubric.length - 1 &&
                !evaluation.objective.variantDebtExactMatch;
              const disabled = lockedByBaseMismatch || lockedByVariantMismatch;

              return (
                <label
                  key={`prac-rubric-${idx}`}
                  className={`flex min-h-[48px] items-start gap-3 rounded-xl border px-4 py-3 text-sm ${
                    disabled
                      ? 'border-line bg-surface-subtle/60 text-muted cursor-not-allowed'
                      : 'border-line bg-surface cursor-pointer hover:border-brand/40'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={disabled}
                    checked={!disabled && Boolean(activeDraft.rubricConfirmed[idx])}
                    onChange={(e) => toggleRubricItem(idx, e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-brand shrink-0"
                  />
                  <div className="space-y-0.5">
                    <div className="font-medium text-ink">
                      Mục {idx + 1}: {criterion}
                    </div>
                    {disabled && (
                      <div className="text-xs text-danger">
                        Không thể xác nhận mục này vì số liệu hoặc tập dòng chọn chưa khớp đáp án.
                      </div>
                    )}
                    {!disabled && (idx === 1 || idx === 2) && !activeDraft.rubricConfirmed[idx] && (
                      <div className="text-xs text-warn">
                        Tiêu chí lập luận trọng yếu: nếu chưa xác nhận đạt lý do loại trừ / bộ lọc 3 cửa, bài thực hành chưa đạt ngưỡng độc lập.
                      </div>
                    )}
                  </div>
                </label>
              );
            })}
          </div>

          {/* Inline references */}
          <div className="flex flex-wrap gap-2 pt-2 border-t border-line">
            {resolvedRefs.map((item) => (
              <button
                key={item.reference.id}
                type="button"
                onClick={() => onOpenReference(item.reference.id)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line bg-surface-subtle px-3 py-1.5 text-xs font-medium text-ink hover:border-brand/50 hover:text-brand transition-colors"
              >
                <FileText className="h-3.5 w-3.5 shrink-0 text-brand" aria-hidden="true" />
                <span>{item.reference.locator}</span>
                <span className="text-muted font-normal">({item.kindLabel})</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line">
            <div className="text-sm text-muted tabular-nums">
              Điểm thực hành (tự đối chiếu):{' '}
              <strong className="text-ink font-bold">
                {evaluation.rubricScore}/{evaluation.rubricMax}
              </strong>
              {evaluation.hasCriticalError && (
                <span className="text-danger font-semibold"> · Có lỗi trọng yếu</span>
              )}
            </div>
            <button
              type="button"
              onClick={handleFinalizePractice}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-ok px-5 text-sm sm:text-base font-semibold text-white hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>Chốt kết quả thực hành</span>
            </button>
          </div>
        </section>
      </div>
    );
  }

  // STATE 3: Lobby + History (No expectedDebtVnd disclosed here!)
  return (
    <div className="space-y-6">
      {latestCompleted && (
        <section
          className={`rounded-2xl border p-5 sm:p-6 space-y-2 ${
            latestCompleted.passedIndependent
              ? 'border-ok/35 bg-ok-soft/55'
              : 'border-warn-border bg-warn-soft/65'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-bold text-ink">
              Kết quả thực hành vừa chốt (tự đối chiếu)
            </h3>
            <span className="text-xl font-bold tabular-nums text-ink">
              {latestCompleted.rubricScore}/{latestCompleted.rubricMax}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span
              className={
                latestCompleted.passedIndependent
                  ? 'font-semibold text-ok'
                  : 'font-semibold text-danger'
              }
            >
              {latestCompleted.passedIndependent
                ? 'Đạt ngưỡng thực hành độc lập'
                : 'Chưa đạt ngưỡng thực hành độc lập'}
            </span>
            {latestCompleted.hasCriticalError && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-danger">Có lỗi trọng yếu</span>
              </>
            )}
            {latestCompleted.assisted && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-warn">Có trợ giúp (assisted)</span>
              </>
            )}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-line bg-surface p-6 sm:p-7 space-y-5">
        <div className="space-y-2">
          <div className="text-xs font-semibold text-brand">
            Bài tập thực hành tình huống ({practiceCase.rows.length} dòng nghĩa vụ + 1 biến thể)
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-ink">{practiceCase.title}</h2>
          <p className="text-[15px] text-muted leading-relaxed">
            Bạn sẽ chọn đúng các dòng tính vào tiền thuế nợ, tự tính tổng số tiền nợ, giải thích lý do loại trừ, áp dụng bộ lọc 3 cửa và xử lý biến thể gia hạn. Ngưỡng đạt độc lập:{' '}
            <strong className="font-semibold text-ink tabular-nums">
              ≥ {lesson.review.practicePass}/{lesson.review.practiceMax} tiêu chí rubric
            </strong>
            , không lỗi trọng yếu.
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface-subtle p-4 text-xs text-muted space-y-1">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-ink">
            <ShieldAlert className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
            <span>Tách biệt với Ví dụ minh họa &amp; không lộ đáp án trước khi nộp</span>
          </div>
          <p className="leading-relaxed">
            Phiên thực hành có trạng thái độc lập, lưu bản nháp khi tải lại trang và chỉ đối chiếu rubric sau khi nộp. Việc ẩn đáp án trên giao diện nhằm hỗ trợ tự học nghiêm túc, không tuyên bố chống gian lận phía trình duyệt.
          </p>
        </div>

        {blockedByOtherDraft && activeDraftLock && (
          <div
            role="alert"
            className="rounded-xl border border-warn-border bg-warn-soft p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-warn"
          >
            <span>
              Đang có một lượt{' '}
              <strong>{activeDraftLock.kind === 'quiz' ? 'Trắc nghiệm' : 'Thực hành'}</strong> chưa
              nộp ({activeDraftLock.lessonId}). Hãy hoàn tất lượt đang làm trước khi mở bài thực hành mới.
            </span>
            <button
              type="button"
              onClick={onReturnToLockedDraft}
              className="inline-flex min-h-[40px] items-center rounded-xl bg-brand px-3.5 text-xs font-semibold text-white hover:bg-brand-hover transition-colors whitespace-nowrap shrink-0"
            >
              Quay lại lượt đang làm
            </button>
          </div>
        )}

        <button
          type="button"
          disabled={blockedByOtherDraft}
          onClick={startNewPractice}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-brand px-5 text-sm sm:text-base font-semibold text-white hover:bg-brand-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
        >
          {history.length > 0 ? (
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Play className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{history.length > 0 ? 'Làm lượt thực hành mới' : 'Bắt đầu bài tập thực hành'}</span>
        </button>
      </section>

      {history.length > 0 && (
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-brand" aria-hidden="true" />
            <h3 className="text-base font-bold text-ink">
              Lịch sử các lượt thực hành ({history.length} lượt)
            </h3>
          </div>
          <ul className="divide-y divide-line border-t border-line">
            {[...history].reverse().map((attempt, idx) => (
              <li
                key={attempt.attemptId}
                className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <div className="space-y-0.5">
                  <div className="font-semibold text-ink tabular-nums">
                    Lượt #{history.length - idx} · {attempt.rubricScore}/{attempt.rubricMax} mục rubric
                  </div>
                  <div className="text-xs text-muted">
                    {new Date(attempt.finalizedAt).toLocaleString('vi-VN')}
                    {attempt.assisted && ' · Có trợ giúp (assisted)'}
                    {attempt.hasCriticalError && ' · Có lỗi trọng yếu'}
                  </div>
                </div>
                <span
                  className={`text-xs font-semibold ${
                    attempt.passedIndependent ? 'text-ok' : 'text-warn'
                  }`}
                >
                  {attempt.passedIndependent ? 'Đạt độc lập' : 'Chưa đạt độc lập'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
