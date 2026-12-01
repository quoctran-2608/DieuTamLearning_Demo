import React from 'react';
import {
  ArrowDown,
  CheckCircle2,
  FileText,
  Info,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type { LessonPackage } from '../../content/types';
import { resolveLessonReferences } from '../../content/referenceResolver';

interface LessonDiagramTabProps {
  lesson: LessonPackage;
  onOpenReference: (refId: string) => void;
}

export const LessonDiagramTab: React.FC<LessonDiagramTabProps> = ({
  lesson,
  onOpenReference,
}) => {
  const [answers, setAnswers] = React.useState<Record<string, 'yes' | 'no'>>({});

  React.useEffect(() => {
    setAnswers({});
  }, [lesson.id]);

  const diagram = lesson.diagram;

  if (!diagram) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-6">
        <h2 className="text-xl font-bold text-ink">Sơ đồ tư duy</h2>
        <p className="mt-2 text-muted">Gói bài học này chưa có dữ liệu sơ đồ.</p>
      </section>
    );
  }

  if (diagram.kind !== 'decision_sequence') {
    return (
      <section className="rounded-2xl border border-line bg-surface p-6">
        <h2 className="text-xl font-bold text-ink">{diagram.title}</h2>
        <p className="mt-2 text-danger font-medium">
          Loại sơ đồ “{String(diagram.kind)}” chưa được trình hiển thị hiện tại hỗ trợ.
        </p>
      </section>
    );
  }

  const resolvedRefs = resolveLessonReferences(lesson, diagram.refs);
  const hasAnySelection = Object.keys(answers).length > 0;

  // Determine how far through the decision sequence the learner has stepped
  let stoppedAtIndex: number | null = null;
  for (let i = 0; i < diagram.steps.length; i++) {
    const choice = answers[diagram.steps[i].id];
    if (choice === 'no') {
      stoppedAtIndex = i;
      break;
    }
    if (!choice) {
      break;
    }
  }

  const handleChoose = (stepIndex: number, stepId: string, value: 'yes' | 'no') => {
    setAnswers((prev) => {
      const next: Record<string, 'yes' | 'no'> = {};
      for (let i = 0; i < stepIndex; i++) {
        const prevId = diagram.steps[i].id;
        if (prev[prevId]) {
          next[prevId] = prev[prevId];
        }
      }
      next[stepId] = value;
      return next;
    });
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-brand">Ghi nhớ bằng sơ đồ quyết định</div>
            <h2 className="text-xl sm:text-2xl font-bold text-ink">{diagram.title}</h2>
            <p className="text-sm text-muted">
              Kiểm tra từng cửa theo thứ tự từ trên xuống dưới. Bạn có thể bấm Có / Không ở từng bước để xem kết quả rẽ nhánh.
            </p>
          </div>

          {hasAnySelection && (
            <button
              type="button"
              onClick={() => setAnswers({})}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-sm font-medium text-ink hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Thử lại từ cửa 01</span>
            </button>
          )}
        </div>

        {/* Decision sequence cards from diagram.steps */}
        <ol className="space-y-3">
          {diagram.steps.map((step, index) => {
            const stepNum = String(index + 1).padStart(2, '0');
            const choice = answers[step.id];
            const isBlockedByEarlierNo = stoppedAtIndex !== null && index > stoppedAtIndex;
            const prevStep = index > 0 ? diagram.steps[index - 1] : null;
            const prevAnsweredYes = !prevStep || answers[prevStep.id] === 'yes';

            return (
              <li key={step.id} className="space-y-3">
                <div
                  className={`rounded-2xl border p-4 sm:p-5 transition-colors ${
                    isBlockedByEarlierNo
                      ? 'border-line bg-surface-subtle/60 opacity-65'
                      : choice === 'yes'
                      ? 'border-ok/40 bg-ok-soft/45'
                      : choice === 'no'
                      ? 'border-danger/35 bg-danger-soft/45'
                      : 'border-line bg-surface-subtle'
                  }`}
                >
                  <div className="flex items-start gap-3.5 sm:gap-4">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold tabular-nums ${
                        choice === 'yes'
                          ? 'bg-ok text-white'
                          : choice === 'no'
                          ? 'bg-danger text-white'
                          : 'bg-brand text-white'
                      }`}
                    >
                      {stepNum}
                    </div>

                    <div className="flex-1 min-w-0 space-y-3">
                      <h3 className="text-base sm:text-lg font-bold leading-snug text-ink">
                        {step.question}
                      </h3>

                      {/* Exact Yes / No outcomes from data */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm">
                        <div className="flex items-start gap-2 rounded-xl border border-ok/25 bg-surface px-3.5 py-2.5">
                          <CheckCircle2
                            className="h-4 w-4 shrink-0 mt-0.5 text-ok"
                            aria-hidden="true"
                          />
                          <div>
                            <span className="font-semibold text-ok">Có: </span>
                            <span className="text-ink">{step.yes}</span>
                          </div>
                        </div>

                        <div className="flex items-start gap-2 rounded-xl border border-danger/25 bg-surface px-3.5 py-2.5">
                          <XCircle
                            className="h-4 w-4 shrink-0 mt-0.5 text-danger"
                            aria-hidden="true"
                          />
                          <div>
                            <span className="font-semibold text-danger">Không: </span>
                            <span className="text-ink">{step.no}</span>
                          </div>
                        </div>
                      </div>

                      {/* Guided interactive trace buttons */}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={isBlockedByEarlierNo || !prevAnsweredYes}
                          onClick={() => handleChoose(index, step.id, 'yes')}
                          aria-pressed={choice === 'yes'}
                          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-4 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed ${
                            choice === 'yes'
                              ? 'border-ok bg-ok text-white'
                              : 'border-line bg-surface text-ink hover:border-ok/50 hover:text-ok'
                          }`}
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>Chọn Có</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBlockedByEarlierNo || !prevAnsweredYes}
                          onClick={() => handleChoose(index, step.id, 'no')}
                          aria-pressed={choice === 'no'}
                          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-4 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed ${
                            choice === 'no'
                              ? 'border-danger bg-danger text-white'
                              : 'border-line bg-surface text-ink hover:border-danger/50 hover:text-danger'
                          }`}
                        >
                          <XCircle className="h-4 w-4" aria-hidden="true" />
                          <span>Chọn Không</span>
                        </button>

                        {choice && (
                          <span
                            className={`text-sm font-semibold ${
                              choice === 'yes' ? 'text-ok' : 'text-danger'
                            }`}
                          >
                            Kết quả: {choice === 'yes' ? step.yes : step.no}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {index < diagram.steps.length - 1 && (
                  <div className="flex justify-center" aria-hidden="true">
                    <ArrowDown className="h-4 w-4 text-muted" />
                  </div>
                )}
              </li>
            );
          })}
        </ol>

        {/* Exact pedagogical note from diagram.note */}
        <div className="flex items-start gap-2.5 rounded-xl border border-line bg-surface-subtle px-4 py-3 text-sm text-muted">
          <Info className="h-4 w-4 shrink-0 mt-0.5 text-brand" aria-hidden="true" />
          <span>{diagram.note}</span>
        </div>

        {/* Diagram source references */}
        {resolvedRefs.length > 0 && (
          <div className="pt-4 border-t border-line space-y-2">
            <div className="text-xs font-semibold text-muted">Căn cứ pháp lý của sơ đồ:</div>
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
    </div>
  );
};
