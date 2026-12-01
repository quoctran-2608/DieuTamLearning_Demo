import React from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Eye,
  FileText,
  Lock,
  Quote,
  Scale,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { LessonPackage } from '../../content/types';
import { resolveLessonReferences } from '../../content/referenceResolver';
import { buildStructuredReferenceDocument } from '../../domain/referenceDocument';
import { sha256Utf8Hex } from '../../domain/sha256';
import { isSafeHttpsUrl } from '../../domain/video';
import { formatIsoDateVi } from '../../domain/statusGuard';
import { SafeMarkdown } from '../SafeMarkdown';

interface ReferenceDrawerProps {
  lesson: LessonPackage;
  refId: string | null;
  onClose: () => void;
  onOpenFullReferencesTab: (refId: string) => void;
}

export const ReferenceDrawer: React.FC<ReferenceDrawerProps> = ({
  lesson,
  refId,
  onClose,
  onOpenFullReferencesTab,
}) => {
  const [revealAnswerText, setRevealAnswerText] = React.useState(false);

  React.useEffect(() => {
    setRevealAnswerText(false);
  }, [refId, lesson.id]);

  React.useEffect(() => {
    if (!refId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [refId, onClose]);

  if (!refId) return null;

  const resolved = resolveLessonReferences(lesson, [refId])[0];
  if (!resolved) return null;

  const { reference, source, kindLabel, isAnswerSource } = resolved;
  const doc = buildStructuredReferenceDocument(lesson, resolved);
  const hashValid = source ? sha256Utf8Hex(source.text) === source.sha256 : false;
  const safeUrl = source && isSafeHttpsUrl(source.url) ? source.url : null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Tài liệu tham khảo: ${reference.locator}`}
    >
      <div
        className="fixed inset-0 bg-ink/40 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-parchment-border bg-surface shadow-2xl">
        {/* Scholarly Document Header */}
        <div className="bg-parchment border-b border-parchment-border px-6 py-5 flex items-start justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-parchment-ink">
              <span className="inline-flex items-center gap-1.5">
                <Scale className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{doc.documentCategory}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  reference.kind === 'verbatim'
                    ? 'text-ok'
                    : reference.kind === 'paraphrase'
                    ? 'text-warn'
                    : 'text-brand'
                }
              >
                {kindLabel}
              </span>
            </div>

            <h2 className="font-editorial text-xl sm:text-2xl font-bold text-ink leading-snug">
              {reference.locator}
            </h2>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-muted">
              <span className="font-medium text-ink/85">{doc.documentTitle}</span>
              <span aria-hidden="true">·</span>
              <span>{doc.relevanceLabel}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng tài liệu tham khảo"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-surface hover:text-ink transition-colors"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Typeset Document Reading Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
          {/* 1. Tóm tắt & Mức độ liên quan */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-parchment-ink">
              Tóm tắt &amp; mức độ liên quan
            </h3>
            <p className="text-[15px] leading-relaxed text-ink/90">{doc.summaryText}</p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
              <span>Đối chiếu ngày {formatIsoDateVi(lesson.legalAsOf)}</span>
              {doc.citedInSections.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Dẫn chiếu trong: {doc.citedInSections.slice(0, 3).join(', ')}</span>
                </>
              )}
            </div>
          </section>

          {source ? (
            isAnswerSource && !revealAnswerText ? (
              <section className="rounded-2xl border border-warn-border bg-warn-soft/80 p-5 space-y-4">
                <div className="flex items-start gap-3 text-warn">
                  <Lock className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-1">
                    <h3 className="text-base font-bold">
                      Tài liệu đáp án đang được che để bạn tự suy luận trước
                    </h3>
                    <p className="text-sm leading-relaxed text-warn/90">
                      Hãy thử tự trả lời câu hỏi hoặc làm bài tập trước khi mở phần đối chiếu đáp án này.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRevealAnswerText(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-warn px-4 text-sm font-semibold text-white hover:opacity-95 transition-opacity"
                >
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  <span>Tôi đã tự làm — mở xem đáp án</span>
                </button>
              </section>
            ) : (
              <>
                {/* 2. Trích đoạn chính (Highlighted Focal Clause) */}
                {doc.keyExcerptText && (
                  <section className="rounded-2xl border border-parchment-border bg-parchment p-5 sm:p-6 space-y-2.5">
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-parchment-ink">
                      <Quote className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{doc.keyExcerptHeading ?? 'Trích đoạn chính'}</span>
                    </div>
                    <div className="font-editorial text-[16px] sm:text-[17px] leading-[1.8] text-ink">
                      {doc.keyExcerptText}
                    </div>
                  </section>
                )}

                {/* 3. Nguyên văn tài liệu (Typeset cleanly — never a raw log dump) */}
                <section className="space-y-3.5 pt-2 border-t border-line">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted">
                    <BookOpen className="h-3.5 w-3.5 text-brand shrink-0" aria-hidden="true" />
                    <span>Nguyên văn tài liệu lưu trữ</span>
                  </div>

                  {doc.isMarkdownSource ? (
                    <div className="rounded-2xl border border-line bg-canvas/55 p-5 sm:p-6">
                      <SafeMarkdown content={source.text} />
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-line bg-canvas/55 p-5 sm:p-6 space-y-3.5 text-[15px] leading-[1.8] text-ink/95">
                      {doc.fullTextParagraphs.map((para, pIdx) => {
                        if (para.kind === 'heading') {
                          return (
                            <h4
                              key={`doc-p-${pIdx}`}
                              className="font-editorial text-base sm:text-lg font-bold text-ink pt-2 first:pt-0"
                            >
                              {para.text}
                            </h4>
                          );
                        }
                        if (para.kind === 'clause') {
                          return (
                            <p
                              key={`doc-p-${pIdx}`}
                              className="rounded-xl bg-surface border border-line/80 px-4 py-3 text-[15px] leading-[1.78] text-ink"
                            >
                              {para.text}
                            </p>
                          );
                        }
                        return (
                          <p key={`doc-p-${pIdx}`} className="text-ink/90">
                            {para.text}
                          </p>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* 4. Ghi chú áp dụng */}
                {doc.applicationNotes.length > 0 && (
                  <section className="rounded-2xl border border-line bg-surface-subtle p-5 space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                      Ghi chú áp dụng &amp; phạm vi đối chiếu
                    </h3>
                    <div className="space-y-2 text-xs sm:text-[13.5px] leading-relaxed text-ink/85">
                      {doc.applicationNotes.map((note, nIdx) => (
                        <SafeMarkdown key={`note-${nIdx}`} content={note} className="!text-[13.5px] !leading-relaxed" />
                      ))}
                    </div>
                  </section>
                )}
              </>
            )
          ) : (
            <p className="text-sm text-danger">Không tìm thấy nội dung tài liệu tương ứng.</p>
          )}

          {/* 5. Collapsible Technical Verification Details (Hidden from student eye by default!) */}
          {source && (
            <details className="group rounded-xl border border-line bg-surface px-4 py-3 text-xs text-muted">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-semibold text-muted hover:text-ink select-none">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-ok shrink-0" aria-hidden="true" />
                  <span>Thông tin kiểm duyệt &amp; đối chiếu nguồn</span>
                </span>
                <ChevronDown
                  className="h-4 w-4 transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="mt-3 pt-3 border-t border-line space-y-1.5 leading-relaxed">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>Tệp lưu: {source.title}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">Mã tham chiếu: {reference.id}</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {hashValid ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-ok">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Toàn vẹn tệp nguồn khớp bản gốc (SHA-256)
                    </span>
                  ) : (
                    <span className="font-semibold text-danger">Lỗi kiểm tra toàn vẹn nguồn</span>
                  )}
                  <span className="font-mono text-[11px] text-muted">
                    ({source.sha256.slice(0, 14)}…)
                  </span>
                </div>
                <p>
                  Lưu ý: Kiểm tra mã băm kỹ thuật chỉ xác nhận bản lưu không bị sửa lệch so với tài liệu gốc, không thay thế bước thẩm định pháp lý của chuyên gia.
                </p>
              </div>
            </details>
          )}
        </div>

        {/* Clean Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface px-6 py-4">
          {safeUrl ? (
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-surface-subtle px-4 text-sm font-semibold text-brand hover:border-brand/40 hover:bg-brand-soft/60 transition-colors"
            >
              <span>Mở tài liệu gốc</span>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFullReferencesTab(reference.id);
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors"
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              <span>Xem tất cả tài liệu</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
