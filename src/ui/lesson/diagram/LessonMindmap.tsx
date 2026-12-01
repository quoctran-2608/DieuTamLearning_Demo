import React from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  FileText,
  GitBranch,
  Network,
} from 'lucide-react';
import type { LessonPackage, LessonTabId } from '../../../content/types';
import { resolveLessonReferences } from '../../../content/referenceResolver';
import { buildLessonMindmapModel, type MindmapAccent } from '../../../domain/mindmap';

interface LessonMindmapProps {
  lesson: LessonPackage;
  onJumpToSection?: (sectionId: string) => void;
  onSelectTab?: (tab: LessonTabId) => void;
  onOpenReference?: (refId: string) => void;
  compactHeader?: boolean;
}

const ACCENT_STYLES: Record<
  MindmapAccent,
  {
    nodeBg: string;
    numBg: string;
    border: string;
    activeRing: string;
    dotColor: string;
  }
> = {
  brand: {
    nodeBg: 'bg-surface hover:bg-brand-soft/35',
    numBg: 'bg-brand text-white',
    border: 'border-line hover:border-brand/40',
    activeRing: 'border-brand/50 bg-brand-soft/35',
    dotColor: 'text-brand',
  },
  ok: {
    nodeBg: 'bg-surface hover:bg-ok-soft/40',
    numBg: 'bg-ok text-white',
    border: 'border-line hover:border-ok/40',
    activeRing: 'border-ok/45 bg-ok-soft/35',
    dotColor: 'text-ok',
  },
  warn: {
    nodeBg: 'bg-surface hover:bg-warn-soft/50',
    numBg: 'bg-warn text-white',
    border: 'border-warn-border/80 hover:border-warn/50',
    activeRing: 'border-warn/50 bg-warn-soft/50',
    dotColor: 'text-warn',
  },
  slate: {
    nodeBg: 'bg-surface hover:bg-surface-subtle',
    numBg: 'bg-ink text-white',
    border: 'border-line hover:border-ink/35',
    activeRing: 'border-ink/40 bg-surface-subtle',
    dotColor: 'text-ink',
  },
};

