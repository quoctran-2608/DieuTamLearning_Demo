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
import {
  buildLessonMindmapModel,
  type MindmapAccent,
  type MindmapBranch,
} from '../../../domain/mindmap';

interface LessonMindmapProps {
  lesson: LessonPackage;
  onJumpToSection?: (sectionId: string) => void;
  onSelectTab?: (tab: LessonTabId) => void;
  onOpenReference?: (refId: string) => void;
  compactHeader?: boolean;
}

const BRANCH_THEME: Record<
  MindmapAccent,
  {
    strokeHex: string;
    stemBg: string;
    headerBg: string;
    headerBorder: string;
    headerText: string;
    activeRing: string;
    leafBg: string;
    leafBorder: string;
    dotBg: string;
  }
> = {
  brand: {
    strokeHex: '#1D5CC6',
    stemBg: 'bg-brand',
    headerBg: 'bg-brand-soft',
    headerBorder: 'border-brand/35',
    headerText: 'text-brand',
    activeRing: 'ring-2 ring-brand/45',
    leafBg: 'bg-surface hover:bg-brand-soft/45',
    leafBorder: 'border-brand/20',
    dotBg: 'bg-brand',
  },
  teal: {
    strokeHex: '#0F766E',
    stemBg: 'bg-teal',
    headerBg: 'bg-teal-soft',
    headerBorder: 'border-teal-border',
    headerText: 'text-teal',
    activeRing: 'ring-2 ring-teal/40',
    leafBg: 'bg-surface hover:bg-teal-soft/50',
    leafBorder: 'border-teal-border/80',
    dotBg: 'bg-teal',
  },
  ok: {
    strokeHex: '#0F7655',
    stemBg: 'bg-ok',
    headerBg: 'bg-ok-soft',
    headerBorder: 'border-ok-border',
    headerText: 'text-ok',
    activeRing: 'ring-2 ring-ok/40',
    leafBg: 'bg-surface hover:bg-ok-soft/50',
    leafBorder: 'border-ok-border/80',
    dotBg: 'bg-ok',
  },
  warn: {
    strokeHex: '#B45309',
    stemBg: 'bg-warn',
    headerBg: 'bg-warn-soft',
    headerBorder: 'border-warn-border',
    headerText: 'text-warn',
    activeRing: 'ring-2 ring-warn/40',
    leafBg: 'bg-surface hover:bg-warn-soft/60',
    leafBorder: 'border-warn-border/80',
    dotBg: 'bg-warn',
  },
  violet: {
    strokeHex: '#6D28D9',
    stemBg: 'bg-violet',
    headerBg: 'bg-violet-soft',
    headerBorder: 'border-violet-border',
    headerText: 'text-violet',
    activeRing: 'ring-2 ring-violet/40',
    leafBg: 'bg-surface hover:bg-violet-soft/50',
    leafBorder: 'border-violet-border/80',
    dotBg: 'bg-violet',
  },
};

