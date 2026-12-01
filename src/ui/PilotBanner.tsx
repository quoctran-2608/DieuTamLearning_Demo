import React from 'react';
import { AlertTriangle, Lock } from 'lucide-react';
import type { GovernanceSummary } from '../domain/statusGuard';
import { formatIsoDateVi } from '../domain/statusGuard';

interface PilotBannerProps {
  governance: GovernanceSummary;
  legalAsOf: string;
  compact?: boolean;
}

export const PilotBanner: React.FC<PilotBannerProps> = ({
  governance,
  legalAsOf,
  compact = false,
}) => {
  return (
    <div
      role="status"
      aria-label="Thông tin trạng thái thử nghiệm nội bộ"
      className={`rounded-2xl border border-warn-border bg-warn-soft text-warn ${
        compact ? 'px-4 py-3 text-sm' : 'px-4 py-3.5 sm:px-5 sm:py-4 text-[15px]'
      }`}
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-warn" aria-hidden="true" />
        <div className="space-y-1.5 min-w-0">
          <p className="font-medium leading-snug text-warn">{governance.headlineNotice}</p>
          {!compact && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-warn/90">
              <span>Pháp lý: {governance.legalLabel}</span>
              <span aria-hidden="true">·</span>
              <span>Đối chiếu ngày {formatIsoDateVi(legalAsOf)}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-medium">
                <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {governance.publicationLabel}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
