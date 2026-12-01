import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  Calculator,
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
  loadGuidedStudyRecord,
  saveGuidedStudyRecord,
  type GuidedStudyRecord,
} from '../../storage/localStore';
import { PilotBanner } from '../PilotBanner';
import { LessonLectureTab } from './LessonLectureTab';
import { LessonVideoTab } from './LessonVideoTab';
import { LessonDiagramTab } from './LessonDiagramTab';
import { LessonExampleTab } from './LessonExampleTab';
import { LessonFlashcardTab } from './LessonFlashcardTab';
import { LessonQuizTab } from './LessonQuizTab';
import { LessonPracticeTab } from './LessonPracticeTab';
import { LessonReferencesTab } from './LessonReferencesTab';
import { LessonDeferredTab } from './LessonDeferredTab';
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

export interface ActiveAttemptSignal {
  kind: 'quiz' | 'practice';
  lessonId: string;
}

interface LessonWorkspaceProps {
  catalog: CourseCatalog;
  lesson: LessonPackage;
  activeTab: LessonTabId;
  availableLessonIds: string[];
  onSelectTab: (tab: LessonTabId) => void;
  onNavigateCourse: () => void;
  onOpenLesson: (lessonId: string) => void;
  onActiveAttemptChange: (signal: ActiveAttemptSignal | null) => void;
  externalExitRequestCounter: number;
  onExternalExitConfirmed: () => void;
  onExternalExitCancelled: () => void;
}

