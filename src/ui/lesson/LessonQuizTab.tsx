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
  Shuffle,
  XCircle,
} from 'lucide-react';
import type { LessonPackage } from '../../content/types';
import { resolveLessonReferences } from '../../content/referenceResolver';
import {
  buildOptionOrderMap,
  evaluateQuizAttempt,
  type CompletedQuizAttempt,
  type QuizDraft,
} from '../../domain/quiz';
import {
  getTodayLocalDate,
  isPhaseEligibleForDate,
  type MilestoneRecord,
  type ReviewPhase,
} from '../../domain/review';
import type { ActiveDraftLock } from '../../domain/routeGuard';
import { formatIsoDateVi } from '../../domain/statusGuard';

interface LessonQuizTabProps {
  lesson: LessonPackage;
  activeDraft: QuizDraft | null;
  history: CompletedQuizAttempt[];
  firstStudyLocalDate: string | null;
  milestones?: MilestoneRecord[];
  todayLocalDate?: string;
  preferredPhase: ReviewPhase;
  activeDraftLock: ActiveDraftLock | null;
  lastFinalizeNotice?: string | null;
  onSaveDraft: (draft: QuizDraft | null) => void;
  onFinalizeAttempt: (attempt: CompletedQuizAttempt) => void;
  onRequestExitWithHelp: () => void;
  onReturnToLockedDraft: () => void;
  onOpenReference: (refId: string) => void;
}

const PHASE_OPTIONS: ReadonlyArray<{ value: ReviewPhase; label: string }> = [
  { value: 'T0', label: 'T0 · Đầu vào (baseline)' },
  { value: 'D0', label: 'D0 · Ngày bắt đầu' },
  { value: 'D1', label: 'D1 · Ôn +1 ngày' },
  { value: 'D7', label: 'D7 · Duy trì +7 ngày' },
  { value: 'D30', label: 'D30 · Duy trì +30 ngày' },
  { value: 'extra', label: 'Luyện thêm (extra — không tính mốc)' },
];