const RadialBranchNode: React.FC<{
  branch: MindmapBranch;
  align: 'left' | 'right';
  isSelected: boolean;
  onSelect: () => void;
}> = ({ branch, align, isSelected, onSelect }) => {
  const theme = BRANCH_THEME[branch.accent];
  const isLeft = align === 'left';

  return (
    <div className={`flex flex-col ${isLeft ? 'items-end text-right' : 'items-start text-left'} gap-2`}>
      {/* Main Branch Pill-Free Organic Node */}
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={isSelected}
        className={`group inline-flex items-center gap-2 rounded-2xl border px-3.5 py-2 transition-all cursor-pointer ${
          theme.headerBg
        } ${theme.headerBorder} ${isSelected ? theme.activeRing : 'hover:shadow-xs'}`}
      >
        {!isLeft && (
          <span
            className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold text-white tabular-nums ${theme.stemBg}`}
          >
            {branch.orderLabel}
          </span>
        )}
        <span className={`text-[13.5px] font-bold leading-tight ${theme.headerText}`}>
          {branch.title}
        </span>
        {isLeft && (
          <span
            className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold text-white tabular-nums ${theme.stemBg}`}
          >
            {branch.orderLabel}
          </span>
        )}
      </button>

      {/* Organic Sub-Branches (Leaves with crisp stem connectors) */}
      <ul
        className={`space-y-1.5 w-full ${
          isLeft
            ? 'pr-3 border-r-2'
            : 'pl-3 border-l-2'
        }`}
        style={{ borderColor: `${theme.strokeHex}55` }}
      >
        {branch.items.map((leaf) => (
          <li
            key={leaf.id}
            className={`flex items-center gap-2 ${isLeft ? 'justify-end' : 'justify-start'}`}
          >
            {!isLeft && (
              <span
                aria-hidden="true"
                className="h-[2px] w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: `${theme.strokeHex}70` }}
              />
            )}
            <button
              type="button"
              onClick={onSelect}
              className={`rounded-xl border px-3 py-1.5 text-[12.5px] leading-snug font-medium text-ink transition-colors ${
                theme.leafBg
              } ${theme.leafBorder} ${isLeft ? 'text-right' : 'text-left'}`}
            >
              {leaf.shortLabel}
            </button>
            {isLeft && (
              <span
                aria-hidden="true"
                className="h-[2px] w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: `${theme.strokeHex}70` }}
              />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
};

export const LessonMindmap: React.FC<LessonMindmapProps> = ({
  lesson,
  onJumpToSection,
  onSelectTab,
  onOpenReference,
  compactHeader = false,
}) => {
  const model = React.useMemo(() => buildLessonMindmapModel(lesson), [lesson]);
  const [selectedBranchId, setSelectedBranchId] = React.useState<string>(
    () => model.branches[0]?.id ?? ''
  );
  const [mobileOpenId, setMobileOpenId] = React.useState<string | null>(
    () => model.branches[0]?.id ?? null
  );

  React.useEffect(() => {
    const firstId = model.branches[0]?.id ?? '';
    setSelectedBranchId(firstId);
    setMobileOpenId(firstId || null);
  }, [lesson.id, model.branches]);

  const leftBranches = model.branches.filter((b) => b.side === 'left');
  const rightBranches = model.branches.filter((b) => b.side === 'right');

  const selectedBranch =
    model.branches.find((b) => b.id === selectedBranchId) ?? model.branches[0] ?? null;
  const selectedTheme = selectedBranch ? BRANCH_THEME[selectedBranch.accent] : BRANCH_THEME.brand;
  const selectedRefs = React.useMemo(
    () => (selectedBranch ? resolveLessonReferences(lesson, selectedBranch.refIds) : []),
    [lesson, selectedBranch]
  );

  return (
    <section
      aria-label="Sơ đồ tư duy tổng quan bài học"
      className="rounded-3xl border border-indigo-border/80 bg-surface card-elevated overflow-hidden"
    >
      {/* Clean Violet-Indigo Header Strip */}
      <div className="px-5 py-4 sm:px-7 sm:py-5 bg-indigo-soft/55 border-b border-indigo-border/70 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo">
            <Network className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Sơ đồ tư duy · Nhìn 1 lần hiểu trọn bài</span>
          </div>
          <h2
            className={`${
              compactHeader ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl'
            } font-bold text-ink leading-snug`}
          >
            Bức tranh toàn cảnh {model.centerCode}
          </h2>
        </div>

        {onSelectTab && (
          <button
            type="button"
            onClick={() => onSelectTab('so-do')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-indigo-border bg-surface px-3.5 text-xs sm:text-sm font-semibold text-indigo hover:bg-indigo hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <GitBranch className="h-4 w-4" aria-hidden="true" />
            <span>Mở Sơ đồ &amp; Bộ lọc 3 cửa</span>
          </button>
        )}
      </div>

      {/* Mindmap Body */}
      <div className="p-4 sm:p-6 space-y-5">
        {/* DESKTOP RADIAL MINDMAP CANVAS (lg+): Left Branches <-- Curved SVG --> Center Hub <-- Curved SVG --> Right Branches */}
        <div className="hidden lg:block rounded-2xl border border-line/80 bg-[radial-gradient(#DDE5F2_1px,transparent_1px)] [background-size:20px_20px] bg-canvas/60 p-6">
          <div className="grid grid-cols-[minmax(0,1fr)_52px_210px_52px_minmax(0,1fr)] items-center">
            {/* LEFT WING BRANCHES */}
            <div className="flex flex-col justify-around gap-7 py-2">
              {leftBranches.map((branch) => (
                <RadialBranchNode
                  key={branch.id}
                  branch={branch}
                  align="left"
                  isSelected={selectedBranch?.id === branch.id}
                  onSelect={() => setSelectedBranchId(branch.id)}
                />
              ))}
            </div>

            {/* LEFT CURVED BEZIER CONNECTORS */}
            <svg
              aria-hidden="true"
              viewBox="0 0 60 320"
              className="w-full h-[320px] overflow-visible"
              preserveAspectRatio="none"
            >
              {leftBranches.map((branch, idx) => {
                const yTarget =
                  leftBranches.length === 1
                    ? 160
                    : 72 + (idx / Math.max(1, leftBranches.length - 1)) * 176;
                const active = selectedBranch?.id === branch.id;
                const stroke = BRANCH_THEME[branch.accent].strokeHex;
                return (
                  <path
                    key={branch.id}
                    d={`M 60 160 C 30 160, 30 ${yTarget}, 0 ${yTarget}`}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={active ? 3.5 : 2.25}
                    strokeOpacity={active ? 0.95 : 0.45}
                    strokeLinecap="round"
                  />
                );
              })}
            </svg>

            {/* CENTRAL TOPIC HUB */}
            <div className="relative z-10 flex flex-col items-center justify-center">
              <div className="w-full rounded-3xl bg-gradient-to-br from-indigo to-brand text-white px-4 py-5 text-center shadow-md border-2 border-white">
                <div className="text-[11px] font-bold uppercase tracking-wider text-white/80">
                  {model.centerCode}
                </div>
                <div className="mt-1 font-editorial text-[16px] font-bold leading-snug">
                  {model.centerTitle}
                </div>
                <div className="mt-2 pt-2 border-t border-white/20 text-[11px] text-white/90 leading-snug">
                  {model.centerScope}
                </div>
              </div>
            </div>

            {/* RIGHT CURVED BEZIER CONNECTORS */}
            <svg
              aria-hidden="true"
              viewBox="0 0 60 360"
              className="w-full h-[360px] overflow-visible"
              preserveAspectRatio="none"
            >
              {rightBranches.map((branch, idx) => {
                const yTarget =
                  rightBranches.length === 1
                    ? 180
                    : 54 + (idx / Math.max(1, rightBranches.length - 1)) * 252;
                const active = selectedBranch?.id === branch.id;
                const stroke = BRANCH_THEME[branch.accent].strokeHex;
                return (
                  <path
                    key={branch.id}
                    d={`M 0 180 C 30 180, 30 ${yTarget}, 60 ${yTarget}`}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={active ? 3.5 : 2.25}
                    strokeOpacity={active ? 0.95 : 0.45}
                    strokeLinecap="round"
                  />
                );
              })}
            </svg>

            {/* RIGHT WING BRANCHES */}
            <div className="flex flex-col justify-between gap-5 py-1">
              {rightBranches.map((branch) => (
                <RadialBranchNode
                  key={branch.id}
                  branch={branch}
                  align="right"
                  isSelected={selectedBranch?.id === branch.id}
                  onSelect={() => setSelectedBranchId(branch.id)}
                />
              ))}
            </div>
          </div>
        </div>

        {/* MOBILE & TABLET VISUAL MINDMAP TREE (<lg): Center Hub + Vertical Color-Coded Spine */}
        <div className="lg:hidden rounded-2xl border border-line/80 bg-canvas/70 p-4 space-y-4">
          {/* Center Hub */}
          <div className="rounded-2xl bg-gradient-to-r from-indigo to-brand text-white px-4 py-4 text-center shadow-xs">
            <div className="text-[11px] font-bold uppercase tracking-wider text-white/80">
              {model.centerCode} · {model.centerScope}
            </div>
            <div className="mt-1 font-editorial text-base sm:text-lg font-bold leading-snug">
              {model.centerTitle}
            </div>
          </div>

          {/* Vertical Spine Tree */}
          <div className="relative pl-5 space-y-3 before:content-[''] before:absolute before:left-2 before:top-1 before:bottom-4 before:w-0.5 before:bg-indigo/25">
            {model.branches.map((branch) => {
              const theme = BRANCH_THEME[branch.accent];
              const isOpen = mobileOpenId === branch.id;
              return (
                <div key={branch.id} className="relative">
                  {/* Horizontal branch twig */}
                  <span
                    aria-hidden="true"
                    className="absolute -left-3 top-5 h-0.5 w-3 rounded-full"
                    style={{ backgroundColor: theme.strokeHex }}
                  />
                  <div
                    className={`rounded-2xl border overflow-hidden ${theme.headerBorder} bg-surface`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedBranchId(branch.id);
                        setMobileOpenId((prev) => (prev === branch.id ? null : branch.id));
                      }}
                      aria-expanded={isOpen}
                      className={`flex w-full min-h-[46px] items-center justify-between gap-2 px-3.5 py-2.5 text-left ${theme.headerBg}`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold text-white tabular-nums ${theme.stemBg}`}
                        >
                          {branch.orderLabel}
                        </span>
                        <span className={`text-sm font-bold leading-snug ${theme.headerText}`}>
                          {branch.title}
                        </span>
                      </div>
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                      )}
                    </button>

                    {isOpen && (
                      <ul className="px-4 py-3 space-y-2 border-t border-line/70">
                        {branch.items.map((item) => (
                          <li key={item.id} className="flex items-start gap-2 text-sm text-ink">
                            <span
                              aria-hidden="true"
                              className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${theme.dotBg}`}
                            />
                            <div className="min-w-0">
                              <span className="font-medium leading-snug">{item.label}</span>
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
                </div>
              );
            })}
          </div>
        </div>

        {/* Clean Single Focus Inspector Bar (shows details & quick jumps for the clicked branch without cluttering nodes) */}
        {selectedBranch && (
          <div
            className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${selectedTheme.headerBg} ${selectedTheme.headerBorder}`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className={`text-xs font-bold ${selectedTheme.headerText}`}>
                  Nhánh {selectedBranch.orderLabel} · {selectedBranch.title}
                </div>
                <p className="text-xs sm:text-sm text-ink/85">{selectedBranch.subtitle}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {selectedBranch.targetSectionId && onJumpToSection && (
                  <button
                    type="button"
                    onClick={() => onJumpToSection(selectedBranch.targetSectionId!)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs sm:text-sm font-semibold text-ink hover:border-brand/40 hover:text-brand transition-colors"
                  >
                    <BookOpen className="h-4 w-4 text-brand" aria-hidden="true" />
                    <span>Đọc mục bài giảng</span>
                  </button>
                )}

                {selectedBranch.targetTab &&
                  selectedBranch.targetTab !== 'bai-giang' &&
                  onSelectTab && (
                    <button
                      type="button"
                      onClick={() => onSelectTab(selectedBranch.targetTab!)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-brand px-3.5 text-xs sm:text-sm font-semibold text-white hover:bg-brand-hover transition-colors"
                    >
                      <span>{selectedBranch.targetTabLabel ?? 'Mở công cụ học'}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
              </div>
            </div>

            {/* Full verbatim detail of the selected branch */}
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
              {selectedBranch.items.map((item) => (
                <li
                  key={item.id}
                  className="rounded-xl bg-surface/90 border border-line/70 px-3.5 py-2.5 text-xs sm:text-sm text-ink leading-relaxed"
                >
                  <span className="font-semibold">{item.label}</span>
                  {item.detail && (
                    <span className="block text-xs text-muted mt-0.5">{item.detail}</span>
                  )}
                </li>
              ))}
            </ul>

            {selectedRefs.length > 0 && onOpenReference && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                <span className="font-semibold text-muted">Căn cứ liên quan:</span>
                {selectedRefs.slice(0, 3).map((r) => (
                  <button
                    key={r.reference.id}
                    type="button"
                    onClick={() => onOpenReference(r.reference.id)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-surface border border-line px-2.5 font-medium text-ink hover:border-brand/40 hover:text-brand transition-colors"
                  >
                    <FileText className="h-3.5 w-3.5 text-brand shrink-0" aria-hidden="true" />
                    <span>{r.reference.locator}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
