import React from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import type { LessonPackage, ReferenceKind } from '../../content/types';
import {
  isAnswerSourceId,
  REFERENCE_KIND_META,
  resolveLessonReferences,
} from '../../content/referenceResolver';
import { sha256Utf8Hex } from '../../domain/sha256';
import { isSafeHttpsUrl } from '../../domain/video';
import { formatIsoDateVi } from '../../domain/statusGuard';

interface LessonReferencesTabProps {
  lesson: LessonPackage;
  highlightedRefId: string | null;
}

const KIND_FILTERS: Array<{ value: 'all' | ReferenceKind; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'verbatim', label: 'Nguyên văn' },
  { value: 'paraphrase', label: 'Diễn giải' },
  { value: 'illustration', label: 'Minh họa' },
  { value: 'pedagogy', label: 'Sư phạm' },
];

export const LessonReferencesTab: React.FC<LessonReferencesTabProps> = ({
  lesson,
  highlightedRefId,
}) => {
  const [kindFilter, setKindFilter] = React.useState<'all' | ReferenceKind>('all');
  const [revealAnswersSource, setRevealAnswersSource] = React.useState(false);
  const [expandedSources, setExpandedSources] = React.useState<Record<string, boolean>>({
    legal: true,
  });

  // Always re-hide answer source when switching lessons
  React.useEffect(() => {
    setRevealAnswersSource(false);
  }, [lesson.id]);

  React.useEffect(() => {
    if (!highlightedRefId) return;
    const el = document.getElementById(`ref-${highlightedRefId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightedRefId]);

  const allResolved = React.useMemo(() => resolveLessonReferences(lesson), [lesson]);

  const filteredRefs = React.useMemo(() => {
    return allResolved.filter((item) => {
      if (kindFilter !== 'all' && item.reference.kind !== kindFilter) return false;
      return true;
    });
  }, [allResolved, kindFilter]);

  const sourceHashChecks = React.useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const src of lesson.sources) {
      map[src.id] = sha256Utf8Hex(src.text) === src.sha256;
    }
    return map;
  }, [lesson.sources]);

  const toggleSourceText = (sourceId: string) => {
    setExpandedSources((prev) => ({ ...prev, [sourceId]: !prev[sourceId] }));
  };

  return (
    <div className="space-y-6">
      {/* Legal As-Of header & Kind Legend */}
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-bold text-ink">Tra cứu căn cứ &amp; nguồn đối chiếu</h2>
          <p className="text-sm text-muted">
            Phạm vi: <strong className="font-semibold text-ink">{lesson.scope}</strong>
            <span aria-hidden="true"> · </span>
            Ngày đối chiếu pháp lý:{' '}
            <strong className="font-semibold text-ink">{formatIsoDateVi(lesson.legalAsOf)}</strong>
            <span aria-hidden="true"> · </span>
            <span className="tabular-nums">
              {lesson.sources.length} nguồn, {lesson.references.length} tham chiếu
            </span>
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs sm:text-sm">
          {(Object.keys(REFERENCE_KIND_META) as ReferenceKind[]).map((kind) => (
            <div
              key={kind}
              className="rounded-xl border border-line bg-surface-subtle px-3.5 py-2.5 space-y-0.5"
            >
              <div className="font-semibold text-ink">{REFERENCE_KIND_META[kind].label}</div>
              <div className="text-muted text-xs">{REFERENCE_KIND_META[kind].note}</div>
            </div>
          ))}
        </div>
      </section>

      {/* References List */}
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-ink">
            Danh mục tham chiếu ({filteredRefs.length}/{allResolved.length})
          </h3>

          <div
            role="group"
            aria-label="Lọc theo loại tham chiếu"
            className="flex flex-wrap gap-1.5"
          >
            {KIND_FILTERS.map((f) => {
              const active = kindFilter === f.value;
              return (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setKindFilter(f.value)}
                  aria-pressed={active}
                  className={`min-h-[40px] rounded-xl px-3 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-brand text-white'
                      : 'border border-line bg-surface-subtle text-ink hover:bg-brand-soft/60'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        <ul className="divide-y divide-line border-t border-line">
          {filteredRefs.map((item) => {
            const isHighlighted = highlightedRefId === item.reference.id;
            return (
              <li
                key={item.reference.id}
                id={`ref-${item.reference.id}`}
                className={`py-3.5 px-3 -mx-3 rounded-xl transition-colors ${
                  isHighlighted ? 'bg-brand-soft/65' : ''
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                      <span className="font-mono text-xs font-semibold text-brand">
                        {item.reference.id}
                      </span>
                      <span aria-hidden="true" className="text-muted">·</span>
                      <span className="font-semibold text-ink">{item.reference.locator}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                      <span
                        className={
                          item.reference.kind === 'verbatim'
                            ? 'font-semibold text-ok'
                            : item.reference.kind === 'paraphrase'
                            ? 'font-semibold text-warn'
                            : 'font-medium text-ink/80'
                        }
                      >
                        {item.kindLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Nguồn: {item.source ? item.source.title : item.reference.sourceId}
                      </span>
                      {item.isAnswerSource && !revealAnswersSource && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-medium text-warn">
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            Đang ẩn nội dung đáp án mặc định
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Source Snapshots */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h3 className="text-lg font-bold text-ink">
            Bản lưu nguồn đối chiếu (Snapshots — {lesson.sources.length} tệp)
          </h3>
          <p className="text-xs text-muted leading-relaxed">
            Kiểm tra mã băm SHA-256 (UTF-8) chỉ xác nhận tính toàn vẹn kỹ thuật của bản lưu so với gói gốc, <strong>không phải</strong> thẩm định hay phê duyệt pháp lý chuyên gia.
          </p>
        </div>

        {lesson.sources.map((src) => {
          const isAnswer = isAnswerSourceId(src.id);
          const hashValid = sourceHashChecks[src.id];
          const isExpanded = Boolean(expandedSources[src.id]);
          const urlSafe = isSafeHttpsUrl(src.url) ? src.url : null;

          // Answers source is hidden by default for self-study discipline (client-side only, not anti-cheat)
          if (isAnswer && !revealAnswersSource) {
            return (
              <div
                key={src.id}
                className="rounded-2xl border border-warn-border bg-warn-soft/70 p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <Lock className="h-5 w-5 shrink-0 mt-0.5 text-warn" aria-hidden="true" />
                    <div className="space-y-1">
                      <h4 className="text-base font-bold text-ink">
                        {src.title}{' '}
                        <span className="text-xs font-mono font-normal text-muted">({src.id})</span>
                      </h4>
                      <p className="text-sm text-warn leading-relaxed">
                        Nguồn đáp án tự luyện được ẩn mặc định trên giao diện để hỗ trợ tự học trước khi đối chiếu (dữ liệu nằm phía trình duyệt nên không tuyên bố bảo mật chống gian lận).
                      </p>
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                        <span className="inline-flex items-center gap-1 text-ok font-medium">
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          {hashValid ? 'SHA-256 khớp gói gốc (kiểm tra kỹ thuật)' : 'Lỗi SHA-256'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{src.sha256.slice(0, 16)}…</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setRevealAnswersSource(true);
                      setExpandedSources((prev) => ({ ...prev, [src.id]: true }));
                    }}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-warn-border bg-surface px-4 text-sm font-semibold text-warn hover:bg-warn hover:text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                    <span>Tôi đã tự thử — xem nguồn đáp án</span>
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div
              key={src.id}
              className="rounded-2xl border border-line bg-surface p-5 space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <FileText className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
                    <h4 className="text-base font-bold text-ink">{src.title}</h4>
                    <span className="text-xs font-mono text-muted">id: {src.id}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                    <span className="inline-flex items-center gap-1 font-medium text-ok">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {hashValid ? 'SHA-256 UTF-8 hợp lệ' : 'SHA-256 không khớp'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono break-all">sha256: {src.sha256.slice(0, 20)}…</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isAnswer && (
                    <button
                      type="button"
                      onClick={() => setRevealAnswersSource(false)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-warn-border bg-warn-soft px-3.5 text-sm font-medium text-warn hover:bg-warn hover:text-white transition-colors whitespace-nowrap shrink-0"
                    >
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                      <span>Ẩn lại đáp án</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleSourceText(src.id)}
                    aria-expanded={isExpanded}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-surface-subtle px-3.5 text-sm font-medium text-ink hover:bg-brand-soft/60 transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>{isExpanded ? 'Thu gọn nội dung' : 'Xem nội dung snapshot'}</span>
                  </button>

                  {urlSafe && (
                    <a
                      href={urlSafe}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-sm font-medium text-brand hover:bg-brand-soft/60 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Mở nguồn gốc</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>

              {isExpanded && (
                <pre className="whitespace-pre-wrap break-words rounded-xl border border-line bg-surface-subtle p-4 font-sans text-[15px] leading-relaxed text-ink/95 max-h-[520px] overflow-y-auto">
                  {src.text}
                </pre>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
};
