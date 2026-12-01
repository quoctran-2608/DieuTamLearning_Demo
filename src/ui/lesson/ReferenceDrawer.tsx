import React from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  FileText,
  Info,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { LessonPackage } from '../../content/types';
import { resolveLessonReferences } from '../../content/referenceResolver';
import { sha256Utf8Hex } from '../../domain/sha256';
import { isSafeHttpsUrl } from '../../domain/video';
import { formatIsoDateVi } from '../../domain/statusGuard';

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

  const { reference, source, kindLabel, kindNote, isAnswerSource } = resolved;
  const hashValid = source ? sha256Utf8Hex(source.text) === source.sha256 : false;
  const safeUrl = source && isSafeHttpsUrl(source.url) ? source.url : null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Tra cứu nhanh căn cứ ${reference.id}`}
    >
      <div
        className="fixed inset-0 bg-ink/35 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-line bg-surface shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
              <span className="font-mono font-semibold text-brand">{reference.id}</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  reference.kind === 'verbatim'
                    ? 'font-semibold text-ok'
                    : reference.kind === 'paraphrase'
                    ? 'font-semibold text-warn'
                    : 'font-semibold text-ink'
                }
              >
                {kindLabel}
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-ink leading-snug">
              {reference.locator}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng khung tra cứu nhanh"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-surface-subtle hover:text-ink transition-colors"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
          <div className="rounded-xl border border-line bg-surface-subtle p-4 space-y-2 text-sm">
            <p className="text-ink/90">{kindNote}</p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
              <span>Ngày đối chiếu pháp lý: {formatIsoDateVi(lesson.legalAsOf)}</span>
              {source && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Tệp nguồn: {source.title}</span>
                </>
              )}
            </div>
          </div>

          {source && (
            <div className="rounded-xl border border-line bg-surface-subtle p-3.5 text-xs text-muted flex items-start gap-2">
              <Info className="h-4 w-4 shrink-0 mt-0.5 text-brand" aria-hidden="true" />
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {hashValid ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-ok">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Toàn vẹn kỹ thuật SHA-256 (UTF-8) khớp gói gốc
                    </span>
                  ) : (
                    <span className="font-semibold text-danger">Lỗi đối chiếu SHA-256</span>
                  )}
                </div>
                <p className="leading-relaxed">
                  Lưu ý: Kiểm tra mã băm SHA-256 chỉ xác nhận tệp snapshot không bị sai lệch kỹ thuật so với gói gốc, <strong>không phải</strong> thẩm định hay phê duyệt pháp lý chuyên gia.
                </p>
              </div>
            </div>
          )}

          {source ? (
            isAnswerSource && !revealAnswerText ? (
              <div className="rounded-xl border border-warn-border bg-warn-soft p-4 space-y-3">
                <div className="flex items-start gap-2.5 text-warn">
                  <Lock className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-1 text-sm">
                    <p className="font-semibold">
                      Nguồn đáp án tự luyện đang ẩn mặc định để hỗ trợ tự học
                    </p>
                    <p className="text-xs leading-relaxed text-warn/95">
                      Việc ẩn đáp án trên giao diện nhằm giúp bạn tự suy luận trước khi đối chiếu (ứng dụng chạy phía client nên không tuyên bố bảo mật chống gian lận).
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRevealAnswerText(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-warn-border bg-surface px-4 text-sm font-semibold text-warn hover:bg-warn hover:text-white transition-colors"
                >
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  <span>Tôi đã tự thử — xem bản lưu đáp án</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                    Bản lưu nguồn ({source.title})
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                    <ShieldCheck className="h-3.5 w-3.5 text-ok" aria-hidden="true" />
                    {source.sha256.slice(0, 12)}…
                  </span>
                </div>
                <pre className="whitespace-pre-wrap break-words rounded-xl border border-line bg-surface-subtle p-4 font-sans text-[14.5px] leading-relaxed text-ink/95">
                  {source.text}
                </pre>
              </div>
            )
          ) : (
            <p className="text-sm text-danger">Không tìm thấy bản lưu nguồn tương ứng.</p>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-subtle px-5 py-3.5">
          {safeUrl ? (
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-brand hover:bg-brand-soft/60 transition-colors"
            >
              <span>Mở tài liệu gốc</span>
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenFullReferencesTab(reference.id);
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors"
          >
            <span>Mở trong tab Tra cứu</span>
          </button>
        </div>
      </div>
    </div>
  );
};