export const LessonWorkspace: React.FC<LessonWorkspaceProps> = ({
  catalog,
  lesson,
  activeTab,
  availableLessonIds,
  onSelectTab,
  onNavigateCourse,
  onOpenLesson,
  onActiveAttemptChange,
  externalExitRequestCounter,
  onExternalExitConfirmed,
  onExternalExitCancelled,
}) => {
  const governance = React.useMemo(() => evaluateLessonGovernance(lesson), [lesson]);
  const tabRefs = React.useRef<Array<HTMLButtonElement | null>>([]);

  const [studyRecord, setStudyRecord] = React.useState<GuidedStudyRecord>(
    () => loadGuidedStudyRecord(lesson).record
  );
  const [storageWarning, setStorageWarning] = React.useState<string | null>(
    () => loadGuidedStudyRecord(lesson).errorMessage
  );
  const [highlightedRefId, setHighlightedRefId] = React.useState<string | null>(null);
  const [drawerRefId, setDrawerRefId] = React.useState<string | null>(null);
  const [focusedSectionId, setFocusedSectionId] = React.useState<string | null>(null);

  // Pending navigation action when an unsubmitted attempt is active
  const [pendingAssistAction, setPendingAssistAction] = React.useState<
    | { type: 'tab'; tab: LessonTabId }
    | { type: 'section'; sectionId: string }
    | { type: 'course' }
    | { type: 'lesson'; lessonId: string }
    | { type: 'external' }
    | null
  >(null);

  React.useEffect(() => {
    const loaded = loadGuidedStudyRecord(lesson);
    setStudyRecord(loaded.record);
    setStorageWarning(loaded.errorMessage);
    setHighlightedRefId(null);
    setDrawerRefId(null);
    setFocusedSectionId(null);
    setPendingAssistAction(null);
  }, [lesson]);

  const activeQuizInProgress = Boolean(
    studyRecord.activeQuizDraft && !studyRecord.activeQuizDraft.submittedAt
  );
  const activePracticeInProgress = Boolean(
    studyRecord.activePracticeDraft && !studyRecord.activePracticeDraft.submittedAt
  );

  const activeAttemptKind: 'quiz' | 'practice' | null =
    activeTab === 'trac-nghiem' && activeQuizInProgress
      ? 'quiz'
      : activeTab === 'thuc-hanh' && activePracticeInProgress
      ? 'practice'
      : activeQuizInProgress
      ? 'quiz'
      : activePracticeInProgress
      ? 'practice'
      : null;

  React.useEffect(() => {
    if (activeAttemptKind) {
      onActiveAttemptChange({ kind: activeAttemptKind, lessonId: lesson.id });
    } else {
      onActiveAttemptChange(null);
    }
    return () => onActiveAttemptChange(null);
  }, [activeAttemptKind, lesson.id, onActiveAttemptChange]);

  // If user tries to navigate away via top-level App nav during active unsubmitted attempt
  React.useEffect(() => {
    if (externalExitRequestCounter > 0 && activeAttemptKind) {
      setPendingAssistAction({ type: 'external' });
    }
  }, [externalExitRequestCounter, activeAttemptKind]);

  // Keep learner inside active attempt tab if they refresh/deep-link to another tab while unsubmitted
  const isShowingLockedAttemptScreen =
    (activeTab === 'trac-nghiem' && activeQuizInProgress) ||
    (activeTab === 'thuc-hanh' && activePracticeInProgress);

  const persistRecord = React.useCallback(
    (next: GuidedStudyRecord) => {
      setStudyRecord(next);
      const res = saveGuidedStudyRecord(lesson, next);
      if (!res.saved && res.errorMessage) {
        setStorageWarning(res.errorMessage);
      } else if (res.saved) {
        setStorageWarning(null);
      }
    },
    [lesson]
  );

  const markCurrentAttemptAssisted = React.useCallback(() => {
    if (activeQuizInProgress && studyRecord.activeQuizDraft) {
      persistRecord({
        ...studyRecord,
        activeQuizDraft: {
          ...studyRecord.activeQuizDraft,
          assisted: true,
        },
        updatedAt: new Date().toISOString(),
      });
    } else if (activePracticeInProgress && studyRecord.activePracticeDraft) {
      persistRecord({
        ...studyRecord,
        activePracticeDraft: {
          ...studyRecord.activePracticeDraft,
          assisted: true,
        },
        updatedAt: new Date().toISOString(),
      });
    }
  }, [activeQuizInProgress, activePracticeInProgress, studyRecord, persistRecord]);

  const requestTabChange = (tab: LessonTabId) => {
    if (
      activeAttemptKind &&
      ((activeAttemptKind === 'quiz' && tab !== 'trac-nghiem') ||
        (activeAttemptKind === 'practice' && tab !== 'thuc-hanh'))
    ) {
      setPendingAssistAction({ type: 'tab', tab });
      return;
    }
    onSelectTab(tab);
  };

  const confirmLeaveWithAssist = () => {
    const action = pendingAssistAction;
    setPendingAssistAction(null);
    markCurrentAttemptAssisted();

    if (!action) return;
    if (action.type === 'tab') {
      onSelectTab(action.tab);
    } else if (action.type === 'section') {
      setFocusedSectionId(action.sectionId);
      onSelectTab('bai-giang');
    } else if (action.type === 'course') {
      onNavigateCourse();
    } else if (action.type === 'lesson') {
      onOpenLesson(action.lessonId);
    } else if (action.type === 'external') {
      onExternalExitConfirmed();
    }
  };

  const cancelLeaveWithAssist = () => {
    const wasExternal = pendingAssistAction?.type === 'external';
    setPendingAssistAction(null);
    if (wasExternal) {
      onExternalExitCancelled();
    }
  };

  const handleToggleReadSection = (sectionId: string) => {
    const exists = studyRecord.readSectionIds.includes(sectionId);
    const readSectionIds = exists
      ? studyRecord.readSectionIds.filter((id) => id !== sectionId)
      : [...studyRecord.readSectionIds, sectionId];
    persistRecord({
      ...studyRecord,
      readSectionIds,
      lastTab: activeTab,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleToggleVideoWatched = () => {
    persistRecord({
      ...studyRecord,
      videoMarkedWatched: !studyRecord.videoMarkedWatched,
      lastTab: activeTab,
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

  const handleSaveQuizDraft = (draft: QuizDraft | null) => {
    persistRecord({
      ...studyRecord,
      activeQuizDraft: draft,
      lastTab: 'trac-nghiem',
      updatedAt: new Date().toISOString(),
    });
  };

  const handleFinalizeQuizAttempt = (attempt: CompletedQuizAttempt) => {
    persistRecord({
      ...studyRecord,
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
    persistRecord({
      ...studyRecord,
      activePracticeDraft: null,
      practiceAttempts: [...studyRecord.practiceAttempts, attempt],
      lastTab: 'thuc-hanh',
      updatedAt: new Date().toISOString(),
    });
  };

  const handleOpenInlineReference = (refId: string) => {
    if (isShowingLockedAttemptScreen) {
      setPendingAssistAction({ type: 'tab', tab: 'tra-cuu' });
      return;
    }
    setDrawerRefId(refId);
  };

  const handleJumpFullReferencesTab = (refId: string) => {
    setHighlightedRefId(refId);
    onSelectTab('tra-cuu');
  };

  const handleJumpToSection = (sectionId: string) => {
    if (activeAttemptKind) {
      setPendingAssistAction({ type: 'section', sectionId });
      return;
    }
    setFocusedSectionId(sectionId);
    if (activeTab !== 'bai-giang') {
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
      requestTabChange(target.id);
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
            onClick={() =>
              activeAttemptKind ? setPendingAssistAction({ type: 'course' }) : onNavigateCourse()
            }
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

          {!isShowingLockedAttemptScreen && (
            <button
              type="button"
              onClick={() => requestTabChange('tra-cuu')}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-brand hover:bg-brand-soft/60 transition-colors whitespace-nowrap shrink-0 self-start"
            >
              <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Mở căn cứ pháp lý</span>
            </button>
          )}
        </div>

        <PilotBanner governance={governance} legalAsOf={lesson.legalAsOf} />

        {/* Banner when learner has an active unsubmitted draft on another tab (e.g. after refresh) */}
        {activeAttemptKind && !isShowingLockedAttemptScreen && (
          <div className="rounded-2xl border border-brand/35 bg-brand-soft/60 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm">
            <div className="text-ink">
              <strong className="font-semibold">
                Bạn đang có một lượt {activeAttemptKind === 'quiz' ? 'Trắc nghiệm' : 'Thực hành'} chưa nộp
              </strong>{' '}
              (được khôi phục từ bộ nhớ trình duyệt).
            </div>
            <button
              type="button"
              onClick={() =>
                onSelectTab(activeAttemptKind === 'quiz' ? 'trac-nghiem' : 'thuc-hanh')
              }
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-brand px-4 text-xs sm:text-sm font-semibold text-white hover:bg-brand-hover transition-colors whitespace-nowrap shrink-0"
            >
              <span>Quay lại lượt đang làm</span>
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
            const isSelected = activeTab === tab.id;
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
                onClick={() => requestTabChange(tab.id)}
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
          id={`panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`tab-${activeTab}`}
          className="min-w-0"
        >
          {activeTab === 'bai-giang' && (
            <LessonLectureTab
              lesson={lesson}
              readSectionIds={studyRecord.readSectionIds}
              onToggleReadSection={handleToggleReadSection}
              onOpenReference={handleOpenInlineReference}
              onSelectTab={requestTabChange}
              focusedSectionId={focusedSectionId}
            />
          )}

          {activeTab === 'video' && (
            <LessonVideoTab
              lesson={lesson}
              videoMarkedWatched={studyRecord.videoMarkedWatched}
              onToggleVideoWatched={handleToggleVideoWatched}
              onSelectTab={requestTabChange}
            />
          )}

          {activeTab === 'so-do' && (
            <LessonDiagramTab
              lesson={lesson}
              onOpenReference={handleOpenInlineReference}
            />
          )}

          {activeTab === 'vi-du' && (
            <LessonExampleTab
              lesson={lesson}
              onOpenReference={handleOpenInlineReference}
            />
          )}

          {activeTab === 'flashcard' && (
            <LessonFlashcardTab
              lesson={lesson}
              ratings={studyRecord.flashcardRatings}
              onRateCard={handleRateFlashcard}
              onOpenReference={handleOpenInlineReference}
            />
          )}

          {activeTab === 'trac-nghiem' && (
            <LessonQuizTab
              lesson={lesson}
              activeDraft={studyRecord.activeQuizDraft}
              history={studyRecord.quizAttempts}
              onSaveDraft={handleSaveQuizDraft}
              onFinalizeAttempt={handleFinalizeQuizAttempt}
              onRequestExitWithHelp={() =>
                setPendingAssistAction({ type: 'tab', tab: 'bai-giang' })
              }
              onOpenReference={handleOpenInlineReference}
            />
          )}

          {activeTab === 'thuc-hanh' && (
            <LessonPracticeTab
              lesson={lesson}
              activeDraft={studyRecord.activePracticeDraft}
              history={studyRecord.practiceAttempts}
              onSaveDraft={handleSavePracticeDraft}
              onFinalizeAttempt={handleFinalizePracticeAttempt}
              onRequestExitWithHelp={() =>
                setPendingAssistAction({ type: 'tab', tab: 'bai-giang' })
              }
              onOpenReference={handleOpenInlineReference}
            />
          )}

          {activeTab === 'on-tap' && (
            <LessonDeferredTab
              tabId="on-tap"
              lesson={lesson}
              onSelectTab={requestTabChange}
            />
          )}

          {activeTab === 'tra-cuu' && (
            <LessonReferencesTab lesson={lesson} highlightedRefId={highlightedRefId} />
          )}
        </div>

        {/* Right Panel: Học tiếp (hides study hints/outline while inside unsubmitted quiz/practice) */}
        <aside aria-label="Bảng điều hướng học tiếp" className="space-y-5 xl:sticky xl:top-6">
          {isShowingLockedAttemptScreen ? (
            <div className="rounded-2xl border border-brand/30 bg-surface p-5 space-y-3">
              <div className="flex items-center gap-2 text-brand font-bold text-base">
                <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Chế độ tự kiểm tra</span>
              </div>
              <p className="text-sm text-muted leading-relaxed">
                Mục lục bài giảng, ví dụ minh họa và căn cứ đáp án đang được tạm ẩn trên giao diện để bạn tự làm độc lập.
              </p>
              <p className="text-xs text-muted leading-relaxed">
                Nếu cần xem lại tài liệu, hãy bấm “Thoát / Mở tài liệu” (lượt hiện tại sẽ ghi nhận là Có trợ giúp).
              </p>
            </div>
          ) : (
            <>
              {/* Guided next step card */}
              <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-ink">Học tiếp</h2>
                  <p className="text-sm text-muted">
                    Đọc giáo trình, xem video, thử ví dụ, luyện flashcard và làm tự kiểm / thực hành.
                  </p>
                </div>

                <div className="space-y-2">
                  {activeTab !== 'bai-giang' && (
                    <button
                      type="button"
                      onClick={() => requestTabChange('bai-giang')}
                      className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors"
                    >
                      <BookOpen className="h-4 w-4 text-brand" aria-hidden="true" />
                      <span>Đọc Bài giảng (10 phần)</span>
                    </button>
                  )}
                  {activeTab !== 'video' && (
                    <button
                      type="button"
                      onClick={() => requestTabChange('video')}
                      className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors"
                    >
                      <PlayCircle className="h-4 w-4 text-brand" aria-hidden="true" />
                      <span>Mở Video bài học</span>
                    </button>
                  )}
                  {activeTab !== 'vi-du' && (
                    <button
                      type="button"
                      onClick={() => requestTabChange('vi-du')}
                      className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors"
                    >
                      <Calculator className="h-4 w-4 text-brand" aria-hidden="true" />
                      <span>Thử Ví dụ tương tác</span>
                    </button>
                  )}
                  {activeTab !== 'flashcard' && (
                    <button
                      type="button"
                      onClick={() => requestTabChange('flashcard')}
                      className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors"
                    >
                      <Layers className="h-4 w-4 text-brand" aria-hidden="true" />
                      <span>Luyện Flashcard</span>
                    </button>
                  )}
                  {activeTab !== 'so-do' && (
                    <button
                      type="button"
                      onClick={() => requestTabChange('so-do')}
                      className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors"
                    >
                      <GitBranch className="h-4 w-4 text-brand" aria-hidden="true" />
                      <span>Xem Sơ đồ 3 cửa</span>
                    </button>
                  )}
                  {activeTab !== 'trac-nghiem' && (
                    <button
                      type="button"
                      onClick={() => requestTabChange('trac-nghiem')}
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

            {relatedEntries.length > 0 && !isShowingLockedAttemptScreen && (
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

      {/* Assisted Exit Confirmation Modal during active unsubmitted attempt */}
      {pendingAssistAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="assist-exit-title"
        >
          <div
            className="fixed inset-0 bg-ink/40 backdrop-blur-[1px]"
            onClick={cancelLeaveWithAssist}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warn-soft text-warn">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h2 id="assist-exit-title" className="text-lg font-bold text-ink">
                  Xác nhận rời phiên tự kiểm tra?
                </h2>
                <p className="text-sm text-muted leading-relaxed">
                  Bạn đang làm dở phiên{' '}
                  <strong>{activeAttemptKind === 'quiz' ? 'Trắc nghiệm' : 'Thực hành'}</strong>. Nếu thoát hoặc mở tài liệu trợ giúp, lượt này sẽ được đánh dấu là{' '}
                  <strong className="text-warn">Có trợ giúp (assisted)</strong> và không tính là lượt đạt độc lập.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={cancelLeaveWithAssist}
                className="inline-flex min-h-[44px] items-center rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors"
              >
                Tiếp tục làm bài
              </button>
              <button
                type="button"
                onClick={confirmLeaveWithAssist}
                className="inline-flex min-h-[44px] items-center rounded-xl border border-warn-border bg-warn-soft px-4 text-sm font-semibold text-warn hover:bg-warn hover:text-white transition-colors"
              >
                Rời phiên &amp; ghi assisted
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
