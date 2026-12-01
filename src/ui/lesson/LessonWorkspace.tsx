import React from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  FileText,
  GitBranch,
  Lock,
  PlayCircle,
} from 'lucide-react';
import type { CourseCatalog, LessonPackage, LessonTabId } from '../../content/types';
import { evaluateLessonGovernance, formatIsoDateVi } from '../../domain/statusGuard';
import {
  loadGuidedStudyRecord,
  saveGuidedStudyRecord,
  type GuidedStudyRecord,
} from '../../storage/localStore';
import { PilotBanner } from '../PilotBanner';
import { LessonLectureTab } from './LessonLectureTab';
import { LessonVideoTab } from './LessonVideoTab';
import { LessonDiagramTab } from './LessonDiagramTab';
import { LessonReferencesTab } from './LessonReferencesTab';
import { LessonDeferredTab } from './LessonDeferredTab';

export const LESSON_TABS: ReadonlyArray<{
  id: LessonTabId;
  label: string;
  readyInTurn1: boolean;
}> = [
  { id: 'bai-giang', label: 'Bài giảng', readyInTurn1: true },
  { id: 'video', label: 'Video', readyInTurn1: true },
  { id: 'so-do', label: 'Sơ đồ', readyInTurn1: true },
  { id: 'vi-du', label: 'Ví dụ', readyInTurn1: false },
  { id: 'flashcard', label: 'Flashcard', readyInTurn1: false },
  { id: 'trac-nghiem', label: 'Trắc nghiệm', readyInTurn1: false },
  { id: 'thuc-hanh', label: 'Thực hành', readyInTurn1: false },
  { id: 'on-tap', label: 'Ôn tập', readyInTurn1: false },
  { id: 'tra-cuu', label: 'Tra cứu', readyInTurn1: true },
];

interface LessonWorkspaceProps {
  catalog: CourseCatalog;
  lesson: LessonPackage;
  activeTab: LessonTabId;
  availableLessonIds: string[];
  onSelectTab: (tab: LessonTabId) => void;
  onNavigateCourse: () => void;
  onOpenLesson: (lessonId: string) => void;
}

export const LessonWorkspace: React.FC<LessonWorkspaceProps> = ({
  catalog,
  lesson,
  activeTab,
  availableLessonIds,
  onSelectTab,
  onNavigateCourse,
  onOpenLesson,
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
  const [focusedSectionId, setFocusedSectionId] = React.useState<string | null>(null);

  React.useEffect(() => {
    const loaded = loadGuidedStudyRecord(lesson);
    setStudyRecord(loaded.record);
    setStorageWarning(loaded.errorMessage);
    setHighlightedRefId(null);
    setFocusedSectionId(null);
  }, [lesson]);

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

  const handleOpenReference = (refId: string) => {
    setHighlightedRefId(refId);
    onSelectTab('tra-cuu');
  };

  const handleJumpToSection = (sectionId: string) => {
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

          <button
            type="button"
            onClick={() => onSelectTab('tra-cuu')}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-brand hover:bg-brand-soft/60 transition-colors whitespace-nowrap shrink-0 self-start"
          >
            <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Mở căn cứ pháp lý</span>
          </button>
        </div>

        <PilotBanner governance={governance} legalAsOf={lesson.legalAsOf} />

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
              onOpenReference={handleOpenReference}
              focusedSectionId={focusedSectionId}
            />
          )}

          {activeTab === 'video' && (
            <LessonVideoTab
              lesson={lesson}
              videoMarkedWatched={studyRecord.videoMarkedWatched}
              onToggleVideoWatched={handleToggleVideoWatched}
              onSelectTab={onSelectTab}
            />
          )}

          {activeTab === 'so-do' && (
            <LessonDiagramTab lesson={lesson} onOpenReference={handleOpenReference} />
          )}

          {activeTab === 'tra-cuu' && (
            <LessonReferencesTab lesson={lesson} highlightedRefId={highlightedRefId} />
          )}

          {(activeTab === 'vi-du' ||
            activeTab === 'flashcard' ||
            activeTab === 'trac-nghiem' ||
            activeTab === 'thuc-hanh' ||
            activeTab === 'on-tap') && (
            <LessonDeferredTab
              tabId={activeTab}
              lesson={lesson}
              onSelectTab={onSelectTab}
            />
          )}
        </div>

        {/* Right Panel: Học tiếp */}
        <aside aria-label="Bảng điều hướng học tiếp" className="space-y-5 xl:sticky xl:top-6">
          {/* Guided next step card */}
          <div className="rounded-2xl border border-line bg-surface p-5 space-y-4">
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-ink">Học tiếp</h2>
              <p className="text-sm text-muted">
                Chế độ học có hướng dẫn (Lượt 1). Đọc bài giảng, xem video hoặc mở sơ đồ 3 cửa.
              </p>
            </div>

            <div className="space-y-2">
              {activeTab !== 'bai-giang' && (
                <button
                  type="button"
                  onClick={() => onSelectTab('bai-giang')}
                  className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors"
                >
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  <span>Đọc Bài giảng (10 phần)</span>
                </button>
              )}
              {activeTab !== 'video' && (
                <button
                  type="button"
                  onClick={() => onSelectTab('video')}
                  className={`flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
                    activeTab === 'bai-giang'
                      ? 'bg-brand text-white hover:bg-brand-hover'
                      : 'border border-line bg-surface text-ink hover:bg-surface-subtle'
                  }`}
                >
                  <PlayCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Mở Video bài học</span>
                </button>
              )}
              {activeTab !== 'so-do' && (
                <button
                  type="button"
                  onClick={() => onSelectTab('so-do')}
                  className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors"
                >
                  <GitBranch className="h-4 w-4" aria-hidden="true" />
                  <span>Xem Sơ đồ 3 cửa</span>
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
              <p className="pt-1 leading-relaxed text-muted">
                Các mục tự đánh dấu không tính điểm đạt. Tự kiểm &amp; thực hành triển khai ở lượt 2.
              </p>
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

            {relatedEntries.length > 0 && (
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
    </div>
  );
};
