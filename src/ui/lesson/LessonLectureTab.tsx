import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  BookmarkCheck,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  ClipboardCheck,
  FileText,
  GitBranch,
  Layers,
  Lightbulb,
  Lock,
  Scale,
  Target,
} from 'lucide-react';
import type { LessonPackage, LessonTabId } from '../../content/types';
import { resolveLessonReferences } from '../../content/referenceResolver';
import { SafeMarkdown } from '../SafeMarkdown';

interface LessonLectureTabProps {
  lesson: LessonPackage;
  readSectionIds: string[];
  onToggleReadSection: (sectionId: string) => void;
  onOpenReference: (refId: string) => void;
  onSelectTab: (tab: LessonTabId) => void;
  focusedSectionId: string | null;
}

interface SectionRoleStyle {
  kicker: string;
  articleClass: string;
  headerBgClass: string;
  numBadgeClass: string;
  kickerTextClass: string;
  actionButtonClass: string;
  icon: React.ComponentType<{ className?: string }>;
  companionAction?: {
    tab: LessonTabId;
    label: string;
    secondaryTab?: LessonTabId;
    secondaryLabel?: string;
  };
}

/**
 * Purposeful multi-accent pedagogical presentation mapping by standard 10-section slot IDs (s01..s10).
 * Never hardcodes legal content or invents prose; falls back cleanly for any custom section ID.
 */
function getSectionPresentation(sectionId: string): SectionRoleStyle {
  switch (sectionId) {
    case 's01':
      return {
        kicker: 'Tình huống mở đầu',
        articleClass: 'border-indigo-border/80 bg-surface',
        headerBgClass: 'bg-indigo-soft/55 border-b border-indigo-border/60',
        numBadgeClass: 'bg-indigo text-white',
        kickerTextClass: 'text-indigo',
        actionButtonClass: 'bg-indigo text-white hover:bg-indigo/90',
        icon: Lightbulb,
      };
    case 's02':
      return {
        kicker: 'Mục tiêu cần nắm vững',
        articleClass: 'border-ok-border bg-ok-soft/25',
        headerBgClass: 'bg-ok-soft/60 border-b border-ok-border/70',
        numBadgeClass: 'bg-ok text-white',
        kickerTextClass: 'text-ok',
        actionButtonClass: 'bg-ok text-white hover:bg-ok/90',
        icon: Target,
      };
    case 's03':
      return {
        kicker: 'Căn cứ pháp lý',
        articleClass: 'border-parchment-border bg-parchment/60',
        headerBgClass: 'bg-parchment border-b border-parchment-border',
        numBadgeClass: 'bg-parchment-ink text-white',
        kickerTextClass: 'text-parchment-ink',
        actionButtonClass: 'bg-parchment-ink text-white hover:bg-parchment-ink/90',
        icon: Scale,
        companionAction: {
          tab: 'tra-cuu',
          label: 'Mở thư viện tài liệu tham khảo',
        },
      };
    case 's04':
      return {
        kicker: 'Kiến thức trọng tâm & so sánh',
        articleClass: 'border-line bg-surface',
        headerBgClass: 'bg-surface border-b border-line/70',
        numBadgeClass: 'bg-brand-soft text-brand',
        kickerTextClass: 'text-brand',
        actionButtonClass: 'bg-brand text-white hover:bg-brand-hover',
        icon: BookOpen,
      };
    case 's05':
      return {
        kicker: 'Tư duy hệ thống',
        articleClass: 'border-violet-border/80 bg-surface',
        headerBgClass: 'bg-violet-soft/45 border-b border-violet-border/60',
        numBadgeClass: 'bg-violet text-white',
        kickerTextClass: 'text-violet',
        actionButtonClass: 'bg-violet text-white hover:bg-violet/90',
        icon: GitBranch,
        companionAction: {
          tab: 'so-do',
          label: 'Mở Sơ đồ & Bộ lọc 3 cửa',
        },
      };
    case 's06':
      return {
        kicker: 'Ví dụ minh họa',
        articleClass: 'border-sky-border bg-sky-soft/30',
        headerBgClass: 'bg-sky-soft/75 border-b border-sky-border/80',
        numBadgeClass: 'bg-sky text-white',
        kickerTextClass: 'text-sky',
        actionButtonClass: 'bg-sky text-white hover:bg-sky/90',
        icon: Calculator,
        companionAction: {
          tab: 'vi-du',
          label: 'Thực nghiệm số liệu ở mục Ví dụ',
        },
      };
    case 's07':
      return {
        kicker: 'Bẫy kiến thức · Dễ nhầm',
        articleClass: 'border-warn-border bg-warn-soft/45',
        headerBgClass: 'bg-warn-soft/85 border-b border-warn-border',
        numBadgeClass: 'bg-warn text-white',
        kickerTextClass: 'text-warn',
        actionButtonClass: 'bg-warn text-white hover:bg-warn/90',
        icon: AlertTriangle,
      };
    case 's08':
      return {
        kicker: 'Tình huống thực hành',
        articleClass: 'border-ok-border/80 bg-surface',
        headerBgClass: 'bg-ok-soft/45 border-b border-ok-border/60',
        numBadgeClass: 'bg-ok text-white',
        kickerTextClass: 'text-ok',
        actionButtonClass: 'bg-ok text-white hover:bg-ok/90',
        icon: ClipboardCheck,
        companionAction: {
          tab: 'thuc-hanh',
          label: 'Làm bài tập Thực hành',
        },
      };
    case 's09':
      return {
        kicker: 'Tự kiểm tra & ghi nhớ',
        articleClass: 'border-line bg-surface',
        headerBgClass: 'bg-brand-soft/40 border-b border-line',
        numBadgeClass: 'bg-brand text-white',
        kickerTextClass: 'text-brand',
        actionButtonClass: 'bg-brand text-white hover:bg-brand-hover',
        icon: Layers,
        companionAction: {
          tab: 'trac-nghiem',
          label: 'Làm bài Trắc nghiệm',
          secondaryTab: 'flashcard',
          secondaryLabel: 'Luyện Flashcard',
        },
      };
    case 's10':
      return {
        kicker: 'Ghi nhớ cốt lõi',
        articleClass: 'border-ok-border bg-ok-soft/40',
        headerBgClass: 'bg-ok-soft/80 border-b border-ok-border',
        numBadgeClass: 'bg-ok text-white',
        kickerTextClass: 'text-ok',
        actionButtonClass: 'bg-ok text-white hover:bg-ok/90',
        icon: BookmarkCheck,
      };
    default:
      return {
        kicker: 'Nội dung bài học',
        articleClass: 'border-line bg-surface',
        headerBgClass: 'bg-surface border-b border-line/70',
        numBadgeClass: 'bg-brand-soft text-brand',
        kickerTextClass: 'text-brand',
        actionButtonClass: 'bg-brand text-white hover:bg-brand-hover',
        icon: BookOpen,
      };
  }
}

