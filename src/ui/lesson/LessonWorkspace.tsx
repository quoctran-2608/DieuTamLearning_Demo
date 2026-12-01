import React from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Calculator,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  FileText,
  GitBranch,
  Layers,
  Lock,
  Network,
  PenLine,
  PlayCircle,
  Sparkles,
} from 'lucide-react';
import type { CourseCatalog, LessonPackage, LessonTabId } from '../../content/types';
import { evaluateLessonGovernance, formatIsoDateVi } from '../../domain/statusGuard';
import { buildLessonQuickSummary } from '../../domain/mindmap';
import type { FlashcardRating } from '../../domain/flashcard';
import type { CompletedQuizAttempt, QuizDraft } from '../../domain/quiz';
import type { CompletedPracticeAttempt, PracticeDraft } from '../../domain/practice';
import {
  applyQuizAttemptFinalization,
  evaluateLessonReviewSummary,
  getTodayLocalDate,
  scheduleMilestonesFromStartDate,
  type ReviewPhase,
} from '../../domain/review';
import type { ActiveDraftLock } from '../../domain/routeGuard';
import type { CorruptRecordEntry, GuidedStudyRecord } from '../../storage/localStore';
import { PilotBanner } from '../PilotBanner';
import { LessonLectureTab } from './LessonLectureTab';
import { LessonVideoTab } from './LessonVideoTab';
import { LessonDiagramTab } from './LessonDiagramTab';
import { LessonExampleTab } from './LessonExampleTab';
import { LessonFlashcardTab } from './LessonFlashcardTab';
import { LessonQuizTab } from './LessonQuizTab';
import { LessonPracticeTab } from './LessonPracticeTab';
import { LessonReviewTab } from './LessonReviewTab';
import { LessonReferencesTab } from './LessonReferencesTab';
import { ReferenceDrawer } from './ReferenceDrawer';
import { LessonMindmap } from './diagram/LessonMindmap';

export const LESSON_TABS: ReadonlyArray<{
  id: LessonTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'bai-giang', label: 'Bài học', icon: BookOpen },
  { id: 'video', label: 'Video', icon: PlayCircle },
  { id: 'so-do', label: 'Sơ đồ', icon: GitBranch },
  { id: 'vi-du', label: 'Ví dụ', icon: Calculator },
  { id: 'flashcard', label: 'Flashcard', icon: Layers },
  { id: 'trac-nghiem', label: 'Trắc nghiệm', icon: ClipboardCheck },
  { id: 'thuc-hanh', label: 'Thực hành', icon: PenLine },
  { id: 'on-tap', label: 'Ôn tập', icon: CalendarClock },
  { id: 'tra-cuu', label: 'Tra cứu', icon: FileText },
];

interface LessonWorkspaceProps {
  catalog: CourseCatalog;
  lesson: LessonPackage;
  activeTab: LessonTabId;
  studyRecord: GuidedStudyRecord;
  corruptEntry: CorruptRecordEntry | null;
  migrationNotes?: string[];
  storageWarning: string | null;
  activeDraftLock: ActiveDraftLock | null;
  preferredQuizPhase: ReviewPhase;
  availableLessonIds: string[];
  onUpdateStudyRecord: (lesson: LessonPackage, nextRecord: GuidedStudyRecord) => void;
  onSelectTab: (tab: LessonTabId) => void;
  onNavigateCourse: () => void;
  onOpenLesson: (lessonId: string) => void;
  onOpenSettings: () => void;
  onLaunchQuizPhase: (lessonId: string, phase: ReviewPhase) => void;
  onReturnToLockedDraft: () => void;
}

