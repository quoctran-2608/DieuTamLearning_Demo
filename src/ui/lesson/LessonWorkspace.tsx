import React from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Calculator,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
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
  iconColorClass: string;
  activeBgClass: string;
}> = [
  {
    id: 'bai-giang',
    label: 'Bài học',
    icon: BookOpen,
    iconColorClass: 'text-brand',
    activeBgClass: 'bg-brand text-white',
  },
  {
    id: 'video',
    label: 'Video',
    icon: PlayCircle,
    iconColorClass: 'text-indigo',
    activeBgClass: 'bg-indigo text-white',
  },
  {
    id: 'so-do',
    label: 'Sơ đồ',
    icon: GitBranch,
    iconColorClass: 'text-violet',
    activeBgClass: 'bg-violet text-white',
  },
  {
    id: 'vi-du',
    label: 'Ví dụ',
    icon: Calculator,
    iconColorClass: 'text-sky',
    activeBgClass: 'bg-sky text-white',
  },
  {
    id: 'flashcard',
    label: 'Flashcard',
    icon: Layers,
    iconColorClass: 'text-violet',
    activeBgClass: 'bg-violet text-white',
  },
  {
    id: 'trac-nghiem',
    label: 'Trắc nghiệm',
    icon: ClipboardCheck,
    iconColorClass: 'text-brand',
    activeBgClass: 'bg-brand text-white',
  },
  {
    id: 'thuc-hanh',
    label: 'Thực hành',
    icon: PenLine,
    iconColorClass: 'text-ok',
    activeBgClass: 'bg-ok text-white',
  },
  {
    id: 'on-tap',
    label: 'Ôn tập',
    icon: CalendarClock,
    iconColorClass: 'text-teal',
    activeBgClass: 'bg-teal text-white',
  },
  {
    id: 'tra-cuu',
    label: 'Tra cứu',
    icon: FileText,
    iconColorClass: 'text-parchment-ink',
    activeBgClass: 'bg-parchment-ink text-white',
  },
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

  const readPct =
    lesson.sections.length > 0
      ? Math.round((studyRecord.readSectionIds.length / lesson.sections.length) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Clean Student-First Lesson Header */}
      <header className="space-y-3.5">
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
          <div className="space-y-1.5 min-w-0">
            <h1 className="font-editorial text-[26px] sm:text-[34px] font-bold leading-[1.2] tracking-tight text-ink">
              {lesson.title}
            </h1>
            <p className="text-xs sm:text-[14.5px] text-muted">
              <span className="font-medium text-ink/90">{lesson.scope}</span>
              <span aria-hidden="true"> · </span>
              <span>Đối chiếu ngày {formatIsoDateVi(lesson.legalAsOf)}</span>
            </p>
          </div>

          {!isShowingActiveAttemptScreen && (
            <button
              type="button"
              onClick={() => onSelectTab('tra-cuu')}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-parchment-border bg-parchment/80 px-4 text-sm font-semibold text-parchment-ink hover:bg-parchment transition-colors whitespace-nowrap shrink-0 self-start"
            >
              <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Tài liệu &amp; Căn cứ</span>
            </button>
          )}
        </div>

        {/* Calm collapsible internal pilot disclosure */}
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
              Kiểm tra trong Cài đặt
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

      {/* Purposefully Color-Accented Lesson Tab Navigation Bar */}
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
                      ? `${tab.activeBgClass} shadow-xs`
                      : isActiveLockedTab
                      ? 'border border-brand bg-brand-soft text-brand'
                      : 'border border-transparent bg-surface text-ink hover:border-line hover:bg-surface-subtle'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${isSelected ? 'text-white' : tab.iconColorClass}`}
                    aria-hidden="true"
                  />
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
          {/* PRIMARY LESSON VIEW: Video-First -> Quick Summary (Warm Teal) -> Visual Radial Mindmap -> 10-Part Lecture */}
          {effectiveTab === 'bai-giang' && !isShowingActiveAttemptScreen && (
            <div className="space-y-6">
              {/* Minimal Quick-Jump Strip */}
              <nav
                aria-label="Đi nhanh trong bài học"
                className="flex flex-wrap items-center gap-2 text-xs sm:text-sm"
              >
                <span className="font-medium text-muted mr-0.5">Chuyển nhanh:</span>
                {lesson.video && (
                  <button
                    type="button"
                    onClick={() => scrollToAnchor('lesson-hero-video')}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-line bg-surface px-3 font-medium text-ink hover:border-indigo-border hover:text-indigo transition-colors"
                  >
                    <PlayCircle className="h-3.5 w-3.5 text-indigo" aria-hidden="true" />
                    <span>Video</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => scrollToAnchor('lesson-quick-summary')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-line bg-surface px-3 font-medium text-ink hover:border-teal-border hover:text-teal transition-colors"
                >
                  <Sparkles className="h-3.5 w-3.5 text-teal" aria-hidden="true" />
                  <span>Tóm tắt nhanh</span>
                </button>
                <button
                  type="button"
                  onClick={() => scrollToAnchor('lesson-mindmap-overview')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-line bg-surface px-3 font-medium text-ink hover:border-violet-border hover:text-violet transition-colors"
                >
                  <Network className="h-3.5 w-3.5 text-violet" aria-hidden="true" />
                  <span>Mindmap</span>
                </button>
                <button
                  type="button"
                  onClick={() => scrollToAnchor('lesson-lecture-start')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-line bg-surface px-3 font-medium text-ink hover:border-brand/40 hover:text-brand transition-colors"
                >
                  <BookOpen className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                  <span>Bài giảng</span>
                </button>
              </nav>

              {/* 1. AUTHENTIC VIDEO-FIRST HERO */}
              <LessonVideoTab
                lesson={lesson}
                videoMarkedWatched={studyRecord.videoMarkedWatched}
                onToggleVideoWatched={handleToggleVideoWatched}
                onSelectTab={onSelectTab}
                variant="hero"
              />

              {/* 2. WARM TEAL QUICK SUMMARY (100% derived from LessonPackage) */}
              <section
                id="lesson-quick-summary"
                aria-label="Tóm tắt nhanh bài học"
                className="scroll-mt-24 rounded-2xl border border-teal-border bg-gradient-to-br from-surface via-surface to-teal-soft/55 card-elevated p-5 sm:p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal">
                      <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Tóm tắt nhanh</span>
                    </div>
                    <h2 className="text-lg sm:text-xl font-bold text-ink">
                      Nắm nhanh ý chính trong 60 giây
                    </h2>
                  </div>

                  <span className="text-xs font-medium text-teal">
                    Lịch ôn: {quickSummary.reviewIntervalsLabel}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  {/* Core Takeaway (Emerald) */}
                  <div className="rounded-xl bg-ok-soft/55 border border-ok-border/80 p-4 space-y-1.5">
                    <div className="text-xs font-bold text-ok">Cốt lõi cần nhớ</div>
                    <p className="text-sm font-semibold text-ink leading-relaxed">
                      {quickSummary.coreTakeaway ?? lesson.title}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleJumpToSection('s10')}
                      className="inline-flex items-center gap-1 pt-1 text-xs font-semibold text-ok hover:underline"
                    >
                      <span>Đọc phần chốt</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Decision Filter (Teal) */}
                  {quickSummary.diagramTitle && (
                    <div className="rounded-xl bg-teal-soft/55 border border-teal-border/80 p-4 space-y-1.5">
                      <div className="text-xs font-bold text-teal">Cách phân loại nhanh</div>
                      <p className="text-sm font-semibold text-ink leading-relaxed">
                        {quickSummary.diagramTitle} ({quickSummary.diagramStepCount} bước kiểm tra lần lượt)
                      </p>
                      <button
                        type="button"
                        onClick={() => onSelectTab('so-do')}
                        className="inline-flex items-center gap-1 pt-1 text-xs font-semibold text-teal hover:underline"
                      >
                        <span>Mở sơ đồ tương tác</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  {/* Worked Example Contrast (Sky Blue) */}
                  {quickSummary.workedExampleTotalUnpaidLabel &&
                    quickSummary.workedExampleDebtLabel && (
                      <div className="rounded-xl bg-sky-soft/60 border border-sky-border/80 p-4 space-y-1.5">
                        <div className="text-xs font-bold text-sky">Ví dụ số liệu</div>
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
                          Loại {quickSummary.workedExampleExcludedCount} khoản chưa đủ điều kiện.
                        </p>
                        <button
                          type="button"
                          onClick={() => onSelectTab('vi-du')}
                          className="inline-flex items-center gap-1 pt-0.5 text-xs font-semibold text-sky hover:underline"
                        >
                          <span>Thử thay đổi số liệu</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                </div>

                {/* Color-Accented Quick Practice Row */}
                <div className="pt-3 border-t border-teal-border/60 flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                  <span className="text-muted font-medium">Luyện tập ngay:</span>
                  <button
                    type="button"
                    onClick={() => onSelectTab('flashcard')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-violet-border/80 bg-surface px-3 font-semibold text-ink hover:bg-violet-soft/60 hover:text-violet transition-colors"
                  >
                    <Layers className="h-3.5 w-3.5 text-violet" aria-hidden="true" />
                    <span>{quickSummary.flashcardCount} Flashcard</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectTab('trac-nghiem')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-brand/25 bg-surface px-3 font-semibold text-ink hover:bg-brand-soft/70 hover:text-brand transition-colors"
                  >
                    <ClipboardCheck className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                    <span>{quickSummary.quizCount} câu Trắc nghiệm</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectTab('thuc-hanh')}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-ok-border/80 bg-surface px-3 font-semibold text-ink hover:bg-ok-soft/70 hover:text-ok transition-colors"
                  >
                    <PenLine className="h-3.5 w-3.5 text-ok" aria-hidden="true" />
                    <span>{quickSummary.practiceCount} bài Thực hành</span>
                  </button>
                </div>
              </section>

              {/* 3. TRUE VISUAL RADIAL MINDMAP OVERVIEW */}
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

        {/* Simplified Right Sidebar (hides study hints/outline while inside unsubmitted quiz/practice) */}
        <aside aria-label="Bảng điều hướng học tiếp" className="space-y-4 xl:sticky xl:top-20">
          {isShowingActiveAttemptScreen ? (
            <div className="rounded-2xl border border-brand/30 bg-surface card-elevated p-5 space-y-3">
              <div className="flex items-center gap-2 text-brand font-bold text-base">
                <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Đang tự kiểm tra</span>
              </div>
              <p className="text-sm text-muted leading-relaxed">
                Video, Mindmap, mục lục bài giảng và căn cứ đáp án đang được tạm ẩn để bạn tự làm độc lập.
              </p>
              <p className="text-xs text-muted leading-relaxed">
                {activeDraftLock?.assisted
                  ? 'Lượt này đã ghi nhận Có trợ giúp (assisted). Bạn có thể xem lại tài liệu rồi quay lại tiếp tục.'
                  : 'Nếu chuyển sang xem tài liệu trước khi nộp, hệ thống sẽ hỏi xác nhận và ghi nhận lượt này là Có trợ giúp (assisted).'}
              </p>
            </div>
          ) : (
            <>
              {/* Card 1: Clean Study Progress & One Clear Next Action */}
              <div className="rounded-2xl border border-line bg-surface card-elevated p-5 space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-ink">Tiến độ học</h2>
                    <span
                      className={`text-xs font-semibold ${
                        reviewSummary.pilotThresholdMet ? 'text-ok' : 'text-brand'
                      }`}
                    >
                      {reviewSummary.learningStatusLabel}
                    </span>
                  </div>

                  {/* Visual Reading Progress Bar */}
                  <div
                    className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle"
                    role="progressbar"
                    aria-valuenow={studyRecord.readSectionIds.length}
                    aria-valuemin={0}
                    aria-valuemax={lesson.sections.length}
                    aria-label="Tiến độ đọc bài giảng"
                  >
                    <div
                      className="h-full rounded-full bg-ok transition-all duration-300"
                      style={{ width: `${readPct}%` }}
                    />
                  </div>
                </div>

                <dl className="space-y-2 text-xs text-muted">
                  <div className="flex items-center justify-between gap-2">
                    <dt>Bài giảng đã học</dt>
                    <dd className="font-semibold text-ink tabular-nums">
                      {studyRecord.readSectionIds.length}/{lesson.sections.length} phần
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt>Video bài học</dt>
                    <dd
                      className={`font-semibold ${
                        studyRecord.videoMarkedWatched ? 'text-ok' : 'text-muted'
                      }`}
                    >
                      {studyRecord.videoMarkedWatched ? 'Đã xem' : 'Chưa xem'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt>Flashcard đã nhớ</dt>
                    <dd className="font-semibold text-ink tabular-nums">
                      {rememberedFlashcards}/{lesson.flashcards.length} thẻ
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt>Tự kiểm &amp; Thực hành</dt>
                    <dd className="font-semibold text-ink tabular-nums">
                      {studyRecord.quizAttempts.length} · {studyRecord.practiceAttempts.length} lượt
                    </dd>
                  </div>
                </dl>

                <div className="space-y-2 pt-3 border-t border-line">
                  {effectiveTab !== 'trac-nghiem' && (
                    <button
                      type="button"
                      onClick={() => onSelectTab('trac-nghiem')}
                      className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors"
                    >
                      <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                      <span>Làm bài Trắc nghiệm</span>
                    </button>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    {effectiveTab !== 'thuc-hanh' && (
                      <button
                        type="button"
                        onClick={() => onSelectTab('thuc-hanh')}
                        className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-ok-border/80 bg-ok-soft/45 px-2.5 text-xs font-semibold text-ok hover:bg-ok hover:text-white transition-colors"
                      >
                        <PenLine className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Thực hành</span>
                      </button>
                    )}
                    {effectiveTab !== 'on-tap' && (
                      <button
                        type="button"
                        onClick={() => onSelectTab('on-tap')}
                        className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-teal-border/80 bg-teal-soft/45 px-2.5 text-xs font-semibold text-teal hover:bg-teal hover:text-white transition-colors"
                      >
                        <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Lịch ôn tập</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Card 2: Clean 10-Section Outline */}
              <div className="rounded-2xl border border-line bg-surface card-elevated p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-ink">
                    Mục lục bài học
                  </h2>
                  <span className="text-xs text-muted tabular-nums">
                    {studyRecord.readSectionIds.length}/{lesson.sections.length}
                  </span>
                </div>
                <ol className="divide-y divide-line/70">
                  {lesson.sections.map((sec, idx) => {
                    const isRead = studyRecord.readSectionIds.includes(sec.id);
                    const num = String(idx + 1).padStart(2, '0');
                    return (
                      <li key={sec.id}>
                        <button
                          type="button"
                          onClick={() => handleJumpToSection(sec.id)}
                          className="flex w-full min-h-[38px] items-center gap-2.5 py-1.5 text-left text-[13px] hover:text-brand transition-colors"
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
                              aria-label="Đã học"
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

          {/* Quiet Collapsible Disclosure for Governance, Package Version & Related Lessons */}
          <details className="group rounded-2xl border border-line bg-surface px-4 py-3.5 text-xs">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-semibold text-muted hover:text-ink select-none">
              <span>Kiểm duyệt &amp; Bài liên quan</span>
              <ChevronDown
                className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>

            <div className="mt-3.5 pt-3 border-t border-line space-y-3.5">
              <dl className="space-y-1.5 text-muted">
                <div>
                  <dt className="font-semibold text-ink">Pháp lý:</dt>
                  <dd>{governance.legalLabel}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-ink">Học liệu:</dt>
                  <dd>{governance.learningLabel}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-ink">Xuất bản:</dt>
                  <dd className="inline-flex items-center gap-1 text-warn font-medium">
                    <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{governance.publicationLabel}</span>
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-ink">Phiên bản:</dt>
                  <dd className="font-mono text-[11px]">
                    Nội dung v{lesson.contentVersion} · Gói v{lesson.packageVersion}
                  </dd>
                </div>
              </dl>

              {relatedEntries.length > 0 && !isShowingActiveAttemptScreen && (
                <div className="pt-3 border-t border-line space-y-2">
                  <h3 className="font-semibold text-ink">Bài học liên quan</h3>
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
                              ? 'Đang biên tập'
                              : 'Sắp mở'}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </details>
        </aside>
      </div>

      {/* Publication-Grade Reference Slide-Over Drawer */}
      <ReferenceDrawer
        lesson={lesson}
        refId={drawerRefId}
        onClose={() => setDrawerRefId(null)}
        onOpenFullReferencesTab={handleJumpFullReferencesTab}
      />
    </div>
  );
};
