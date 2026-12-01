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
  containerClass: string;
  bodySurfaceClass: string;
  badgeClass: string;
  icon: React.ComponentType<{ className?: string }>;
  companionAction?: {
    tab: LessonTabId;
    label: string;
    secondaryTab?: LessonTabId;
    secondaryLabel?: string;
  };
}

/**
 * Purely structural/pedagogical presentation mapping by standard 10-section slot IDs (s01..s10).
 * Never hardcodes legal content or invents prose; falls back cleanly for any custom section ID.
 */
function getSectionPresentation(sectionId: string): SectionRoleStyle {
  switch (sectionId) {
    case 's01':
      return {
        kicker: 'Tình huống mở đầu',
        containerClass: 'border-line bg-surface',
        bodySurfaceClass: 'rounded-xl border border-brand/20 bg-brand-soft/35 p-4 sm:p-5',
        badgeClass: 'bg-brand text-white',
        icon: Lightbulb,
      };
    case 's02':
      return {
        kicker: 'Mục tiêu cần nắm vững',
        containerClass: 'border-line bg-surface',
        bodySurfaceClass: 'rounded-xl border border-ok/25 bg-ok-soft/45 p-4 sm:p-5',
        badgeClass: 'bg-ok text-white',
        icon: Target,
      };
    case 's03':
      return {
        kicker: 'Nền tảng văn bản pháp luật',
        containerClass: 'border-line bg-surface',
        bodySurfaceClass: 'rounded-xl border border-line bg-surface-subtle p-4 sm:p-5',
        badgeClass: 'bg-brand-soft text-brand',
        icon: Scale,
        companionAction: {
          tab: 'tra-cuu',
          label: 'Mở kho Tra cứu căn cứ',
        },
      };
    case 's04':
      return {
        kicker: 'Kiến thức trọng tâm & bảng so sánh',
        containerClass: 'border-line bg-surface',
        bodySurfaceClass: '',
        badgeClass: 'bg-brand-soft text-brand',
        icon: BookOpen,
      };
    case 's05':
      return {
        kicker: 'Khung hình dung & tư duy hệ thống',
        containerClass: 'border-line bg-surface',
        bodySurfaceClass: '',
        badgeClass: 'bg-brand-soft text-brand',
        icon: GitBranch,
        companionAction: {
          tab: 'so-do',
          label: 'Thử Sơ đồ 3 cửa tương tác',
        },
      };
    case 's06':
      return {
        kicker: 'Khung ví dụ minh họa có số liệu',
        containerClass: 'border-line bg-surface',
        bodySurfaceClass: 'rounded-xl border border-brand/20 bg-surface-subtle p-4 sm:p-5',
        badgeClass: 'bg-brand text-white',
        icon: Calculator,
        companionAction: {
          tab: 'vi-du',
          label: 'Thực nghiệm số liệu ở tab Ví dụ',
        },
      };
    case 's07':
      return {
        kicker: 'Cảnh báo sai lầm thường gặp',
        containerClass: 'border-warn-border bg-warn-soft/35',
        bodySurfaceClass: 'rounded-xl border border-warn-border bg-surface p-4 sm:p-5',
        badgeClass: 'bg-warn text-white',
        icon: AlertTriangle,
      };
    case 's08':
      return {
        kicker: 'Tình huống tự vận dụng',
        containerClass: 'border-line bg-surface',
        bodySurfaceClass: 'rounded-xl border border-brand/20 bg-brand-soft/30 p-4 sm:p-5',
        badgeClass: 'bg-brand text-white',
        icon: ClipboardCheck,
        companionAction: {
          tab: 'thuc-hanh',
          label: 'Làm bài tập tại tab Thực hành',
        },
      };
    case 's09':
      return {
        kicker: 'Tự kiểm tra & ghi nhớ nhanh',
        containerClass: 'border-line bg-surface',
        bodySurfaceClass: 'rounded-xl border border-line bg-surface-subtle p-4 sm:p-5',
        badgeClass: 'bg-brand-soft text-brand',
        icon: Layers,
        companionAction: {
          tab: 'trac-nghiem',
          label: 'Mở phiên Trắc nghiệm',
          secondaryTab: 'flashcard',
          secondaryLabel: 'Luyện Flashcard',
        },
      };
    case 's10':
      return {
        kicker: 'Khung ghi nhớ cốt lõi',
        containerClass: 'border-ok/35 bg-ok-soft/35',
        bodySurfaceClass: 'rounded-xl border border-ok/25 bg-surface p-4 sm:p-5',
        badgeClass: 'bg-ok text-white',
        icon: BookmarkCheck,
      };
    default:
      return {
        kicker: 'Nội dung bài học',
        containerClass: 'border-line bg-surface',
        bodySurfaceClass: '',
        badgeClass: 'bg-brand-soft text-brand',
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

  return (
    <div className="space-y-6">
      {/* Intro / Legal Scope Notice from introMarkdown (compact expandable textbook frontmatter) */}
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-brand">
              <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Hồ sơ nguồn &amp; ghi chú phạm vi đối chiếu</span>
            </div>
            {!showIntro && (
              <p className="text-xs sm:text-sm text-muted">
                Nguồn chính, văn bản hợp nhất đối chiếu bổ sung và giới hạn phạm vi bài học (bấm mở để đọc nguyên văn).
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowIntro((v) => !v)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-surface-subtle px-3.5 text-sm font-medium text-ink hover:bg-brand-soft/60 hover:text-brand transition-colors whitespace-nowrap shrink-0"
            aria-expanded={showIntro}
          >
            <span>{showIntro ? 'Thu gọn ghi chú' : 'Xem ghi chú nguồn'}</span>
            {showIntro ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
        {showIntro && (
          <div className="mt-4 pt-4 border-t border-line">
            <SafeMarkdown content={lesson.introMarkdown} />
          </div>
        )}
      </section>

      {/* Mobile & Tablet accordion table of contents for 10 sections */}
      <div className="xl:hidden rounded-2xl border border-line bg-surface overflow-hidden">
        <button
          type="button"
          onClick={() => setMobileTocOpen((v) => !v)}
          className="flex w-full min-h-[48px] items-center justify-between px-5 py-3.5 text-left font-semibold text-ink hover:bg-surface-subtle transition-colors"
          aria-expanded={mobileTocOpen}
        >
          <span>Mục lục {lesson.sections.length} phần bài học</span>
          <span className="inline-flex items-center gap-2 text-sm font-medium text-muted tabular-nums">
            <span>
              Đã đọc {readSectionIds.length}/{lesson.sections.length}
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
                  <span className="font-semibold text-brand tabular-nums shrink-0">{num}</span>
                  <span className="text-ink truncate flex-1">{sec.title}</span>
                  {isRead && (
                    <CheckCircle2 className="h-4 w-4 text-ok shrink-0" aria-label="Đã đọc" />
                  )}
                </button>
              );
            })}
          </nav>
        )}
      </div>

      {/* Controls bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-muted">
          <span className="font-semibold text-ink tabular-nums">
            Giáo trình {lesson.sections.length} phần
          </span>
          <span aria-hidden="true"> · </span>
          <span className="tabular-nums">
            Đã đánh dấu đọc: {readSectionIds.length}/{lesson.sections.length}
          </span>
          <span className="block sm:inline text-xs text-muted">
            {' '}
            (tự theo dõi cá nhân, không tính đạt)
          </span>
        </div>

        <button
          type="button"
          onClick={toggleAllSections}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-medium text-ink hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0"
        >
          {allCollapsed ? 'Mở rộng tất cả' : 'Thu gọn tất cả'}
        </button>
      </div>

      {/* 10 E-Textbook Sections */}
      <div className="space-y-6">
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
              className={`scroll-mt-24 rounded-2xl border p-5 sm:p-7 ${role.containerClass}`}
            >
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => toggleSection(section.id)}
                  aria-expanded={!isCollapsed}
                  className="group flex flex-1 min-h-[44px] items-start gap-3.5 text-left"
                >
                  <span
                    className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold tabular-nums ${role.badgeClass}`}
                  >
                    {sectionNumber}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-muted">
                      <RoleIcon className="h-3.5 w-3.5 shrink-0 text-brand" aria-hidden="true" />
                      <span>{role.kicker}</span>
                      {isRead && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-ok">Đã đánh dấu đọc</span>
                        </>
                      )}
                    </div>
                    <h2 className="text-lg sm:text-[22px] font-bold leading-snug text-ink group-hover:text-brand transition-colors">
                      {section.title}
                    </h2>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => toggleSection(section.id)}
                  aria-label={isCollapsed ? `Mở phần ${section.title}` : `Thu gọn phần ${section.title}`}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-surface-subtle hover:text-ink transition-colors"
                >
                  {isCollapsed ? (
                    <ChevronDown className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <ChevronUp className="h-5 w-5" aria-hidden="true" />
                  )}
                </button>
              </div>

              {!isCollapsed && (
                <div className="mt-5 space-y-5">
                  <div className={role.bodySurfaceClass}>
                    <SafeMarkdown content={section.markdown} />
                  </div>

                  {/* Direct companion interactive action where applicable */}
                  {role.companionAction && (
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => onSelectTab(role.companionAction!.tab)}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>{role.companionAction.label}</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                      {role.companionAction.secondaryTab && role.companionAction.secondaryLabel && (
                        <button
                          type="button"
                          onClick={() => onSelectTab(role.companionAction!.secondaryTab!)}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0"
                        >
                          <span>{role.companionAction.secondaryLabel}</span>
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  )}

                  {/* Section footer: inline legal references + self-mark read */}
                  <div className="pt-4 border-t border-line flex flex-col gap-4">
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-muted">
                        Căn cứ pháp lý &amp; nguồn đối chiếu của phần này (bấm để đọc nhanh bản lưu):
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {resolvedRefs.map((item) => (
                          <button
                            key={item.reference.id}
                            type="button"
                            onClick={() => onOpenReference(item.reference.id)}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line bg-surface-subtle px-3 py-1.5 text-left text-xs sm:text-[13px] font-medium text-ink hover:border-brand/50 hover:bg-brand-soft/60 hover:text-brand transition-colors"
                          >
                            {item.isAnswerSource ? (
                              <Lock className="h-3.5 w-3.5 shrink-0 text-warn" aria-hidden="true" />
                            ) : (
                              <FileText className="h-3.5 w-3.5 shrink-0 text-brand" aria-hidden="true" />
                            )}
                            <span>{item.reference.locator}</span>
                            <span className="text-muted font-normal">
                              ({item.isAnswerSource ? 'Nguồn đáp án — ẩn mặc định' : item.kindLabel})
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onToggleReadSection(section.id)}
                        aria-pressed={isRead}
                        className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                          isRead
                            ? 'border-ok/30 bg-ok-soft text-ok hover:bg-ok-soft/80'
                            : 'border-line bg-surface text-ink hover:bg-surface-subtle'
                        }`}
                      >
                        {isRead ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        ) : (
                          <Circle className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                        )}
                        <span>{isRead ? 'Đã đánh dấu đã đọc' : 'Đánh dấu đã đọc phần này'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
};