export const LessonWorkspace: React.FC<LessonWorkspaceProps> = ({
  catalog,
  lesson,
  activeTab,
  studyRecord,
  corruptEntry,
  migrationNotes = [],
  storageWarning,
  activeDraftLock,
  preferredQuizPhase,
  availableLessonIds,
  onUpdateStudyRecord,
  onSelectTab,
  onNavigateCourse,
  onOpenLesson,
  onOpenSettings,
  onLaunchQuizPhase,
  onReturnToLockedDraft,
}) => {
  const governance = React.useMemo(() => evaluateLessonGovernance(lesson), [lesson]);
  const quickSummary = React.useMemo(() => buildLessonQuickSummary(lesson), [lesson]);
  const tabRefs = React.useRef<Array<HTMLButtonElement | null>>([]);

  const [highlightedRefId, setHighlightedRefId] = React.useState<string | null>(null);
  const [drawerRefId, setDrawerRefId] = React.useState<string | null>(null);
  const [focusedSectionId, setFocusedSectionId] = React.useState<string | null>(null);
  const [lastQuizFinalizeNotice, setLastQuizFinalizeNotice] = React.useState<string | null>(null);

  React.useEffect(() => {
    setHighlightedRefId(null);
    setDrawerRefId(null);
    setFocusedSectionId(null);
    setLastQuizFinalizeNotice(null);
  }, [lesson.id]);

  // Defense-in-depth: never render another tab's help/answers while this lesson has an unsubmitted non-assisted draft
  const isLockedNonAssistedHere = Boolean(
    activeDraftLock && activeDraftLock.lessonId === lesson.id && !activeDraftLock.assisted
  );
  const effectiveTab: LessonTabId = isLockedNonAssistedHere
    ? activeDraftLock!.kind === 'quiz'
      ? 'trac-nghiem'
      : 'thuc-hanh'
    : activeTab;

  const activeQuizInProgress = Boolean(
    studyRecord.activeQuizDraft && !studyRecord.activeQuizDraft.submittedAt
  );
  const activePracticeInProgress = Boolean(
    studyRecord.activePracticeDraft && !studyRecord.activePracticeDraft.submittedAt
  );

  // Hide study outline / video / mindmap / inline reference shortcuts while viewing an unsubmitted attempt screen
  const isShowingActiveAttemptScreen =
    (effectiveTab === 'trac-nghiem' && activeQuizInProgress) ||
    (effectiveTab === 'thuc-hanh' && activePracticeInProgress);

  const reviewSummary = React.useMemo(
    () =>
      evaluateLessonReviewSummary(
        lesson,
        studyRecord.firstStudyLocalDate,
        studyRecord.milestones,
        studyRecord.quizAttempts,
        studyRecord.practiceAttempts
      ),
    [
      lesson,
      studyRecord.firstStudyLocalDate,
      studyRecord.milestones,
      studyRecord.quizAttempts,
      studyRecord.practiceAttempts,
    ]
  );

  const persistRecord = (next: GuidedStudyRecord) => {
    onUpdateStudyRecord(lesson, next);
  };

  const handleToggleReadSection = (sectionId: string) => {
    const exists = studyRecord.readSectionIds.includes(sectionId);
    const readSectionIds = exists
      ? studyRecord.readSectionIds.filter((id) => id !== sectionId)
      : [...studyRecord.readSectionIds, sectionId];
    persistRecord({
      ...studyRecord,
      readSectionIds,
      lastTab: effectiveTab,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleToggleVideoWatched = () => {
    persistRecord({
      ...studyRecord,
      videoMarkedWatched: !studyRecord.videoMarkedWatched,
      lastTab: effectiveTab,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleRateFlashcard = (cardId: string, rating: FlashcardRating) => {
    persistRecord({
      ...studyRecord,
      flashcardRatings: {
        ...studyRecord.flashcardRatings,
        [cardId]: rating,
      },
      lastTab: 'flashcard',
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSkipT0AndStartToday = () => {
    if (studyRecord.firstStudyLocalDate) return;
    const today = getTodayLocalDate();
    const scheduled = scheduleMilestonesFromStartDate(lesson, studyRecord.milestones, today).map(
      (m) => (m.phase === 'T0' ? { ...m, skipped: true } : m)
    );
    persistRecord({
      ...studyRecord,
      firstStudyLocalDate: today,
      milestones: scheduled,
      lastTab: 'on-tap',
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSaveQuizDraft = (draft: QuizDraft | null) => {
    persistRecord({
      ...studyRecord,
      activeQuizDraft: draft,
      lastTab: 'trac-nghiem',
      updatedAt: new Date().toISOString(),
    });
  };

  const handleFinalizeQuizAttempt = (attempt: CompletedQuizAttempt) => {
    const transition = applyQuizAttemptFinalization(
      lesson,
      {
        firstStudyLocalDate: studyRecord.firstStudyLocalDate,
        milestones: studyRecord.milestones,
        quizAttempts: studyRecord.quizAttempts,
      },
      attempt
    );

    setLastQuizFinalizeNotice(transition.notice);

    persistRecord({
      ...studyRecord,
      firstStudyLocalDate: transition.firstStudyLocalDate,
      milestones: transition.milestones,
      activeQuizDraft: null,
      quizAttempts: transition.quizAttempts,
      lastTab: 'trac-nghiem',
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSavePracticeDraft = (draft: PracticeDraft | null) => {
    persistRecord({
      ...studyRecord,
      activePracticeDraft: draft,
      lastTab: 'thuc-hanh',
      updatedAt: new Date().toISOString(),
    });
  };

  const handleFinalizePracticeAttempt = (attempt: CompletedPracticeAttempt) => {
    if (studyRecord.practiceAttempts.some((a) => a.attemptId === attempt.attemptId)) {
      return;
    }
    persistRecord({
      ...studyRecord,
      activePracticeDraft: null,
      practiceAttempts: [...studyRecord.practiceAttempts, attempt],
      lastTab: 'thuc-hanh',
      updatedAt: new Date().toISOString(),
    });
  };

  const handleOpenInlineReference = (refId: string) => {
    if (isShowingActiveAttemptScreen && isLockedNonAssistedHere) {
      onSelectTab('tra-cuu');
      return;
    }
    setDrawerRefId(refId);
  };

  const handleJumpFullReferencesTab = (refId: string) => {
    setHighlightedRefId(refId);
    setDrawerRefId(null);
    onSelectTab('tra-cuu');
  };

  const handleJumpToSection = (sectionId: string) => {
    setFocusedSectionId(sectionId);
    if (effectiveTab !== 'bai-giang') {
      onSelectTab('bai-giang');
    } else if (typeof document !== 'undefined') {
      const el = document.getElementById(`section-${sectionId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  const scrollToAnchor = (anchorId: string) => {
    if (typeof document === 'undefined') return;
    const el = document.getElementById(anchorId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % LESSON_TABS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + LESSON_TABS.length) % LESSON_TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = LESSON_TABS.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      const target = LESSON_TABS[nextIdx];
      onSelectTab(target.id);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  const relatedEntries = React.useMemo(() => {
    return lesson.relatedIds.map((id) => {
      const found = catalog.lessons.find((l) => l.id === id);
      return {
        id,
        title: found ? found.title : id,
        availability: found ? found.availability : 'planned',
        isOpenable: availableLessonIds.includes(id),
      };
    });
  }, [lesson.relatedIds, catalog.lessons, availableLessonIds]);

  const rememberedFlashcards = lesson.flashcards.filter(
    (c) => studyRecord.flashcardRatings[c.id] === 'remembered'
  ).length;

  return (
    <div className="space-y-6">
      {/* Editorial Lesson Header */}
      <header className="space-y-4">
        <nav
          aria-label="Đường dẫn bài học"
          className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm text-muted"
        >
          <button
            type="button"
            onClick={onNavigateCourse}
            className="hover:text-brand underline-offset-2 hover:underline transition-colors"
          >
            {catalog.title}
          </button>
          <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Phần {lesson.module}</span>
          <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="font-semibold text-ink">{lesson.id}</span>
        </nav>

        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <h1 className="font-editorial text-[26px] sm:text-[34px] font-bold leading-[1.2] tracking-tight text-ink">
              {lesson.title}
            </h1>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-[14.5px] text-muted">
              <span className="font-medium text-ink/90">{lesson.scope}</span>
              <span aria-hidden="true">·</span>
              <span>Đối chiếu ngày {formatIsoDateVi(lesson.legalAsOf)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-xs">
                v{lesson.contentVersion} / gói v{lesson.packageVersion}
              </span>
            </div>
          </div>

          {!isShowingActiveAttemptScreen && (
            <button
              type="button"
              onClick={() => onSelectTab('tra-cuu')}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-brand hover:border-brand/40 hover:bg-brand-soft/60 transition-colors whitespace-nowrap shrink-0 self-start"
            >
              <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Tra cứu căn cứ pháp lý</span>
            </button>
          )}
        </div>

        <PilotBanner governance={governance} legalAsOf={lesson.legalAsOf} compact />

        {/* Banner when learner has an assisted active draft while consulting help */}
        {activeDraftLock &&
          activeDraftLock.assisted &&
          !isShowingActiveAttemptScreen && (
            <div className="rounded-2xl border border-brand/35 bg-brand-soft/60 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm">
              <div className="text-ink">
                <strong className="font-semibold">
                  Bạn đang có lượt {activeDraftLock.kind === 'quiz' ? 'Trắc nghiệm' : 'Thực hành'}{' '}
                  ({activeDraftLock.lessonId}) ở trạng thái Có trợ giúp (assisted)
                </strong>
                . Dữ liệu làm bài vẫn được giữ nguyên.
              </div>
              <button
                type="button"
                onClick={onReturnToLockedDraft}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-brand px-4 text-xs sm:text-sm font-semibold text-white hover:bg-brand-hover transition-colors whitespace-nowrap shrink-0"
              >
                <span>Quay lại lượt đang làm</span>
              </button>
            </div>
          )}

        {corruptEntry && (
          <div
            role="alert"
            className="rounded-xl border border-danger-border bg-danger-soft px-4 py-3 text-sm text-danger flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Phát hiện dữ liệu tiến độ cũ bị lỗi toàn vẹn trong trình duyệt. Ứng dụng đang cách ly và chưa ghi đè bản gốc.
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex min-h-[38px] items-center rounded-lg border border-danger/40 bg-surface px-3 text-xs font-semibold text-danger hover:bg-danger hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Kiểm tra / Xuất bản lỗi trong Cài đặt
            </button>
          </div>
        )}

        {storageWarning && (
          <div
            role="alert"
            className="rounded-xl border border-danger-border bg-danger-soft px-4 py-3 text-sm text-danger flex items-start gap-2.5"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{storageWarning}</span>
          </div>
        )}
      </header>

      {/* Lesson Tab Navigation Bar (sticky on tablet/desktop; scrolls cleanly on mobile to respect 15% sticky cap) */}
      <div className="md:sticky md:top-[52px] xl:top-0 z-20 -mx-4 px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 py-2.5 bg-canvas/95 md:backdrop-blur-xs border-y border-line/80">
        <div className="overflow-x-auto no-scrollbar">
          <div
            role="tablist"
            aria-label="Các mục học của bài"
            className="inline-flex items-center gap-1.5"
          >
            {LESSON_TABS.map((tab, idx) => {
              const Icon = tab.icon;
              const isSelected = effectiveTab === tab.id;
              const isActiveLockedTab =
                (tab.id === 'trac-nghiem' && activeQuizInProgress) ||
                (tab.id === 'thuc-hanh' && activePracticeInProgress);
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  id={`tab-${tab.id}`}
                  role="tab"
                  type="button"
                  aria-selected={isSelected}
                  aria-controls={`panel-${tab.id}`}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => onSelectTab(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-brand text-white shadow-xs'
                      : isActiveLockedTab
                      ? 'border border-brand bg-brand-soft text-brand'
                      : 'border border-transparent bg-surface text-ink hover:border-line hover:text-brand'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main 2-column workspace (main max 880px + right panel 272px on >=1280px) */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,880px)_272px] gap-6 items-start">
        <div
          id={`panel-${effectiveTab}`}
          role="tabpanel"
          aria-labelledby={`tab-${effectiveTab}`}
          className="min-w-0"
        >
          {/* PRIMARY LESSON VIEW: Video-First -> Quick Summary -> Interactive Mindmap -> 10-Part E-Textbook Lecture */}
          {effectiveTab === 'bai-giang' && !isShowingActiveAttemptScreen && (
            <div className="space-y-6">
              {/* Quick-Jump Learning Path Strip */}
              <nav
                aria-label="Lối tắt các phần trong bài học"
                className="flex flex-wrap items-center gap-2 text-xs sm:text-sm"
              >
                <span className="font-semibold text-muted mr-1">Đi nhanh tới:</span>
                {lesson.video && (
                  <button
                    type="button"
                    onClick={() => scrollToAnchor('lesson-hero-video')}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-line bg-surface px-3 font-medium text-ink hover:border-brand/40 hover:text-brand transition-colors"
                  >
                    <PlayCircle className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                    <span>Video bài học</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => scrollToAnchor('lesson-quick-summary')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-line bg-surface px-3 font-medium text-ink hover:border-brand/40 hover:text-brand transition-colors"
                >
                  <Sparkles className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                  <span>Tóm tắt nhanh</span>
                </button>
                <button
                  type="button"
                  onClick={() => scrollToAnchor('lesson-mindmap-overview')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-line bg-surface px-3 font-medium text-ink hover:border-brand/40 hover:text-brand transition-colors"
                >
                  <Network className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                  <span>Mindmap</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleJumpToSection('s02')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-line bg-surface px-3 font-medium text-ink hover:border-brand/40 hover:text-brand transition-colors"
                >
                  <span>Mục tiêu</span>
                </button>
                <button
                  type="button"
                  onClick={() => scrollToAnchor('lesson-lecture-start')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-line bg-surface px-3 font-medium text-ink hover:border-brand/40 hover:text-brand transition-colors"
                >
                  <BookOpen className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                  <span>Bài giảng 10 phần</span>
                </button>
              </nav>

              {/* 1. VIDEO-FIRST HERO ENTRY POINT */}
              <LessonVideoTab
                lesson={lesson}
                videoMarkedWatched={studyRecord.videoMarkedWatched}
                onToggleVideoWatched={handleToggleVideoWatched}
                onSelectTab={onSelectTab}
                variant="hero"
              />

              {/* 2. QUICK STUDY SUMMARY STRIP (derived 100% strictly from LessonPackage) */}
              <section
                id="lesson-quick-summary"
                aria-label="Tóm tắt nhanh bài học"
                className="scroll-mt-24 rounded-2xl border border-line bg-surface card-elevated p-5 sm:p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand">
                      <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Bước 2 · Tóm tắt nhanh / Học nhanh</span>
                    </div>
                    <h2 className="text-lg sm:text-xl font-bold text-ink">
                      Cốt lõi cần nắm trong 60 giây
                    </h2>
                  </div>

                  <span className="text-xs font-semibold text-muted">
                    Ôn tập: {quickSummary.reviewIntervalsLabel}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Core Takeaway (verbatim from s10) */}
                  <div className="rounded-xl bg-ok-soft/45 border border-ok-border/80 p-4 space-y-1.5">
                    <div className="text-xs font-bold uppercase tracking-wide text-ok">
                      Chốt cốt lõi
                    </div>
                    <p className="text-sm font-semibold text-ink leading-relaxed">
                      {quickSummary.coreTakeaway ?? lesson.title}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleJumpToSection('s10')}
                      className="inline-flex items-center gap-1 pt-1 text-xs font-semibold text-ok hover:underline"
                    >
                      <span>Xem mục 10</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Decision Filter (derived from lesson.diagram) */}
                  {quickSummary.diagramTitle && (
                    <div className="rounded-xl bg-brand-soft/45 border border-brand/20 p-4 space-y-1.5">
                      <div className="text-xs font-bold uppercase tracking-wide text-brand">
                        Công cụ phân loại
                      </div>
                      <p className="text-sm font-semibold text-ink leading-relaxed">
                        {quickSummary.diagramTitle} ({quickSummary.diagramStepCount} bước kiểm tra lần lượt)
                      </p>
                      <button
                        type="button"
                        onClick={() => onSelectTab('so-do')}
                        className="inline-flex items-center gap-1 pt-1 text-xs font-semibold text-brand hover:underline"
                      >
                        <span>Thử bộ lọc tương tác</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  {/* Worked Example Contrast (computed dynamically from lesson.cases) */}
                  {quickSummary.workedExampleTotalUnpaidLabel &&
                    quickSummary.workedExampleDebtLabel && (
                      <div className="rounded-xl bg-surface-subtle border border-line p-4 space-y-1.5">
                        <div className="text-xs font-bold uppercase tracking-wide text-muted">
                          Ví dụ minh họa
                        </div>
                        <div className="flex items-baseline gap-2 flex-wrap tabular-nums">
                          <span className="text-sm font-semibold text-muted line-through decoration-danger/60">
                            {quickSummary.workedExampleTotalUnpaidLabel}
                          </span>
                          <span aria-hidden="true" className="text-muted">
                            →
                          </span>
                          <span className="text-base font-extrabold text-ok">
                            {quickSummary.workedExampleDebtLabel}
                          </span>
                        </div>
                        <p className="text-xs text-muted">
                          Loại {quickSummary.workedExampleExcludedCount} khoản không qua đủ bộ lọc.
                        </p>
                        <button
                          type="button"
                          onClick={() => onSelectTab('vi-du')}
                          className="inline-flex items-center gap-1 pt-0.5 text-xs font-semibold text-brand hover:underline"
                        >
                          <span>Thử thay đổi số liệu</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                </div>

                {/* Fast Action Row */}
                <div className="pt-3 border-t border-line flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                  <span className="text-muted font-medium">Luyện tập nhanh:</span>
                  <button
                    type="button"
                    onClick={() => onSelectTab('flashcard')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-line bg-surface px-3 font-semibold text-ink hover:border-brand/40 hover:text-brand transition-colors"
                  >
                    <Layers className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                    <span>{quickSummary.flashcardCount} Flashcard</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectTab('trac-nghiem')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-line bg-surface px-3 font-semibold text-ink hover:border-brand/40 hover:text-brand transition-colors"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                    <span>{quickSummary.quizCount} câu Trắc nghiệm</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectTab('thuc-hanh')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-line bg-surface px-3 font-semibold text-ink hover:border-brand/40 hover:text-brand transition-colors"
                  >
                    <PenLine className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                    <span>{quickSummary.practiceCount} bài Thực hành</span>
                  </button>
                </div>
              </section>

              {/* 3. INTERACTIVE LESSON MINDMAP OVERVIEW */}
              <div id="lesson-mindmap-overview" className="scroll-mt-24">
                <LessonMindmap
                  lesson={lesson}
                  onJumpToSection={handleJumpToSection}
                  onSelectTab={onSelectTab}
                  onOpenReference={handleOpenInlineReference}
                  compactHeader
                />
              </div>

              {/* 4. DETAILED 10-PART E-TEXTBOOK LECTURE */}
              <LessonLectureTab
                lesson={lesson}
                readSectionIds={studyRecord.readSectionIds}
                onToggleReadSection={handleToggleReadSection}
                onOpenReference={handleOpenInlineReference}
                onSelectTab={onSelectTab}
                focusedSectionId={focusedSectionId}
              />
            </div>
          )}

          {effectiveTab === 'video' && (
            <LessonVideoTab
              lesson={lesson}
              videoMarkedWatched={studyRecord.videoMarkedWatched}
              onToggleVideoWatched={handleToggleVideoWatched}
              onSelectTab={onSelectTab}
              variant="full"
            />
          )}

          {effectiveTab === 'so-do' && (
            <LessonDiagramTab
              lesson={lesson}
              onOpenReference={handleOpenInlineReference}
              onJumpToSection={handleJumpToSection}
              onSelectTab={onSelectTab}
            />
          )}

          {effectiveTab === 'vi-du' && (
            <LessonExampleTab
              lesson={lesson}
              onOpenReference={handleOpenInlineReference}
            />
          )}

          {effectiveTab === 'flashcard' && (
            <LessonFlashcardTab
              lesson={lesson}
              ratings={studyRecord.flashcardRatings}
              onRateCard={handleRateFlashcard}
              onOpenReference={handleOpenInlineReference}
            />
          )}

          {effectiveTab === 'trac-nghiem' && (
            <LessonQuizTab
              lesson={lesson}
              activeDraft={studyRecord.activeQuizDraft}
              history={studyRecord.quizAttempts}
              firstStudyLocalDate={studyRecord.firstStudyLocalDate}
              milestones={studyRecord.milestones}
              preferredPhase={preferredQuizPhase}
              activeDraftLock={activeDraftLock}
              lastFinalizeNotice={lastQuizFinalizeNotice}
              onSaveDraft={handleSaveQuizDraft}
              onFinalizeAttempt={handleFinalizeQuizAttempt}
              onRequestExitWithHelp={() => onSelectTab('bai-giang')}
              onReturnToLockedDraft={onReturnToLockedDraft}
              onOpenReference={handleOpenInlineReference}
            />
          )}

          {effectiveTab === 'thuc-hanh' && (
            <LessonPracticeTab
              lesson={lesson}
              activeDraft={studyRecord.activePracticeDraft}
              history={studyRecord.practiceAttempts}
              activeDraftLock={activeDraftLock}
              onSaveDraft={handleSavePracticeDraft}
              onFinalizeAttempt={handleFinalizePracticeAttempt}
              onRequestExitWithHelp={() => onSelectTab('bai-giang')}
              onReturnToLockedDraft={onReturnToLockedDraft}
              onOpenReference={handleOpenInlineReference}
            />
          )}

          {effectiveTab === 'on-tap' && (
            <LessonReviewTab
              lesson={lesson}
              studyRecord={studyRecord}
              activeDraftLock={activeDraftLock}
              migrationNotes={migrationNotes}
              onStartQuizForPhase={(phase) => onLaunchQuizPhase(lesson.id, phase)}
              onSkipT0AndStartToday={handleSkipT0AndStartToday}
              onOpenPracticeTab={() => onSelectTab('thuc-hanh')}
              onReturnToLockedDraft={onReturnToLockedDraft}
            />
          )}

          {effectiveTab === 'tra-cuu' && (
            <LessonReferencesTab lesson={lesson} highlightedRefId={highlightedRefId} />
          )}
        </div>

        {/* Right Panel: Học tiếp (hides study hints/outline while inside unsubmitted quiz/practice) */}
        <aside aria-label="Bảng điều hướng học tiếp" className="space-y-5 xl:sticky xl:top-20">
          {isShowingActiveAttemptScreen ? (
            <div className="rounded-2xl border border-brand/30 bg-surface card-elevated p-5 space-y-3">
              <div className="flex items-center gap-2 text-brand font-bold text-base">
                <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Chế độ tự kiểm tra</span>
              </div>
              <p className="text-sm text-muted leading-relaxed">
                Video, Mindmap, mục lục bài giảng và căn cứ đáp án đang được tạm ẩn trên giao diện để bạn tự làm độc lập.
              </p>
              <p className="text-xs text-muted leading-relaxed">
                {activeDraftLock?.assisted
                  ? 'Lượt này đã ghi nhận Có trợ giúp (assisted). Bạn có thể chuyển sang xem tài liệu rồi quay lại tiếp tục bất cứ lúc nào.'
                  : 'Nếu rời sang tài liệu khác trước khi nộp, hệ thống sẽ hỏi xác nhận và ghi nhận lượt này là Có trợ giúp (assisted). Đây là hỗ trợ tự học phía trình duyệt, không tuyên bố bảo mật thi.'}
              </p>
            </div>
          ) : (
            <>
              {/* Guided Study Progress & Primary Action Card */}
              <div className="rounded-2xl border border-line bg-surface card-elevated p-5 space-y-4">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-ink">Tiến độ bài {lesson.id}</h2>
                    <span
                      className={`text-xs font-semibold ${
                        reviewSummary.pilotThresholdMet ? 'text-ok' : 'text-brand'
                      }`}
                    >
                      {reviewSummary.learningStatusLabel}
                    </span>
                  </div>
                  <p className="text-xs text-muted">
                    Tự đánh dấu đọc/xem chỉ để theo dõi cá nhân; ngưỡng đạt căn cứ kết quả tự kiểm &amp; thực hành độc lập.
                  </p>
                </div>

                <dl className="space-y-2 text-xs text-muted pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <dt>Bài giảng đã đọc</dt>
                    <dd className="font-semibold text-ink tabular-nums">
                      {studyRecord.readSectionIds.length}/{lesson.sections.length} phần
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt>Video bài học</dt>
                    <dd
                      className={`font-semibold ${
                        studyRecord.videoMarkedWatched ? 'text-ok' : 'text-ink'
                      }`}
                    >
                      {studyRecord.videoMarkedWatched ? 'Đã đánh dấu xem' : 'Chưa đánh dấu'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt>Flashcard đã nhớ</dt>
                    <dd className="font-semibold text-ink tabular-nums">
                      {rememberedFlashcards}/{lesson.flashcards.length} thẻ
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt>Lượt Trắc nghiệm</dt>
                    <dd className="font-semibold text-ink tabular-nums">
                      {studyRecord.quizAttempts.length} lượt
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt>Lượt Thực hành</dt>
                    <dd className="font-semibold text-ink tabular-nums">
                      {studyRecord.practiceAttempts.length} lượt
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-line">
                    <dt className="font-medium text-ink">Ngưỡng pilot (D0+D1+TH)</dt>
                    <dd
                      className={`font-bold ${
                        reviewSummary.pilotThresholdMet ? 'text-ok' : 'text-muted'
                      }`}
                    >
                      {reviewSummary.pilotThresholdMet ? 'Đạt' : 'Chưa đạt'}
                    </dd>
                  </div>
                </dl>

                <div className="space-y-2 pt-2 border-t border-line">
                  {effectiveTab !== 'trac-nghiem' && (
                    <button
                      type="button"
                      onClick={() => onSelectTab('trac-nghiem')}
                      className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors"
                    >
                      <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                      <span>Bắt đầu Tự kiểm tra</span>
                    </button>
                  )}
                  {effectiveTab !== 'thuc-hanh' && (
                    <button
                      type="button"
                      onClick={() => onSelectTab('thuc-hanh')}
                      className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-line bg-surface-subtle px-4 text-sm font-semibold text-ink hover:border-brand/40 hover:text-brand transition-colors"
                    >
                      <PenLine className="h-4 w-4 text-brand" aria-hidden="true" />
                      <span>Thực hành tình huống</span>
                    </button>
                  )}
                  {effectiveTab !== 'on-tap' && (
                    <button
                      type="button"
                      onClick={() => onSelectTab('on-tap')}
                      className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors"
                    >
                      <CalendarClock className="h-4 w-4 text-brand" aria-hidden="true" />
                      <span>Lịch ôn tập (T0–D30)</span>
                    </button>
                  )}
                </div>
              </div>

              {/* 10-section Outline Card */}
              <div className="rounded-2xl border border-line bg-surface card-elevated p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-ink">
                    Mục lục {lesson.sections.length} phần
                  </h2>
                  <span className="text-xs text-muted tabular-nums">
                    {studyRecord.readSectionIds.length}/{lesson.sections.length}
                  </span>
                </div>
                <ol className="divide-y divide-line/80">
                  {lesson.sections.map((sec, idx) => {
                    const isRead = studyRecord.readSectionIds.includes(sec.id);
                    const num = String(idx + 1).padStart(2, '0');
                    return (
                      <li key={sec.id}>
                        <button
                          type="button"
                          onClick={() => handleJumpToSection(sec.id)}
                          className="flex w-full min-h-[40px] items-center gap-2.5 py-1.5 text-left text-[13.5px] hover:text-brand transition-colors"
                        >
                          <span
                            className={`font-bold tabular-nums shrink-0 ${
                              isRead ? 'text-ok' : 'text-brand'
                            }`}
                          >
                            {num}
                          </span>
                          <span className="flex-1 text-ink hover:text-brand leading-snug">
                            {sec.title}
                          </span>
                          {isRead && (
                            <CheckCircle2
                              className="h-4 w-4 shrink-0 text-ok"
                              aria-label="Đã đánh dấu đọc"
                            />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </>
          )}

          {/* Governance & Related lessons */}
          <div className="rounded-2xl border border-line bg-surface p-5 space-y-4 text-xs">
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-ink">Trạng thái kiểm duyệt</h3>
              <dl className="space-y-1.5 text-muted">
                <div>
                  <dt className="font-semibold text-ink">Pháp lý:</dt>
                  <dd>{governance.legalLabel}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-ink">Học tập:</dt>
                  <dd>{governance.learningLabel}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-ink">Xuất bản:</dt>
                  <dd className="inline-flex items-center gap-1 text-warn font-medium">
                    <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{governance.publicationLabel}</span>
                  </dd>
                </div>
              </dl>
            </div>

            {relatedEntries.length > 0 && !isShowingActiveAttemptScreen && (
              <div className="pt-3 border-t border-line space-y-2">
                <h3 className="text-sm font-bold text-ink">Bài liên quan</h3>
                <ul className="space-y-1.5">
                  {relatedEntries.map((rel) => (
                    <li key={rel.id} className="flex items-start justify-between gap-2">
                      {rel.isOpenable ? (
                        <button
                          type="button"
                          onClick={() => onOpenLesson(rel.id)}
                          className="text-left font-medium text-brand hover:underline"
                        >
                          {rel.id} — {rel.title}
                        </button>
                      ) : (
                        <span className="text-muted">
                          <strong className="font-medium text-ink">{rel.id}</strong> —{' '}
                          {rel.availability === 'draft_source_only'
                            ? 'Chưa đóng gói'
                            : 'Đang chuẩn bị'}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Inline Legal Reference Slide-Over Drawer */}
      <ReferenceDrawer
        lesson={lesson}
        refId={drawerRefId}
        onClose={() => setDrawerRefId(null)}
        onOpenFullReferencesTab={handleJumpFullReferencesTab}
      />
    </div>
  );
};