export const LessonQuizTab: React.FC<LessonQuizTabProps> = ({
  lesson,
  activeDraft,
  history,
  firstStudyLocalDate,
  milestones = [],
  todayLocalDate,
  preferredPhase,
  activeDraftLock,
  lastFinalizeNotice,
  onSaveDraft,
  onFinalizeAttempt,
  onRequestExitWithHelp,
  onReturnToLockedDraft,
  onOpenReference,
}) => {
  const effectiveToday = todayLocalDate ?? getTodayLocalDate();

  const eligibilityByPhase = React.useMemo(() => {
    const map = {} as Record<ReviewPhase, ReturnType<typeof isPhaseEligibleForDate>>;
    for (const opt of PHASE_OPTIONS) {
      map[opt.value] = isPhaseEligibleForDate(
        lesson,
        firstStudyLocalDate,
        milestones,
        opt.value,
        effectiveToday
      );
    }
    return map;
  }, [lesson, firstStudyLocalDate, milestones, effectiveToday]);

  const resolveEligiblePhase = React.useCallback(
    (candidate: ReviewPhase): ReviewPhase => {
      if (eligibilityByPhase[candidate]?.eligible) return candidate;
      if (eligibilityByPhase.D0?.eligible) return 'D0';
      if (eligibilityByPhase.T0?.eligible) return 'T0';
      return 'extra';
    },
    [eligibilityByPhase]
  );

  const [shuffleNext, setShuffleNext] = React.useState<boolean>(false);
  const [selectedPhase, setSelectedPhase] = React.useState<ReviewPhase>(() =>
    resolveEligiblePhase(preferredPhase)
  );
  const [validationMessage, setValidationMessage] = React.useState<string | null>(null);
  const [latestCompleted, setLatestCompleted] = React.useState<CompletedQuizAttempt | null>(null);

  React.useEffect(() => {
    setSelectedPhase(resolveEligiblePhase(preferredPhase));
  }, [preferredPhase, resolveEligiblePhase]);

  React.useEffect(() => {
    setValidationMessage(null);
    setLatestCompleted(null);
  }, [lesson.id]);

  const blockedByOtherDraft =
    Boolean(activeDraftLock) &&
    (!activeDraft || activeDraft.attemptId !== activeDraftLock?.attemptId);

  const selectedEligibility = eligibilityByPhase[selectedPhase];

  const startNewAttempt = () => {
    if (blockedByOtherDraft) return;
    const nowToday = todayLocalDate ?? getTodayLocalDate();
    const check = isPhaseEligibleForDate(
      lesson,
      firstStudyLocalDate,
      milestones,
      selectedPhase,
      nowToday
    );
    if (!check.eligible) {
      setValidationMessage(
        check.reason ??
          `Mốc ${selectedPhase} chưa đủ điều kiện mở hôm nay. Vui lòng chọn Luyện thêm (extra — không tính mốc).`
      );
      return;
    }

    const attemptId = `quiz-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const draft: QuizDraft = {
      attemptId,
      phase: selectedPhase,
      startedAt: new Date().toISOString(),
      assisted: false,
      shuffleOptions: shuffleNext,
      optionOrderByQuestion: buildOptionOrderMap(lesson.quiz, shuffleNext, attemptId),
      responses: {},
      submittedAt: null,
      selfChecks: {},
    };
    setLatestCompleted(null);
    setValidationMessage(null);
    onSaveDraft(draft);
  };

  const updateResponse = (
    questionId: string,
    patch: { selectedOptionId?: string; explanationText?: string }
  ) => {
    if (!activeDraft || activeDraft.submittedAt) return;
    const prev = activeDraft.responses[questionId] ?? { explanationText: '' };
    onSaveDraft({
      ...activeDraft,
      responses: {
        ...activeDraft.responses,
        [questionId]: {
          ...prev,
          ...patch,
        },
      },
    });
    setValidationMessage(null);
  };

  const handleSubmitForSelfCheck = () => {
    if (!activeDraft) return;
    for (let i = 0; i < lesson.quiz.length; i++) {
      const q = lesson.quiz[i];
      const resp = activeDraft.responses[q.id];
      if (q.type === 'single_choice' && !resp?.selectedOptionId) {
        setValidationMessage(`Vui lòng chọn một phương án cho câu ${i + 1} trước khi nộp.`);
        return;
      }
      if (lesson.review.requireExplanation && (!resp || resp.explanationText.trim().length < 3)) {
        setValidationMessage(
          `Vui lòng nhập giải thích ngắn cho câu ${i + 1} trước khi nộp để đối chiếu.`
        );
        return;
      }
    }

    onSaveDraft({
      ...activeDraft,
      submittedAt: new Date().toISOString(),
    });
    setValidationMessage(null);
  };

  const toggleSingleChoiceSelfCheck = (questionId: string, checked: boolean) => {
    if (!activeDraft || !activeDraft.submittedAt) return;
    onSaveDraft({
      ...activeDraft,
      selfChecks: {
        ...activeDraft.selfChecks,
        [questionId]: {
          ...(activeDraft.selfChecks[questionId] ?? {}),
          explanationConfirmed: checked,
        },
      },
    });
  };

  const toggleRubricSelfCheck = (questionId: string, rubricIndex: number, checked: boolean) => {
    if (!activeDraft || !activeDraft.submittedAt) return;
    const prev = activeDraft.selfChecks[questionId]?.rubricConfirmed ?? [];
    const next = [...prev];
    next[rubricIndex] = checked;
    onSaveDraft({
      ...activeDraft,
      selfChecks: {
        ...activeDraft.selfChecks,
        [questionId]: {
          ...(activeDraft.selfChecks[questionId] ?? {}),
          rubricConfirmed: next,
        },
      },
    });
  };

  const handleFinalizeScore = () => {
    if (!activeDraft || !activeDraft.submittedAt) return;
    // Prevent double finalize of the same attemptId
    if (history.some((a) => a.attemptId === activeDraft.attemptId)) return;

    const evaluation = evaluateQuizAttempt(
      lesson.quiz,
      lesson.review,
      activeDraft.responses,
      activeDraft.selfChecks,
      activeDraft.assisted
    );

    const now = new Date();
    const completed: CompletedQuizAttempt = {
      attemptId: activeDraft.attemptId,
      phase: activeDraft.phase,
      startedAt: activeDraft.startedAt,
      submittedAt: activeDraft.submittedAt,
      finalizedAt: now.toISOString(),
      finalizedLocalDate: todayLocalDate ?? getTodayLocalDate(now),
      assisted: activeDraft.assisted,
      score: evaluation.score,
      maxScore: evaluation.maxScore,
      hasCriticalError: evaluation.hasCriticalError,
      passedIndependent: evaluation.passedIndependent,
      responses: activeDraft.responses,
      selfChecks: activeDraft.selfChecks,
    };

    onFinalizeAttempt(completed);
    setLatestCompleted(completed);
  };

  // STATE 1: Active attempt in progress (before submit — ZERO answers/explanations/rubric shown)
  if (activeDraft && !activeDraft.submittedAt) {
    const answeredCount = lesson.quiz.filter((q) => {
      const r = activeDraft.responses[q.id];
      if (!r) return false;
      const hasExp = !lesson.review.requireExplanation || r.explanationText.trim().length >= 3;
      return q.type === 'single_choice' ? Boolean(r.selectedOptionId) && hasExp : hasExp;
    }).length;

    return (
      <div className="space-y-6">
        <section className="rounded-2xl border border-brand/30 bg-surface p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span className="text-brand">Phiên tự kiểm tra · Mốc {activeDraft.phase}</span>
                <span aria-hidden="true" className="text-muted">·</span>
                <span className="tabular-nums text-ink">
                  Hoàn thành {answeredCount}/{lesson.quiz.length} câu
                </span>
                {activeDraft.assisted && (
                  <>
                    <span aria-hidden="true" className="text-muted">·</span>
                    <span className="text-warn">Có trợ giúp (Assisted — không đổi lại độc lập)</span>
                  </>
                )}
              </div>
              <h2 className="text-xl font-bold text-ink">
                Tự trả lời và ghi ngắn lý do trước khi nộp
              </h2>
              <p className="text-sm text-muted">
                Đáp án và giải thích từ nguồn được ẩn trên giao diện trong khi làm để hỗ trợ tự học nghiêm túc. Bản nháp tự lưu khi tải lại trang.
                {activeDraft.assisted &&
                  ' Lượt này đã ghi nhận Có trợ giúp nên bạn có thể mở lại tài liệu rồi quay lại hoàn tất bất cứ lúc nào.'}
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
        </section>

        {/* Questions list */}
        <div className="space-y-5">
          {lesson.quiz.map((q, idx) => {
            const resp = activeDraft.responses[q.id] ?? { explanationText: '' };
            const optionIds =
              q.type === 'single_choice'
                ? activeDraft.optionOrderByQuestion[q.id] ?? q.options.map((o) => o.id)
                : [];
            const orderedOptions =
              q.type === 'single_choice'
                ? optionIds
                    .map((id) => q.options.find((o) => o.id === id))
                    .filter((o): o is NonNullable<typeof o> => Boolean(o))
                : [];

            return (
              <article
                key={q.id}
                className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <span className="font-bold text-brand tabular-nums">
                      Câu {idx + 1}/{lesson.quiz.length}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {q.type === 'single_choice' ? 'Chọn một đáp án + giải thích' : 'Câu mở tự đối chiếu'}
                    </span>
                    {q.critical && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-danger">Câu trọng yếu</span>
                      </>
                    )}
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-ink leading-snug">
                    {q.prompt}
                  </h3>
                </div>

                {q.type === 'single_choice' && (
                  <div role="radiogroup" aria-label={`Lựa chọn câu ${idx + 1}`} className="space-y-2.5">
                    {orderedOptions.map((opt, optIdx) => {
                      const selected = resp.selectedOptionId === opt.id;
                      const letter = String.fromCharCode(65 + optIdx);
                      return (
                        <label
                          key={opt.id}
                          className={`flex min-h-[48px] cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-[15px] transition-colors ${
                            selected
                              ? 'border-brand bg-brand-soft/60 text-ink font-medium'
                              : 'border-line bg-surface-subtle text-ink hover:border-brand/40'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`quiz-${q.id}`}
                            value={opt.id}
                            checked={selected}
                            onChange={() => updateResponse(q.id, { selectedOptionId: opt.id })}
                            className="mt-1 h-4 w-4 accent-brand shrink-0"
                          />
                          <span className="leading-snug">
                            <strong className="font-semibold text-brand mr-1.5">{letter}.</strong>
                            {opt.text}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor={`exp-${q.id}`}
                    className="block text-xs font-semibold text-ink"
                  >
                    {q.type === 'single_choice'
                      ? 'Giải thích ngắn của bạn (bắt buộc trước khi nộp):'
                      : 'Câu trả lời của bạn (không nhìn tài liệu):'}
                  </label>
                  <textarea
                    id={`exp-${q.id}`}
                    rows={q.type === 'self_check' ? 4 : 2}
                    value={resp.explanationText}
                    onChange={(e) => updateResponse(q.id, { explanationText: e.target.value })}
                    placeholder={
                      q.type === 'single_choice'
                        ? 'Ghi ngắn căn cứ hoặc lý do bạn chọn phương án trên...'
                        : 'Tự liệt kê đầy đủ ý trả lời của bạn...'
                    }
                    className="w-full rounded-xl border border-line bg-surface-subtle px-3.5 py-2.5 text-[15px] text-ink placeholder:text-muted focus:border-brand focus:bg-surface"
                  />
                </div>
              </article>
            );
          })}
        </div>

        {validationMessage && (
          <div
            role="alert"
            className="rounded-xl border border-danger/35 bg-danger-soft px-4 py-3 text-sm font-medium text-danger flex items-start gap-2"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{validationMessage}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <span className="text-sm text-muted">
            Sau khi nộp, đáp án, giải thích và rubric nguồn sẽ mở để bạn tự đối chiếu trước khi chốt điểm.
          </span>
          <button
            type="button"
            onClick={handleSubmitForSelfCheck}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-brand px-5 text-sm sm:text-base font-semibold text-white hover:bg-brand-hover transition-colors whitespace-nowrap shrink-0"
          >
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            <span>Nộp bài để tự đối chiếu</span>
          </button>
        </div>
      </div>
    );
  }

  // STATE 2: Submitted, awaiting learner rubric self-verification before finalizing score
  if (activeDraft && activeDraft.submittedAt) {
    const previewEval = evaluateQuizAttempt(
      lesson.quiz,
      lesson.review,
      activeDraft.responses,
      activeDraft.selfChecks,
      activeDraft.assisted
    );

    return (
      <div className="space-y-6">
        <section className="rounded-2xl border border-brand/30 bg-surface p-5 sm:p-6 space-y-3">
          <div className="text-xs font-semibold text-brand">
            Bước 2/2: Tự đối chiếu đáp án &amp; giải thích từ dữ liệu nguồn
          </div>
          <h2 className="text-xl font-bold text-ink">
            Đối chiếu từng câu và xác nhận phần giải thích trước khi chốt điểm
          </h2>
          <p className="text-sm text-muted leading-relaxed">
            Hệ thống chấm lựa chọn theo mã đáp án gốc; phần giải thích và câu mở sử dụng cơ chế{' '}
            <strong className="font-semibold text-ink">tự đối chiếu (không dùng AI/từ khóa)</strong>. Một câu chỉ được 1 điểm khi chọn đúng và giải thích đạt.
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm tabular-nums pt-1">
            <span className="font-bold text-ink">
              Điểm tạm tính (tự đối chiếu): {previewEval.score}/{previewEval.maxScore}
            </span>
            <span aria-hidden="true" className="text-muted">·</span>
            <span className={previewEval.hasCriticalError ? 'font-semibold text-danger' : 'font-semibold text-ok'}>
              {previewEval.hasCriticalError ? 'Có lỗi trọng yếu' : 'Không lỗi trọng yếu'}
            </span>
            {activeDraft.assisted && (
              <>
                <span aria-hidden="true" className="text-muted">·</span>
                <span className="font-semibold text-warn">Lượt có trợ giúp (không tính đạt độc lập)</span>
              </>
            )}
          </div>
        </section>

        <div className="space-y-5">
          {lesson.quiz.map((q, idx) => {
            const resp = activeDraft.responses[q.id] ?? { explanationText: '' };
            const grade = previewEval.items[idx];
            const resolvedRefs = resolveLessonReferences(lesson, q.refs);
            const check = activeDraft.selfChecks[q.id] ?? {};

            return (
              <article
                key={q.id}
                className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span className="font-bold text-brand tabular-nums">Câu {idx + 1}</span>
                      {q.critical && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-danger">Trọng yếu</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-base sm:text-lg font-bold text-ink">{q.prompt}</h3>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 text-sm font-bold tabular-nums ${
                      grade.earnedPoint === 1 ? 'text-ok' : 'text-danger'
                    }`}
                  >
                    {grade.earnedPoint === 1 ? (
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>{grade.earnedPoint}/1 điểm</span>
                  </span>
                </div>

                {q.type === 'single_choice' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    <div
                      className={`rounded-xl border p-3.5 ${
                        grade.choiceCorrect
                          ? 'border-ok/35 bg-ok-soft/50'
                          : 'border-danger/35 bg-danger-soft/50'
                      }`}
                    >
                      <div className="text-xs font-semibold text-muted">Bạn đã chọn</div>
                      <div className="mt-0.5 font-semibold text-ink">
                        {q.options.find((o) => o.id === resp.selectedOptionId)?.text ?? '(Chưa chọn)'}
                      </div>
                      <div
                        className={`mt-1 text-xs font-semibold ${
                          grade.choiceCorrect ? 'text-ok' : 'text-danger'
                        }`}
                      >
                        {grade.choiceCorrect ? 'Lựa chọn đúng' : 'Lựa chọn chưa đúng'}
                      </div>
                    </div>

                    <div className="rounded-xl border border-ok/30 bg-surface-subtle p-3.5">
                      <div className="text-xs font-semibold text-ok">Đáp án chuẩn (từ dữ liệu nguồn)</div>
                      <div className="mt-0.5 font-semibold text-ink">
                        {q.options.find((o) => o.id === q.correctOptionId)?.text}
                      </div>
                    </div>
                  </div>
                )}

                <div className="rounded-xl border border-line bg-surface-subtle p-3.5 text-sm space-y-1">
                  <div className="text-xs font-semibold text-muted">Phần giải thích bạn đã viết:</div>
                  <p className="text-ink whitespace-pre-wrap">{resp.explanationText}</p>
                </div>

                <div className="rounded-xl border border-brand/25 bg-brand-soft/35 p-4 text-sm space-y-2">
                  <div className="text-xs font-semibold text-brand">Giải thích chuẩn từ dữ liệu nguồn:</div>
                  <p className="text-ink leading-relaxed">{q.explanation}</p>
                </div>

                {/* Self-check controls */}
                {q.type === 'single_choice' ? (
                  <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm">
                    <input
                      type="checkbox"
                      checked={Boolean(check.explanationConfirmed)}
                      disabled={!grade.choiceCorrect}
                      onChange={(e) => toggleSingleChoiceSelfCheck(q.id, e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-brand shrink-0"
                    />
                    <span className={grade.choiceCorrect ? 'text-ink font-medium' : 'text-muted'}>
                      {grade.choiceCorrect
                        ? 'Tôi tự đối chiếu: giải thích của tôi nêu đúng lý do cốt lõi như giải thích chuẩn.'
                        : 'Không cộng điểm vì phương án chọn chưa đúng.'}
                    </span>
                  </label>
                ) : (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-ink">
                      Tự đối chiếu rubric câu mở (phải đạt đủ tất cả nhóm ý):
                    </div>
                    {q.rubric.map((criterion, rIdx) => (
                      <label
                        key={`${q.id}-rub-${rIdx}`}
                        className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(check.rubricConfirmed?.[rIdx])}
                          onChange={(e) => toggleRubricSelfCheck(q.id, rIdx, e.target.checked)}
                          className="mt-0.5 h-4 w-4 accent-brand shrink-0"
                        />
                        <span className="text-ink">{criterion}</span>
                      </label>
                    ))}
                  </div>
                )}

                {/* Legal references */}
                <div className="flex flex-wrap gap-2 pt-1">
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
              </article>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-5">
          <div className="text-sm text-muted tabular-nums">
            Điểm sẽ ghi nhận (tự đối chiếu):{' '}
            <strong className="text-ink font-bold">
              {previewEval.score}/{previewEval.maxScore}
            </strong>
          </div>
          <button
            type="button"
            onClick={handleFinalizeScore}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-ok px-5 text-sm sm:text-base font-semibold text-white hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>Chốt kết quả lượt tự kiểm</span>
          </button>
        </div>
      </div>
    );
  }

  // STATE 3: Lobby + Latest Finalized Summary + Attempt History
  return (
    <div className="space-y-6">
      {lastFinalizeNotice && (
        <div
          role="status"
          className="rounded-xl border border-warn-border bg-warn-soft px-4 py-3 text-sm text-warn flex items-start gap-2"
        >
          <Info className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{lastFinalizeNotice}</span>
        </div>
      )}

      {latestCompleted && (
        <section
          className={`rounded-2xl border p-5 sm:p-6 space-y-3 ${
            latestCompleted.passedIndependent
              ? 'border-ok/35 bg-ok-soft/55'
              : 'border-warn-border bg-warn-soft/65'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-bold text-ink">
              Kết quả lượt vừa chốt (tự chấm phần giải thích)
            </h3>
            <span className="text-xl font-bold tabular-nums text-ink">
              {latestCompleted.score}/{latestCompleted.maxScore}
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
                ? 'Đạt ngưỡng lượt tự kiểm độc lập'
                : 'Chưa đạt ngưỡng lượt độc lập'}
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
                <span className="font-semibold text-warn">
                  Lượt có trợ giúp (assisted — không tính đạt độc lập)
                </span>
              </>
            )}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-line bg-surface p-6 sm:p-7 space-y-5">
        <div className="space-y-2">
          <div className="text-xs font-semibold text-brand">
            Tự kiểm tra ({lesson.quiz.length} câu hỏi từ gói dữ liệu)
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-ink">
            Bắt đầu phiên tự kiểm tra không trợ giúp
          </h2>
          <p className="text-[15px] text-muted leading-relaxed">
            Gồm {lesson.quiz.filter((q) => q.type === 'single_choice').length} câu chọn một phương án (kèm giải thích) và{' '}
            {lesson.quiz.filter((q) => q.type === 'self_check').length} câu mở tự đối chiếu rubric. Ngưỡng đạt lượt độc lập:{' '}
            <strong className="font-semibold text-ink tabular-nums">
              ≥ {lesson.review.passScore}/{lesson.review.maxScore} điểm
            </strong>
            {lesson.review.blockOnCriticalError && ', không mắc lỗi trọng yếu'}.
          </p>
        </div>

        <div className="rounded-xl border border-line bg-surface-subtle p-4 text-sm text-muted space-y-1.5">
          <div className="flex items-start gap-2 text-ink font-medium">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-brand" aria-hidden="true" />
            <span>Nguyên tắc tự học trung thực (không dùng AI chấm điểm)</span>
          </div>
          <p className="text-xs leading-relaxed">
            Trong lúc làm bài, hệ thống ẩn bài giảng và đáp án trên giao diện để hỗ trợ tự kiểm tra nghiêm túc. Nếu bạn thoát hoặc mở tài liệu trợ giúp, lượt đó sẽ được ghi nhận là <strong>Có trợ giúp (assisted)</strong>. Vì dữ liệu chạy phía trình duyệt, cơ chế này nhằm phục vụ tự học chứ không tuyên bố bảo mật chống gian lận.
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
              nộp ({activeDraftLock.lessonId}). Mỗi hồ sơ chỉ giữ một lượt nháp chưa nộp tại một thời điểm.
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

        {validationMessage && (
          <div
            role="alert"
            className="rounded-xl border border-danger/35 bg-danger-soft px-4 py-3 text-sm font-medium text-danger flex items-start gap-2"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{validationMessage}</span>
          </div>
        )}

        <div className="space-y-2">
          <label htmlFor="quiz-phase-select" className="block text-xs font-semibold text-ink">
            Chọn mốc ghi nhận cho lượt tự kiểm này:
          </label>
          <select
            id="quiz-phase-select"
            value={selectedPhase}
            onChange={(e) => {
              setSelectedPhase(e.target.value as ReviewPhase);
              setValidationMessage(null);
            }}
            className="w-full sm:w-auto min-h-[44px] rounded-xl border border-line bg-surface-subtle px-3.5 text-sm font-medium text-ink focus:border-brand focus:bg-surface"
          >
            {PHASE_OPTIONS.map((opt) => {
              const info = eligibilityByPhase[opt.value];
              const suffix =
                !info.eligible && info.opensOnDate
                  ? ` — Mở từ ${formatIsoDateVi(info.opensOnDate)}`
                  : !info.eligible && opt.value === 'T0'
                  ? ' — Đã chốt ngày bắt đầu'
                  : !info.eligible
                  ? ' — Chưa chốt ngày bắt đầu'
                  : '';
              return (
                <option key={opt.value} value={opt.value} disabled={!info.eligible}>
                  {opt.label}
                  {suffix}
                </option>
              );
            })}
          </select>
          <p className="text-xs text-muted leading-relaxed">
            {selectedPhase === 'T0'
              ? 'Mốc T0 chỉ ghi nhận mức đầu vào (baseline) trước khi học và chốt ngày bắt đầu học; không tính đạt bài.'
              : selectedPhase === 'extra'
              ? 'Chế độ Luyện thêm (extra) cho phép ôn tập bất cứ lúc nào (kể cả ôn sớm trước hạn mốc) và không tính hoàn thành mốc D0/D1/D7/D30.'
              : !firstStudyLocalDate && selectedPhase === 'D0'
              ? 'Chốt lượt D0 đầu tiên sẽ bỏ qua T0 và chốt ngày bắt đầu học là ngày hoàn tất thực tế.'
              : 'Mỗi mốc D1/D7/D30 chỉ mở từ đúng ngày lịch dự kiến trở đi (không hoàn thành trước hạn). Muốn ôn sớm hãy chọn Luyện thêm (extra).'}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium text-ink">
            <input
              type="checkbox"
              checked={shuffleNext}
              onChange={(e) => setShuffleNext(e.target.checked)}
              className="h-4 w-4 accent-brand"
            />
            <Shuffle className="h-4 w-4 text-muted" aria-hidden="true" />
            <span>Xáo trộn thứ tự phương án chọn</span>
          </label>

          <button
            type="button"
            disabled={blockedByOtherDraft || !selectedEligibility.eligible}
            onClick={startNewAttempt}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-brand px-5 text-sm sm:text-base font-semibold text-white hover:bg-brand-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
          >
            {history.length > 0 ? (
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {history.length > 0
                ? `Làm lượt mới (${selectedPhase})`
                : `Bắt đầu tự kiểm (${selectedPhase})`}
            </span>
          </button>
        </div>
      </section>

      {/* Append-only attempt history */}
      {history.length > 0 && (
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-brand" aria-hidden="true" />
            <h3 className="text-base font-bold text-ink">
              Lịch sử các lượt tự kiểm ({history.length} lượt — lưu nối tiếp, không ghi đè)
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
                    Lượt #{history.length - idx} · Mốc {attempt.phase} · {attempt.score}/
                    {attempt.maxScore} điểm (tự đối chiếu)
                  </div>
                  <div className="text-xs text-muted">
                    {formatIsoDateVi(attempt.finalizedLocalDate)} ·{' '}
                    {new Date(attempt.finalizedAt).toLocaleTimeString('vi-VN')}
                    {attempt.assisted && ' · Có trợ giúp (assisted)'}
                    {attempt.hasCriticalError && ' · Có lỗi trọng yếu'}
                  </div>
                </div>
                <span
                  className={`text-xs font-semibold ${
                    attempt.phase === 'T0' || attempt.phase === 'extra'
                      ? 'text-muted'
                      : attempt.passedIndependent
                      ? 'text-ok'
                      : 'text-warn'
                  }`}
                >
                  {attempt.phase === 'T0'
                    ? 'Đầu vào (không tính đạt)'
                    : attempt.phase === 'extra'
                    ? 'Luyện thêm (không tính mốc)'
                    : attempt.passedIndependent
                    ? 'Đạt độc lập'
                    : 'Chưa đạt độc lập'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
