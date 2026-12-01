import React from 'react';
import {
  AlertCircle,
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
  PlayCircle,
} from 'lucide-react';
import type { CourseCatalog, LessonPackage, LessonTabId } from '../../content/types';
import { evaluateLessonGovernance, formatIsoDateVi } from '../../domain/statusGuard';
import type { FlashcardRating } from '../../domain/flashcard';
import type { CompletedQuizAttempt, QuizDraft } from '../../domain/quiz';
import type { CompletedPracticeAttempt, PracticeDraft } from '../../domain/practice';
import {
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

export const LESSON_TABS: ReadonlyArray<{
  id: LessonTabId;
  label: string;
}> = [
  { id: 'bai-giang', label: 'Bài giảng' },
  { id: 'video', label: 'Video' },
  { id: 'so-do', label: 'Sơ đồ' },
  { id: 'vi-du', label: 'Ví dụ' },
  { id: 'flashcard', label: 'Flashcard' },
  { id: 'trac-nghiem', label: 'Trắc nghiệm' },
  { id: 'thuc-hanh', label: 'Thực hành' },
  { id: 'on-tap', label: 'Ôn tập' },
  { id: 'tra-cuu', label: 'Tra cứu' },
];

interface LessonWorkspaceProps {
  catalog: CourseCatalog;
  lesson: LessonPackage;
  activeTab: LessonTabId;
  studyRecord: GuidedStudyRecord;
  corruptEntry: CorruptRecordEntry | null;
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
  const tabRefs = React.useRef<Array<HTMLButtonElement | null>>([]);

  const [highlightedRefId, setHighlightedRefId] = React.useState<string | null>(null);
  const [drawerRefId, setDrawerRefId] = React.useState<string | null>(null);
  const [focusedSectionId, setFocusedSectionId] = React.useState<string | null>(null);

  React.useEffect(() => {
    setHighlightedRefId(null);
    setDrawerRefId(null);
    setFocusedSectionId(null);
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

  // Hide study outline / inline reference shortcuts while currently viewing an unsubmitted attempt screen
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
    // Guard against duplicate attemptId
    if (studyRecord.quizAttempts.some((a) => a.attemptId === attempt.attemptId)) {
      return;
    }

    let firstStudyLocalDate = studyRecord.firstStudyLocalDate;
    let milestones = [...studyRecord.milestones];

    // Lock firstStudyLocalDate ONLY on finishing T0 or starting D0 (never on page open)
    if (!firstStudyLocalDate && (attempt.phase === 'T0' || attempt.phase === 'D0')) {
      firstStudyLocalDate = attempt.finalizedLocalDate;
      milestones = scheduleMilestonesFromStartDate(lesson, milestones, firstStudyLocalDate);
      if (attempt.phase === 'D0') {
        milestones = milestones.map((m) => (m.phase === 'T0' ? { ...m, skipped: true } : m));
      }
    } else if (firstStudyLocalDate) {
      milestones = scheduleMilestonesFromStartDate(lesson, milestones, firstStudyLocalDate);
    }

    // Link attemptId ONLY to its exact matching milestone (never reuse one attempt across milestones)
    if (attempt.phase !== 'extra') {
      milestones = milestones.map((m) => {
        if (m.phase !== attempt.phase) return m;
        if (m.attemptIds.includes(attempt.attemptId)) return m;
        return {
          ...m,
          attemptIds: [...m.attemptIds, attempt.attemptId],
          actualDate: attempt.finalizedLocalDate,
        };
      });
    }

    persistRecord({
      ...studyRecord,
      firstStudyLocalDate,
      milestones,
      activeQuizDraft: null,
      quizAttempts: [...studyRecord.quizAttempts, attempt],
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
      // Route through centralized App route guard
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
      {/* Header block */}
      <header className="space-y-4">
        <nav aria-label="Đường dẫn bài học" className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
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
            <h1 className="text-[24px] sm:text-[30px] font-bold leading-tight tracking-tight text-ink">
              {lesson.title}
            </h1>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm sm:text-[15px] text-muted">
              <span>{lesson.scope}</span>
              <span aria-hidden="true">·</span>
              <span>Đối chiếu ngày {formatIsoDateVi(lesson.legalAsOf)}</span>
              <span aria-hidden="true">·</span>
              <span>
                Nội dung v{lesson.contentVersion} / Gói v{lesson.packageVersion}
              </span>
            </div>
          </div>

          {!isShowingActiveAttemptScreen && (
            <button
              type="button"
              onClick={() => onSelectTab('tra-cuu')}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-brand hover:bg-brand-soft/60 transition-colors whitespace-nowrap shrink-0 self-start"
            >
              <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Mở căn cứ pháp lý</span>
            </button>
          )}
        </div>

        <PilotBanner governance={governance} legalAsOf={lesson.legalAsOf} />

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
            className="rounded-xl border border-danger/35 bg-danger-soft px-4 py-3 text-sm text-danger flex flex-wrap items-center justify-between gap-3"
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
            className="rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger flex items-start gap-2.5"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{storageWarning}</span>
          </div>
        )}
      </header>

      {/* 9-tab horizontal bar */}
      <div className="overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0">
        <div
          role="tablist"
          aria-label="Các mục học của bài"
          className="inline-flex sm:flex sm:flex-wrap items-center gap-2 pb-1"
        >
          {LESSON_TABS.map((tab, idx) => {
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
                className={`min-h-[44px] rounded-xl px-4 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'bg-brand text-white'
                    : isActiveLockedTab
                    ? 'border border-brand bg-brand-soft text-brand'
                    : 'border border-line bg-surface text-ink hover:border-brand/40 hover:bg-brand-soft/50'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 2-column workspace (main max 860px + right panel 268px on >=1280px) */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,860px)_268px] gap-6 items-start">
        <div
          id={`panel-${effectiveTab}`}
          role="tabpanel"
          aria-labelledby={`tab-${effectiveTab}`}
          className="min-w-0"
        >
          {effectiveTab === 'bai-giang' && (
            <LessonLectureTab
              lesson={lesson}
              readSectionIds={studyRecord.readSectionIds}
              onToggleReadSection={handleToggleReadSection}
              onOpenReference={handleOpenInlineReference}
              onSelectTab={onSelectTab}
              focusedSectionId={focusedSectionId}
            />
          )}

          {effectiveTab === 'video' && (
            <LessonVideoTab
              lesson={lesson}
              videoMarkedWatched={studyRecord.videoMarkedWatched}
              onToggleVideoWatched={handleToggleVideoWatched}
              onSelectTab={onSelectTab}
            />
          )}

          {effectiveTab === 'so-do' && (
            <LessonDiagramTab
              lesson={lesson}
              onOpenReference={handleOpenInlineReference}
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
              preferredPhase={preferredQuizPhase}
              activeDraftLock={activeDraftLock}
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
        <aside aria-label="Bảng điều hướng học tiếp" className="space-y-5 xl:sticky xl:top-6">
          {isShowingActiveAttemptScreen ? (
            <div className="rounded-2xl border border-brand/30 bg-surface p-5 space-y-3">
              <div className="flex items-center gap-2 text-brand font-bold text-base">
                <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Chế độ tự kiểm tra</span>
              </div>
              <p className="text-sm text-muted leading-relaxed">
                Mục lục bài giảng, ví dụ minh họa và căn cứ đáp án đang được tạm ẩn trên giao diện để bạn tự làm độc lập.
              </p>
              <p className="text-xs text-muted leading-relaxed">
                {activeDraftLock?.assisted
                  ? 'Lượt này đã ghi nhận Có trợ giúp (assisted). Bạn có thể chuyển sang xem tài liệu rồi quay lại tiếp tục bất cứ lúc nào.'
                  : 'Nếu rời sang tài liệu khác trước khi nộp, hệ thống sẽ hỏi xác nhận và ghi nhận lượt này là Có trợ giúp (assisted). Đây là hỗ trợ tự học phía trình duyệt, không tuyên bố bảo mật thi.'}
              </p>
            </div>
          ) : (
            <>
              {/* Guided next step card */}
              <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-bold text-ink">Học tiếp</h2>
                    <span className="text-xs font-semibold text-brand">
                      {reviewSummary.learningStatusLabel}
                    </span>
                  </div>
                  <p className="text-sm text-muted">
                    Đọc giáo trình, xem video, thử ví dụ, luyện flashcard và làm tự kiểm / thực hành.
                  </p>
                </div>

                <div className="space-y-2">
                  {effectiveTab !== 'bai-giang' && (
                    <button
                      type="button"
                      onClick={() => onSelectTab('bai-giang')}
                      className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors"
                    >
                      <BookOpen className="h-4 w-4 text-brand" aria-hidden="true" />
                      <span>Đọc Bài giảng (10 phần)</span>
                    </button>
                  )}
                  {effectiveTab !== 'video' && (
                    <button
                      type="button"
                      onClick={() => onSelectTab('video')}
                      className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors"
                    >
                      <PlayCircle className="h-4 w-4 text-brand" aria-hidden="true" />
                      <span>Mở Video bài học</span>
                    </button>
                  )}
                  {effectiveTab !== 'vi-du' && (
                    <button
                      type="button"
                      onClick={() => onSelectTab('vi-du')}
                      className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors"
                    >
                      <Calculator className="h-4 w-4 text-brand" aria-hidden="true" />
                      <span>Thử Ví dụ tương tác</span>
                    </button>
                  )}
                  {effectiveTab !== 'flashcard' && (
                    <button
                      type="button"
                      onClick={() => onSelectTab('flashcard')}
                      className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors"
                    >
                      <Layers className="h-4 w-4 text-brand" aria-hidden="true" />
                      <span>Luyện Flashcard</span>
                    </button>
                  )}
                  {effectiveTab !== 'so-do' && (
                    <button
                      type="button"
                      onClick={() => onSelectTab('so-do')}
                      className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors"
                    >
                      <GitBranch className="h-4 w-4 text-brand" aria-hidden="true" />
                      <span>Xem Sơ đồ 3 cửa</span>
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
                </div>

                <div className="pt-3 border-t border-line space-y-2 text-xs text-muted">
                  <div className="flex items-center justify-between gap-2">
                    <span>Phần đã đánh dấu đọc</span>
                    <span className="font-semibold text-ink tabular-nums">
                      {studyRecord.readSectionIds.length}/{lesson.sections.length}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Tự đánh dấu video</span>
                    <span className="font-semibold text-ink">
                      {studyRecord.videoMarkedWatched ? 'Đã đánh dấu' : 'Chưa đánh dấu'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Flashcard đã nhớ</span>
                    <span className="font-semibold text-ink tabular-nums">
                      {rememberedFlashcards}/{lesson.flashcards.length}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Lượt Trắc nghiệm</span>
                    <span className="font-semibold text-ink tabular-nums">
                      {studyRecord.quizAttempts.length} lượt
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Lượt Thực hành</span>
                    <span className="font-semibold text-ink tabular-nums">
                      {studyRecord.practiceAttempts.length} lượt
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Ngưỡng pilot (D0+D1+TH)</span>
                    <span
                      className={`font-semibold ${
                        reviewSummary.pilotThresholdMet ? 'text-ok' : 'text-ink'
                      }`}
                    >
                      {reviewSummary.pilotThresholdMet ? 'Đạt' : 'Chưa đạt'}
                    </span>
                  </div>
                </div>
              </div>

              {/* 10-section outline card */}
              <div className="rounded-2xl border border-line bg-surface p-5 space-y-3">
                <h2 className="text-base font-bold text-ink">
                  {lesson.sections.length} phần bài học
                </h2>
                <ol className="divide-y divide-line">
                  {lesson.sections.map((sec, idx) => {
                    const isRead = studyRecord.readSectionIds.includes(sec.id);
                    const num = String(idx + 1).padStart(2, '0');
                    return (
                      <li key={sec.id}>
                        <button
                          type="button"
                          onClick={() => handleJumpToSection(sec.id)}
                          className="flex w-full min-h-[42px] items-center gap-2.5 py-2 text-left text-sm hover:text-brand transition-colors"
                        >
                          <span className="font-bold text-brand tabular-nums shrink-0">{num}</span>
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