export const LessonLectureTab: React.FC<LessonLectureTabProps> = ({
  lesson,
  readSectionIds,
  onToggleReadSection,
  onOpenReference,
  onSelectTab,
  focusedSectionId,
}) => {
  const [collapsedIds, setCollapsedIds] = React.useState<Record<string, boolean>>({});
  const [showIntro, setShowIntro] = React.useState<boolean>(false);
  const [mobileTocOpen, setMobileTocOpen] = React.useState<boolean>(false);

  React.useEffect(() => {
    if (!focusedSectionId) return;
    setCollapsedIds((prev) => ({ ...prev, [focusedSectionId]: false }));
    const el = document.getElementById(`section-${focusedSectionId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [focusedSectionId]);

  const allCollapsed =
    lesson.sections.length > 0 && lesson.sections.every((s) => Boolean(collapsedIds[s.id]));

  const toggleAllSections = () => {
    if (allCollapsed) {
      setCollapsedIds({});
    } else {
      const next: Record<string, boolean> = {};
      for (const sec of lesson.sections) {
        next[sec.id] = true;
      }
      setCollapsedIds(next);
    }
  };

  const toggleSection = (sectionId: string) => {
    setCollapsedIds((prev) => ({ ...prev, [sectionId]: !prev[sectionId] }));
  };

  const jumpToSection = (sectionId: string) => {
    setCollapsedIds((prev) => ({ ...prev, [sectionId]: false }));
    setMobileTocOpen(false);
    const el = document.getElementById(`section-${sectionId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const readRatio =
    lesson.sections.length > 0
      ? Math.round((readSectionIds.length / lesson.sections.length) * 100)
      : 0;

  return (
    <div id="lesson-lecture-start" className="scroll-mt-24 space-y-6">
      {/* Clean Editorial Lecture Header */}
      <div className="rounded-2xl border border-line bg-surface card-elevated p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand">
              <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Giáo trình chi tiết · {lesson.sections.length} phần</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-ink">
              Nội dung bài giảng {lesson.id}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowIntro((v) => !v)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-parchment-border bg-parchment/75 px-3.5 text-xs sm:text-sm font-medium text-parchment-ink hover:bg-parchment transition-colors whitespace-nowrap shrink-0"
              aria-expanded={showIntro}
            >
              <Scale className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{showIntro ? 'Ẩn phạm vi bài học' : 'Phạm vi & nguồn'}</span>
              {showIntro ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={toggleAllSections}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs sm:text-sm font-medium text-ink hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0"
            >
              {allCollapsed ? 'Mở tất cả' : 'Thu gọn tất cả'}
            </button>
          </div>
        </div>

        {/* Clean Self-Tracked Reading Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span className="tabular-nums font-medium text-ink">
              Đã học: {readSectionIds.length}/{lesson.sections.length} phần
            </span>
            <span>Tự theo dõi cá nhân</span>
          </div>
          <div
            className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle"
            role="progressbar"
            aria-valuenow={readSectionIds.length}
            aria-valuemin={0}
            aria-valuemax={lesson.sections.length}
            aria-label="Số phần bài giảng đã học"
          >
            <div
              className="h-full rounded-full bg-ok transition-all duration-300"
              style={{ width: `${readRatio}%` }}
            />
          </div>
        </div>

        {/* Expandable Frontmatter: introMarkdown */}
        {showIntro && (
          <div className="pt-4 border-t border-line">
            <SafeMarkdown content={lesson.introMarkdown} />
          </div>
        )}
      </div>

      {/* Mobile & Tablet accordion table of contents for 10 sections */}
      <div className="xl:hidden rounded-2xl border border-line bg-surface overflow-hidden">
        <button
          type="button"
          onClick={() => setMobileTocOpen((v) => !v)}
          className="flex w-full min-h-[48px] items-center justify-between px-5 py-3.5 text-left font-semibold text-ink hover:bg-surface-subtle transition-colors"
          aria-expanded={mobileTocOpen}
        >
          <span>Mục lục {lesson.sections.length} phần bài giảng</span>
          <span className="inline-flex items-center gap-2 text-sm font-medium text-muted tabular-nums">
            <span>
              {readSectionIds.length}/{lesson.sections.length}
            </span>
            {mobileTocOpen ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </span>
        </button>
        {mobileTocOpen && (
          <nav
            aria-label="Mục lục bài giảng"
            className="border-t border-line px-4 py-3 grid grid-cols-1 sm:grid-cols-2 gap-1.5"
          >
            {lesson.sections.map((sec, idx) => {
              const isRead = readSectionIds.includes(sec.id);
              const num = String(idx + 1).padStart(2, '0');
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => jumpToSection(sec.id)}
                  className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm hover:bg-surface-subtle transition-colors"
                >
                  <span className="font-bold text-brand tabular-nums shrink-0">{num}</span>
                  <span className="text-ink truncate flex-1">{sec.title}</span>
                  {isRead && (
                    <CheckCircle2 className="h-4 w-4 text-ok shrink-0" aria-label="Đã học" />
                  )}
                </button>
              );
            })}
          </nav>
        )}
      </div>

      {/* 10 Purposefully Color-Accented E-Textbook Sections */}
      <div className="space-y-5">
        {lesson.sections.map((section, idx) => {
          const isCollapsed = Boolean(collapsedIds[section.id]);
          const isRead = readSectionIds.includes(section.id);
          const resolvedRefs = resolveLessonReferences(lesson, section.refs);
          const sectionNumber = String(idx + 1).padStart(2, '0');
          const role = getSectionPresentation(section.id);
          const RoleIcon = role.icon;

          return (
            <article
              key={section.id}
              id={`section-${section.id}`}
              className={`scroll-mt-28 rounded-2xl border card-elevated overflow-hidden ${role.articleClass}`}
            >
              {/* Clean Editorial Section Header */}
              <div
                className={`px-5 py-4 sm:px-7 sm:py-5 flex items-start justify-between gap-3 ${
                  isCollapsed ? '' : role.headerBgClass
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleSection(section.id)}
                  aria-expanded={!isCollapsed}
                  className="group flex flex-1 min-h-[44px] items-start gap-3.5 text-left"
                >
                  <span
                    className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold tabular-nums ${role.numBadgeClass}`}
                  >
                    {sectionNumber}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div
                      className={`flex flex-wrap items-center gap-1.5 text-xs font-semibold ${role.kickerTextClass}`}
                    >
                      <RoleIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{role.kicker}</span>
                      {isRead && (
                        <>
                          <span aria-hidden="true" className="text-muted">
                            ·
                          </span>
                          <span className="text-ok">Đã học</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-lg sm:text-[21px] font-bold leading-snug text-ink group-hover:text-brand transition-colors">
                      {section.title}
                    </h3>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => toggleSection(section.id)}
                  aria-label={
                    isCollapsed ? `Mở phần ${section.title}` : `Thu gọn phần ${section.title}`
                  }
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-surface/80 hover:text-ink transition-colors"
                >
                  {isCollapsed ? (
                    <ChevronDown className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <ChevronUp className="h-5 w-5" aria-hidden="true" />
                  )}
                </button>
              </div>

              {/* Clean Section Reading Body */}
              {!isCollapsed && (
                <div className="px-5 py-5 sm:px-7 sm:py-6 space-y-5">
                  <SafeMarkdown content={section.markdown} />

                  {/* Direct companion interactive action where applicable */}
                  {role.companionAction && (
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => onSelectTab(role.companionAction!.tab)}
                        className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${role.actionButtonClass}`}
                      >
                        <span>{role.companionAction.label}</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                      {role.companionAction.secondaryTab &&
                        role.companionAction.secondaryLabel && (
                          <button
                            type="button"
                            onClick={() => onSelectTab(role.companionAction!.secondaryTab!)}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-violet-border bg-violet-soft/50 px-4 text-sm font-semibold text-violet hover:bg-violet hover:text-white transition-colors whitespace-nowrap shrink-0"
                          >
                            <span>{role.companionAction.secondaryLabel}</span>
                            <ArrowRight className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                    </div>
                  )}

                  {/* Clean Section Footer: Inline References + Mark Learned */}
                  <div className="pt-4 border-t border-line/70 flex flex-wrap items-center justify-between gap-3">
                    {resolvedRefs.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-medium text-muted mr-1">Căn cứ:</span>
                        {resolvedRefs.map((item) => (
                          <button
                            key={item.reference.id}
                            type="button"
                            onClick={() => onOpenReference(item.reference.id)}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-parchment-border bg-parchment/75 px-2.5 py-1 text-left text-xs font-medium text-ink hover:bg-parchment hover:text-parchment-ink transition-colors"
                          >
                            {item.isAnswerSource ? (
                              <Lock className="h-3.5 w-3.5 shrink-0 text-warn" aria-hidden="true" />
                            ) : (
                              <FileText
                                className="h-3.5 w-3.5 shrink-0 text-parchment-ink"
                                aria-hidden="true"
                              />
                            )}
                            <span>{item.reference.locator}</span>
                            {item.isAnswerSource && (
                              <span className="text-[11px] font-semibold text-warn">· Đáp án</span>
                            )}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span />
                    )}

                    <button
                      type="button"
                      onClick={() => onToggleReadSection(section.id)}
                      aria-pressed={isRead}
                      className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3.5 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        isRead
                          ? 'border-ok-border bg-ok-soft text-ok hover:bg-ok-soft/80'
                          : 'border-line bg-surface text-ink hover:border-ok-border hover:text-ok'
                      }`}
                    >
                      {isRead ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <Circle className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                      )}
                      <span>{isRead ? 'Đã học phần này' : 'Đánh dấu đã học'}</span>
                    </button>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {/* Guided Next-Step Learning Flow Bar after the 10-part lecture */}
      <section
        aria-label="Lộ trình học tiếp sau khi đọc giáo trình"
        className="rounded-2xl border border-brand/25 bg-gradient-to-br from-surface via-surface to-brand-soft/55 p-5 sm:p-6 space-y-4"
      >
        <div className="space-y-1">
          <div className="text-xs font-semibold text-brand">Bước tiếp theo</div>
          <h3 className="text-lg font-bold text-ink">
            Củng cố kiến thức bằng ví dụ, flashcard và bài tập
          </h3>
          <p className="text-sm text-muted">
            Thử chạy lại số liệu thực tế, lật nhanh bộ flashcard rồi tự kiểm tra để ghi nhớ chắc chắn hơn.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onSelectTab('vi-du')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-sky-border bg-sky-soft/60 px-4 text-sm font-semibold text-sky hover:bg-sky hover:text-white transition-colors"
          >
            <Calculator className="h-4 w-4" aria-hidden="true" />
            <span>Ví dụ tương tác</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('flashcard')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-violet-border bg-violet-soft/60 px-4 text-sm font-semibold text-violet hover:bg-violet hover:text-white transition-colors"
          >
            <Layers className="h-4 w-4" aria-hidden="true" />
            <span>Flashcard ({lesson.flashcards.length})</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('trac-nghiem')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors"
          >
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
            <span>Làm Trắc nghiệm</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('thuc-hanh')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-ok-border bg-ok-soft/60 px-4 text-sm font-semibold text-ok hover:bg-ok hover:text-white transition-colors"
          >
            <span>Làm Thực hành</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
  );
};
