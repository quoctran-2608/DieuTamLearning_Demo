import React from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  FileText,
  Lock,
} from 'lucide-react';
import type { LessonPackage } from '../../content/types';
import { resolveLessonReferences } from '../../content/referenceResolver';
import { SafeMarkdown } from '../SafeMarkdown';

interface LessonLectureTabProps {
  lesson: LessonPackage;
  readSectionIds: string[];
  onToggleReadSection: (sectionId: string) => void;
  onOpenReference: (refId: string) => void;
  focusedSectionId: string | null;
}

export const LessonLectureTab: React.FC<LessonLectureTabProps> = ({
  lesson,
  readSectionIds,
  onToggleReadSection,
  onOpenReference,
  focusedSectionId,
}) => {
  const [collapsedIds, setCollapsedIds] = React.useState<Record<string, boolean>>({});
  const [showIntro, setShowIntro] = React.useState<boolean>(true);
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
      {/* Intro / Legal Scope Notice from introMarkdown */}
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-brand">
            <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Thông tin mở đầu &amp; phạm vi đối chiếu</span>
          </div>
          <button
            type="button"
            onClick={() => setShowIntro((v) => !v)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-muted hover:bg-surface-subtle hover:text-ink transition-colors whitespace-nowrap shrink-0"
            aria-expanded={showIntro}
          >
            <span>{showIntro ? 'Thu gọn' : 'Mở rộng'}</span>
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

      {/* Mobile accordion table of contents for 10 sections */}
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
            {lesson.sections.length} phần bài giảng gốc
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

      {/* 10 Sections */}
      <div className="space-y-5">
        {lesson.sections.map((section, idx) => {
          const isCollapsed = Boolean(collapsedIds[section.id]);
          const isRead = readSectionIds.includes(section.id);
          const resolvedRefs = resolveLessonReferences(lesson, section.refs);
          const sectionNumber = String(idx + 1).padStart(2, '0');

          return (
            <article
              key={section.id}
              id={`section-${section.id}`}
              className="scroll-mt-24 rounded-2xl border border-line bg-surface p-5 sm:p-7"
            >
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => toggleSection(section.id)}
                  aria-expanded={!isCollapsed}
                  className="group flex flex-1 min-h-[44px] items-start gap-3 text-left"
                >
                  <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-sm font-bold text-brand tabular-nums">
                    {sectionNumber}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg sm:text-[21px] font-bold leading-snug text-ink group-hover:text-brand transition-colors">
                      {section.title}
                    </h2>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                      <span>Mã phần: {section.id}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{resolvedRefs.length} căn cứ liên kết</span>
                      {isRead && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-ok">Đã đánh dấu đọc</span>
                        </>
                      )}
                    </div>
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
                  <SafeMarkdown content={section.markdown} />

                  {/* Section footer: source references + self-mark read */}
                  <div className="pt-4 border-t border-line flex flex-col gap-4">
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-muted">
                        Căn cứ &amp; tham chiếu của phần này:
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
