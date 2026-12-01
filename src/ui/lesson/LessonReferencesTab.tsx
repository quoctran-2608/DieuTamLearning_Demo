import React from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import type { LessonPackage, ReferenceKind } from '../../content/types';
import {
  isAnswerSourceId,
  resolveLessonReferences,
} from '../../content/referenceResolver';
import {
  getFriendlySourceCategory,
  getFriendlySourceTitle,
} from '../../domain/referenceDocument';
import { sha256Utf8Hex } from '../../domain/sha256';
import { isSafeHttpsUrl } from '../../domain/video';
import { formatIsoDateVi } from '../../domain/statusGuard';
import { SafeMarkdown } from '../SafeMarkdown';

interface LessonReferencesTabProps {
  lesson: LessonPackage;
  highlightedRefId: string | null;
}

const KIND_FILTERS: Array<{ value: 'all' | ReferenceKind; label: string }> = [
  { value: 'all', label: 'Tất cả' },
  { value: 'verbatim', label: 'Nguyên văn' },
  { value: 'paraphrase', label: 'Diễn giải' },
  { value: 'illustration', label: 'Minh họa' },
  { value: 'pedagogy', label: 'Tự luyện' },
];

function renderTypesetPlainDocument(text: string): React.ReactNode {
  const blocks = text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  return (
    <div className="space-y-4 text-[15px] leading-[1.8] text-ink/95">
      {blocks.map((block, bIdx) => {
        const lines = block
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);

        return (
          <div key={`blk-${bIdx}`} className="space-y-2.5">
            {lines.map((line, lIdx) => {
              if (/^Điều\s+\d+\./i.test(line) || /^Dẫn chiếu bổ trợ/i.test(line)) {
                return (
                  <h5
                    key={`ln-${bIdx}-${lIdx}`}
                    className="font-editorial text-base sm:text-lg font-bold text-ink pt-1"
                  >
                    {line}
                  </h5>
                );
              }
              if (/^\d+\.\s+/.test(line)) {
                return (
                  <p
                    key={`ln-${bIdx}-${lIdx}`}
                    className="rounded-xl border border-parchment-border/80 bg-parchment/70 px-4 py-3 text-[15px] leading-[1.8] text-ink"
                  >
                    {line}
                  </p>
                );
              }
              if (/^Nguồn chính:|^Đối chiếu bổ sung:/i.test(line)) {
                return (
                  <div
                    key={`ln-${bIdx}-${lIdx}`}
                    className="rounded-xl bg-surface-subtle px-4 py-2.5 text-xs sm:text-sm text-muted"
                  >
                    <SafeMarkdown content={line} className="!text-xs sm:!text-sm" />
                  </div>
                );
              }
              return (
                <p key={`ln-${bIdx}-${lIdx}`} className="text-ink/90">
                  {line}
                </p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

export const LessonReferencesTab: React.FC<LessonReferencesTabProps> = ({
  lesson,
  highlightedRefId,
}) => {
  const [kindFilter, setKindFilter] = React.useState<'all' | ReferenceKind>('all');
  const [revealAnswersSource, setRevealAnswersSource] = React.useState(false);
  const [expandedSources, setExpandedSources] = React.useState<Record<string, boolean>>({
    legal: true,
  });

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
      {/* Warm Scholarly Header */}
      <section className="rounded-3xl border border-parchment-border bg-parchment p-6 sm:p-7 space-y-3">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-parchment-ink">
          <Scale className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Thư viện căn cứ &amp; tài liệu tham khảo</span>
        </div>
        <h2 className="font-editorial text-xl sm:text-2xl font-bold text-ink">
          Tài liệu đối chiếu cho bài {lesson.id}
        </h2>
        <p className="text-sm sm:text-[15px] text-ink/85 leading-relaxed max-w-2xl">
          Phạm vi áp dụng: <strong className="font-semibold text-ink">{lesson.scope}</strong> ·
          Đối chiếu ngày <strong className="font-semibold text-ink">{formatIsoDateVi(lesson.legalAsOf)}</strong>.
          Mọi trích dẫn trong bài giảng đều dẫn về đúng văn bản nguồn lưu trữ bên dưới.
        </p>
      </section>

      {/* Clean Reference Index */}
      <section className="rounded-3xl border border-line bg-surface card-elevated p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-ink">
            Mục lục trích dẫn ({filteredRefs.length})
          </h3>

          <div
            role="group"
            aria-label="Lọc theo loại tài liệu tham khảo"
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
                  className={`min-h-[40px] rounded-xl px-3.5 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-parchment-ink text-white'
                      : 'border border-line bg-surface-subtle text-ink hover:border-parchment-border hover:bg-parchment'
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
            const friendlySource = item.source
              ? getFriendlySourceTitle(item.source, lesson)
              : item.reference.sourceId;
            return (
              <li
                key={item.reference.id}
                id={`ref-${item.reference.id}`}
                className={`py-3.5 px-3 -mx-3 rounded-xl transition-colors ${
                  isHighlighted ? 'bg-parchment' : ''
                }`}
              >
                <div className="space-y-1">
                  <div className="text-[15px] font-semibold text-ink">
                    {item.reference.locator}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                    <span
                      className={
                        item.reference.kind === 'verbatim'
                          ? 'font-semibold text-ok'
                          : item.reference.kind === 'paraphrase'
                          ? 'font-semibold text-warn'
                          : 'font-medium text-brand'
                      }
                    >
                      {item.kindLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{friendlySource}</span>
                    {item.isAnswerSource && !revealAnswersSource && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-medium text-warn">
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          Đang che đáp án mặc định
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Clean Typeset Source Documents */}
      <section className="space-y-4">
        <h3 className="text-lg font-bold text-ink">
          Văn bản &amp; tài liệu lưu trữ ({lesson.sources.length})
        </h3>

        {lesson.sources.map((src) => {
          const isAnswer = isAnswerSourceId(src.id);
          const hashValid = sourceHashChecks[src.id];
          const isExpanded = Boolean(expandedSources[src.id]);
          const urlSafe = isSafeHttpsUrl(src.url) ? src.url : null;
          const friendlyTitle = getFriendlySourceTitle(src, lesson);
          const friendlyCat = getFriendlySourceCategory(src.id);
          const isMarkdown = src.title.toLowerCase().endsWith('.md');

          if (isAnswer && !revealAnswersSource) {
            return (
              <article
                key={src.id}
                className="rounded-3xl border border-warn-border bg-warn-soft/65 p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <Lock className="h-5 w-5 shrink-0 mt-0.5 text-warn" aria-hidden="true" />
                    <div className="space-y-1">
                      <div className="text-xs font-semibold text-warn">{friendlyCat}</div>
                      <h4 className="font-editorial text-lg font-bold text-ink">
                        {friendlyTitle}
                      </h4>
                      <p className="text-sm text-warn/90 leading-relaxed max-w-xl">
                        Tài liệu đáp án tự luyện được che mặc định để bạn tự suy nghĩ và làm bài trước khi đối chiếu.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setRevealAnswersSource(true);
                      setExpandedSources((prev) => ({ ...prev, [src.id]: true }));
                    }}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-warn px-4 text-sm font-semibold text-white hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
                  >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                    <span>Tôi đã tự làm — mở xem đáp án</span>
                  </button>
                </div>
              </article>
            );
          }

          return (
            <article
              key={src.id}
              className="rounded-3xl border border-line bg-surface card-elevated overflow-hidden"
            >
              {/* Document Card Header */}
              <div className="px-5 py-4 sm:px-6 sm:py-5 bg-parchment/55 border-b border-line flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-parchment-ink">
                    {src.id === 'legal' ? (
                      <Scale className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{friendlyCat}</span>
                  </div>
                  <h4 className="font-editorial text-lg font-bold text-ink leading-snug">
                    {friendlyTitle}
                  </h4>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {isAnswer && (
                    <button
                      type="button"
                      onClick={() => setRevealAnswersSource(false)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-warn-border bg-warn-soft px-3.5 text-xs sm:text-sm font-semibold text-warn hover:bg-warn hover:text-white transition-colors whitespace-nowrap"
                    >
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                      <span>Che lại đáp án</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => toggleSourceText(src.id)}
                    aria-expanded={isExpanded}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs sm:text-sm font-semibold text-ink hover:border-brand/40 hover:text-brand transition-colors whitespace-nowrap"
                  >
                    <span>{isExpanded ? 'Thu gọn nội dung' : 'Đọc toàn văn'}</span>
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>

                  {urlSafe && (
                    <a
                      href={urlSafe}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs sm:text-sm font-semibold text-brand hover:border-brand/40 hover:bg-brand-soft/60 transition-colors whitespace-nowrap"
                    >
                      <span>Mở tài liệu gốc</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>

              {/* Typeset Readable Document Body */}
              {isExpanded && (
                <div className="px-5 py-5 sm:px-7 sm:py-6 max-h-[560px] overflow-y-auto">
                  {isMarkdown ? (
                    <SafeMarkdown content={src.text} />
                  ) : (
                    renderTypesetPlainDocument(src.text)
                  )}
                </div>
              )}

              {/* Quiet Collapsible Technical Integrity Check */}
              <div className="px-5 py-3 sm:px-6 border-t border-line/80 bg-canvas/50">
                <details className="group text-xs text-muted">
                  <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 font-medium text-muted hover:text-ink select-none">
                    <ShieldCheck className="h-3.5 w-3.5 text-ok shrink-0" aria-hidden="true" />
                    <span>Thông tin kiểm duyệt &amp; đối chiếu tệp gốc</span>
                    <ChevronDown
                      className="h-3.5 w-3.5 transition-transform group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <div className="mt-2 pt-2 border-t border-line space-y-1 leading-relaxed">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="inline-flex items-center gap-1">
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        Tệp lưu: {src.title}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-ok">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {hashValid ? 'Toàn vẹn SHA-256 hợp lệ' : 'Lỗi đối chiếu SHA-256'}
                      </span>
                      <span className="font-mono text-[11px]">({src.sha256.slice(0, 16)}…)</span>
                    </div>
                    <p>
                      Kiểm tra mã băm kỹ thuật chỉ xác nhận bản lưu khớp gói gốc, không thay thế bước phê duyệt pháp lý chuyên gia.
                    </p>
                  </div>
                </details>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
};
