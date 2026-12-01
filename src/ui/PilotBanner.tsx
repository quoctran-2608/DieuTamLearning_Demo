import React from 'react';
import { ChevronDown, Info, Lock } from 'lucide-react';
import type { GovernanceSummary } from '../domain/statusGuard';
import { formatIsoDateVi } from '../domain/statusGuard';

interface PilotBannerProps {
  governance: GovernanceSummary;
  legalAsOf: string;
  compact?: boolean;
}

/**
 * Calm, student-friendly collapsible disclosure for internal pilot governance.
 * Keeps legal & publication status 100% honest and accessible without shouting
 * technical metadata into the primary student hero area.
 */
export const PilotBanner: React.FC<PilotBannerProps> = ({
  governance,
  legalAsOf,
  compact = false,
}) => {
  return (
    <details
      aria-label="Thông tin bản học thử nội bộ và kiểm duyệt"
      className={`group rounded-xl border border-parchment-border/90 bg-parchment/80 text-parchment-ink ${
        compact ? 'px-3.5 py-2 text-xs' : 'px-4 py-2.5 text-xs sm:text-[13px]'
      }`}
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 select-none">
        <span className="inline-flex items-center gap-2 min-w-0">
          <Info className="h-3.5 w-3.5 shrink-0 text-parchment-ink/80" aria-hidden="true" />
          <span className="truncate font-medium">
            Bản học thử nội bộ · Đối chiếu pháp lý ngày {formatIsoDateVi(legalAsOf)}
          </span>
        </span>
        <span className="inline-flex items-center gap-1 shrink-0 font-semibold text-parchment-ink/90 group-hover:text-ink transition-colors">
          <span className="hidden sm:inline">Thông tin kiểm duyệt</span>
          <span className="sm:hidden">Chi tiết</span>
          <ChevronDown
            className="h-3.5 w-3.5 transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </span>
      </summary>

      <div className="mt-2.5 pt-2.5 border-t border-parchment-border/80 space-y-1.5 text-xs leading-relaxed text-ink/85">
        <p className="font-medium text-ink">{governance.headlineNotice}</p>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-muted">
          <span>Pháp lý: {governance.legalLabel}</span>
          <span aria-hidden="true">·</span>
          <span>Học liệu: {governance.learningLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 font-medium text-warn">
            <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>{governance.publicationLabel}</span>
          </span>
        </div>
      </div>
    </details>
  );
};