export const LessonMindmap: React.FC<LessonMindmapProps> = ({
  lesson,
  onJumpToSection,
  onSelectTab,
  onOpenReference,
  compactHeader = false,
}) => {
  const model = React.useMemo(() => buildLessonMindmapModel(lesson), [lesson]);
  const [selectedBranchId, setSelectedBranchId] = React.useState<string | null>(null);
  const [expandedAll, setExpandedAll] = React.useState<boolean>(true);

  React.useEffect(() => {
    setSelectedBranchId(null);
    setExpandedAll(true);
  }, [lesson.id]);

  const handleToggleBranch = (branchId: string) => {
    setSelectedBranchId((prev) => (prev === branchId ? null : branchId));
  };

  return (
    <section
      aria-label="Sơ đồ tổng quan bài học"
      className="rounded-2xl border border-line bg-surface card-elevated p-5 sm:p-7 space-y-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand">
            <Network className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Mindmap tổng quan bài học · {model.branches.length} nhánh chính</span>
          </div>
          <h2
            className={`${
              compactHeader ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl'
            } font-bold text-ink leading-snug`}
          >
            Bức tranh toàn cảnh {model.centerCode}
          </h2>
          <p className="text-sm text-muted max-w-2xl">
            Nắm mạch bài học trong một ánh nhìn. Bấm vào từng nhánh để phóng nhanh đến đúng mục bài giảng, thực hành hoặc căn cứ pháp lý.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setExpandedAll((v) => !v);
              setSelectedBranchId(null);
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-surface-subtle px-3.5 text-xs sm:text-sm font-medium text-ink hover:bg-brand-soft/60 hover:text-brand transition-colors whitespace-nowrap shrink-0"
          >
            {expandedAll ? (
              <>
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
                <span>Thu gọn nhánh</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
                <span>Mở toàn bộ nhánh</span>
              </>
            )}
          </button>

          {onSelectTab && (
            <button
              type="button"
              onClick={() => onSelectTab('so-do')}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-brand/30 bg-brand-soft px-3.5 text-xs sm:text-sm font-semibold text-brand hover:bg-brand hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <GitBranch className="h-4 w-4" aria-hidden="true" />
              <span>Mở tab Sơ đồ</span>
            </button>
          )}
        </div>
      </div>

      {/* Visual Mindmap Tree Canvas */}
      <div className="rounded-2xl border border-line bg-canvas/85 p-4 sm:p-6">
        {/* Central Topic Hub */}
        <div className="flex flex-col items-center">
          <div className="w-full max-w-xl rounded-2xl border border-brand/30 bg-brand text-white px-5 py-4 text-center shadow-sm">
            <div className="text-xs font-semibold text-white/80 tracking-wide">
              {model.centerCode} · {model.centerScope}
            </div>
            <div className="mt-1 text-base sm:text-lg font-bold leading-snug">
              {model.centerTitle}
            </div>
          </div>

          {/* Crisp SVG Connector Trunk & Horizontal Fan (visible on md+) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 600 36"
            className="hidden md:block w-full max-w-2xl h-9 text-brand/35"
            preserveAspectRatio="none"
          >
            <path
              d="M 300 0 L 300 18 M 110 18 L 490 18 M 110 18 L 110 36 M 300 18 L 300 36 M 490 18 L 490 36"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
          <div className="md:hidden h-5 w-0.5 bg-brand/30" aria-hidden="true" />
        </div>

        {/* Branch Nodes Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {model.branches.map((branch, bIdx) => {
            const style = ACCENT_STYLES[branch.accent];
            const isSelected = selectedBranchId === branch.id;
            const showItems = expandedAll || isSelected;
            const resolvedRefs = resolveLessonReferences(lesson, branch.refIds);
            const isLastOdd =
              model.branches.length % 2 === 1 && bIdx === model.branches.length - 1;

            return (
              <div
                key={branch.id}
                className={`rounded-2xl border transition-colors p-4 sm:p-5 flex flex-col justify-between gap-3.5 ${
                  isSelected ? style.activeRing : `${style.nodeBg} ${style.border}`
                } ${isLastOdd ? 'md:col-span-2' : ''}`}
              >
                <div className="space-y-3">
                  {/* Branch Title Row */}
                  <button
                    type="button"
                    onClick={() => handleToggleBranch(branch.id)}
                    aria-expanded={showItems}
                    className="flex w-full items-start justify-between gap-3 text-left"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold tabular-nums ${style.numBg}`}
                      >
                        {branch.orderLabel}
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <h3 className="text-[15px] sm:text-base font-bold text-ink leading-snug">
                          {branch.title}
                        </h3>
                        <p className="text-xs text-muted leading-snug">{branch.subtitle}</p>
                      </div>
                    </div>

                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted">
                      {showItems ? (
                        <ChevronUp className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      )}
                    </span>
                  </button>

                  {/* Leaf Nodes derived strictly from LessonPackage */}
                  {showItems && branch.items.length > 0 && (
                    <ul className="space-y-2 pl-2 border-t border-line/80 pt-3">
                      {branch.items.map((item) => (
                        <li key={item.id} className="flex items-start gap-2 text-sm leading-relaxed">
                          <span
                            className={`mt-1.5 text-xs font-bold shrink-0 ${style.dotColor}`}
                            aria-hidden="true"
                          >
                            ↳
                          </span>
                          <div className="min-w-0">
                            <span className="font-medium text-ink">{item.label}</span>
                            {item.detail && (
                              <p className="text-xs text-muted mt-0.5 leading-relaxed">
                                {item.detail}
                              </p>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Interactive Jump Actions */}
                <div className="pt-2.5 border-t border-line/80 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {branch.targetSectionId && onJumpToSection && (
                      <button
                        type="button"
                        onClick={() => onJumpToSection(branch.targetSectionId!)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-semibold text-ink hover:border-brand/40 hover:text-brand transition-colors"
                      >
                        <BookOpen className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                        <span>Đi tới mục bài giảng</span>
                      </button>
                    )}

                    {branch.targetTab && branch.targetTab !== 'bai-giang' && onSelectTab && (
                      <button
                        type="button"
                        onClick={() => onSelectTab(branch.targetTab!)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-brand-soft px-3 text-xs font-semibold text-brand hover:bg-brand hover:text-white transition-colors"
                      >
                        <span>{branch.targetTabLabel ?? 'Mở mục liên quan'}</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  {resolvedRefs.length > 0 && onOpenReference && (
                    <button
                      type="button"
                      onClick={() => onOpenReference(resolvedRefs[0].reference.id)}
                      className="inline-flex min-h-[38px] items-center gap-1 text-xs font-medium text-muted hover:text-brand underline underline-offset-2 transition-colors"
                    >
                      <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{resolvedRefs[0].reference.locator}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <p className="text-xs text-muted leading-relaxed">
        Sơ đồ tổng quan được trích xuất trực tiếp từ dữ liệu gói bài học để hỗ trợ ghi nhớ mạch kiến thức; không bổ sung quy định ngoài nguồn và không thay thế văn bản pháp luật.
      </p>
    </section>
  );
};
