import React from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FolderOpen,
  Network,
  Play,
  PlayCircle,
} from 'lucide-react';
import type {
  CatalogLessonEntry,
  CourseCatalog,
  LessonPackage,
  LessonTabId,
} from '../content/types';
import type { CatalogStats } from '../content/catalogStore';
import { evaluateLessonReviewSummary, getTodayLocalDate } from '../domain/review';
import { evaluateLessonGovernance, formatIsoDateVi } from '../domain/statusGuard';
import type { GuidedStudyRecord } from '../storage/localStore';
import { PilotBanner } from './PilotBanner';

interface HomeViewProps {
  catalog: CourseCatalog;
  stats: CatalogStats;
  lessons: Record<string, LessonPackage>;
  recordsByLessonId: Record<string, GuidedStudyRecord>;
  firstAvailableEntry: CatalogLessonEntry | null;
  onOpenLesson: (lessonId: string) => void;
  onOpenLessonTab?: (lessonId: string, tab: LessonTabId) => void;
  onNavigateCatalog: () => void;
  onNavigateReview: () => void;
}

const FeaturedLessonThumb: React.FC<{
  lessonId: string;
  title: string;
  videoId?: string;
  onPlay: () => void;
}> = ({ lessonId, title, videoId, onPlay }) => {
  const [thumbFailed, setThumbFailed] = React.useState(false);

  return (
    <button
      type="button"
      onClick={onPlay}
      aria-label={`Mở video bài học ${lessonId}: ${title}`}
      className="group relative aspect-video w-full overflow-hidden rounded-xl bg-gradient-to-br from-[#0F233F] via-[#1D3E78] to-[#3730A3] text-left focus-visible:outline-2 focus-visible:outline-brand"
    >
      {videoId && !thumbFailed && (
        <img
          src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
          alt={`Ảnh bìa video bài ${lessonId}`}
          onError={() => setThumbFailed(true)}
          className="absolute inset-0 h-full w-full object-cover opacity-85 transition-transform duration-500 group-hover:scale-[1.03]"
        />
      )}
      <div
        className="absolute inset-0 bg-gradient-to-t from-[#0B172B]/85 via-[#0F233F]/30 to-[#0B172B]/20"
        aria-hidden="true"
      />
      <div className="relative z-10 flex h-full flex-col items-center justify-center gap-2.5 p-4 text-center">
        <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-white text-indigo shadow-lg transition-transform duration-200 group-hover:scale-105">
          <Play className="h-6 w-6 fill-current ml-0.5" aria-hidden="true" />
        </span>
        <span className="rounded-lg bg-[#0B172B]/65 px-3 py-1 text-xs font-semibold text-white backdrop-blur-xs">
          Xem video bài học · {lessonId}
        </span>
      </div>
    </button>
  );
};

export const HomeView: React.FC<HomeViewProps> = ({
  catalog,
  stats,
  lessons,
  recordsByLessonId,
  firstAvailableEntry,
  onOpenLesson,
  onOpenLessonTab,
  onNavigateCatalog,
  onNavigateReview,
}) => {
  const today = getTodayLocalDate();
  const firstLesson = firstAvailableEntry ? lessons[firstAvailableEntry.id] ?? null : null;
  const firstGovernance = React.useMemo(
    () => (firstLesson ? evaluateLessonGovernance(firstLesson) : null),
    [firstLesson]
  );

  const firstRecord = firstLesson ? recordsByLessonId[firstLesson.id] : undefined;
  const hasStartedFirst = Boolean(
    firstRecord &&
      (firstRecord.readSectionIds.length > 0 ||
        firstRecord.videoMarkedWatched ||
        firstRecord.firstStudyLocalDate !== null ||
        firstRecord.quizAttempts.length > 0 ||
        firstRecord.practiceAttempts.length > 0)
  );

  const openableLessons = React.useMemo(() => {
    return catalog.lessons
      .filter((entry) => entry.availability === 'pilot_package' && Boolean(lessons[entry.id]))
      .map((entry) => {
        const pkg = lessons[entry.id];
        const record = recordsByLessonId[entry.id];
        const review = evaluateLessonReviewSummary(
          pkg,
          record?.firstStudyLocalDate ?? null,
          record?.milestones ?? [],
          record?.quizAttempts ?? [],
          record?.practiceAttempts ?? [],
          today
        );
        return { entry, pkg, record, review };
      });
  }, [catalog.lessons, lessons, recordsByLessonId, today]);

  const previewRoadmap = React.useMemo(() => catalog.lessons.slice(0, 6), [catalog.lessons]);

  const totalDuePhases = React.useMemo(
    () => openableLessons.reduce((sum, item) => sum + item.review.dueOrOverduePhases.length, 0),
    [openableLessons]
  );

  const anyScheduleStarted = openableLessons.some(
    (item) => item.review.firstStudyLocalDate !== null
  );

  const handleOpenTab = (lessonId: string, tab: LessonTabId) => {
    if (onOpenLessonTab) {
      onOpenLessonTab(lessonId, tab);
    } else {
      onOpenLesson(lessonId);
    }
  };

  return (
    <div className="space-y-6 max-w-[1040px]">
      {/* Bright, Student-First Learning Hero */}
      <section className="rounded-3xl border border-line bg-surface card-elevated overflow-hidden">
        <div className="p-6 sm:p-8 lg:p-9 space-y-6 bg-gradient-to-br from-surface via-surface to-indigo-soft/45">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-indigo">
              <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Diệu Tâm Learning · {catalog.title}</span>
            </div>

            <h1 className="font-editorial text-[28px] sm:text-[38px] font-bold leading-[1.18] tracking-tight text-ink">
              Học để hiểu, hiểu để làm
            </h1>

            <p className="text-[15.5px] sm:text-[17px] text-muted leading-relaxed">
              Xem video bài giảng trực quan, nắm trọn ý chính qua Mindmap, đọc giáo trình đối chiếu nguyên văn điều luật và luyện tập tình huống thực tế.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {firstAvailableEntry && firstLesson ? (
              <button
                type="button"
                onClick={() => onOpenLesson(firstAvailableEntry.id)}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-brand px-6 text-sm sm:text-base font-semibold text-white hover:bg-brand-hover transition-colors shadow-xs whitespace-nowrap shrink-0"
              >
                <PlayCircle className="h-5 w-5" aria-hidden="true" />
                <span>
                  {hasStartedFirst
                    ? `Tiếp tục học ${firstAvailableEntry.id}`
                    : `Vào học ngay · ${firstAvailableEntry.id}`}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <span className="text-sm font-medium text-danger">
                Chưa có bài học khả dụng để mở.
              </span>
            )}

            <button
              type="button"
              onClick={onNavigateCatalog}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-line bg-surface px-5 text-sm sm:text-base font-semibold text-ink hover:border-brand/40 hover:text-brand transition-colors whitespace-nowrap shrink-0"
            >
              <FolderOpen className="h-4 w-4 text-brand" aria-hidden="true" />
              <span>Lộ trình {stats.total} bài</span>
            </button>
          </div>

          {/* 4-Step Purposefully Color-Accented Learning Flow */}
          <div className="pt-5 border-t border-line/80 grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs sm:text-sm">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-soft text-indigo">
                <PlayCircle className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <div className="font-semibold text-ink">1. Xem video</div>
                <div className="text-xs text-muted">Nắm nhanh mạch bài</div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-soft text-violet">
                <Network className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <div className="font-semibold text-ink">2. Mindmap</div>
                <div className="text-xs text-muted">Nhìn trọn 5 nhánh chính</div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
                <BookOpen className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <div className="font-semibold text-ink">3. Giáo trình</div>
                <div className="text-xs text-muted">Đọc kèm điều luật gốc</div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-ok-soft text-ok">
                <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <div className="font-semibold text-ink">4. Thực hành</div>
                <div className="text-xs text-muted">Tự kiểm &amp; ôn D0–D30</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Calm collapsible internal pilot disclosure */}
      {firstGovernance && firstLesson && (
        <PilotBanner governance={firstGovernance} legalAsOf={firstLesson.legalAsOf} compact />
      )}

      {/* Main Workspace Row: Video-First Featured Lesson + Spaced Review Card */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.65fr_1fr] gap-6 items-stretch">
        {/* Active Lesson Spotlight with Real Video Cover */}
        <section
          aria-label="Bài học sẵn sàng học ngay"
          className="rounded-2xl border border-line bg-surface card-elevated p-5 sm:p-6 flex flex-col justify-between gap-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-ok">Sẵn sàng học ngay</div>
              <h2 className="text-lg sm:text-xl font-bold text-ink">Bài học nổi bật</h2>
            </div>
            <span className="text-xs font-semibold text-muted tabular-nums">
              {openableLessons.length} bài đang mở
            </span>
          </div>

          {openableLessons.map(({ entry, pkg, record, review }) => {
            const readCount = record?.readSectionIds.length ?? 0;
            const readPct =
              pkg.sections.length > 0 ? Math.round((readCount / pkg.sections.length) * 100) : 0;

            return (
              <article key={entry.id} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-[220px_minmax(0,1fr)] gap-4 items-center">
                  <FeaturedLessonThumb
                    lessonId={entry.id}
                    title={pkg.title}
                    videoId={pkg.video && 'videoId' in pkg.video ? pkg.video.videoId : undefined}
                    onPlay={() => handleOpenTab(entry.id, 'video')}
                  />

                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                      <span className="font-semibold text-brand">
                        {entry.id} · Phần {entry.module}
                      </span>
                      <span
                        className={`font-semibold ${
                          review.learningStatus === 'dat_nguong_pilot'
                            ? 'text-ok'
                            : review.learningStatus === 'can_on'
                            ? 'text-warn'
                            : 'text-brand'
                        }`}
                      >
                        {review.learningStatusLabel}
                      </span>
                    </div>

                    <h3 className="font-editorial text-lg sm:text-xl font-bold text-ink leading-snug">
                      {pkg.title}
                    </h3>

                    <p className="text-xs sm:text-sm text-muted">
                      {pkg.scope} · {pkg.sections.length} phần · {pkg.flashcards.length} flashcard ·{' '}
                      {pkg.quiz.length} câu trắc nghiệm
                    </p>
                  </div>
                </div>

                {/* Clean Personal Progress Bar */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted tabular-nums">
                    <span>
                      Tiến độ đọc: <strong className="text-ink">{readCount}/{pkg.sections.length}</strong> phần
                    </span>
                    <span>
                      Đối chiếu ngày {formatIsoDateVi(pkg.legalAsOf)}
                    </span>
                  </div>
                  <div
                    className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle"
                    role="progressbar"
                    aria-valuenow={readCount}
                    aria-valuemin={0}
                    aria-valuemax={pkg.sections.length}
                    aria-label={`Số phần bài giảng đã học của ${entry.id}`}
                  >
                    <div
                      className="h-full rounded-full bg-ok transition-all duration-300"
                      style={{ width: `${readPct}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-line/80">
                  {pkg.video && (
                    <button
                      type="button"
                      onClick={() => handleOpenTab(entry.id, 'video')}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-indigo-border bg-indigo-soft/60 px-4 text-sm font-semibold text-indigo hover:bg-indigo hover:text-white transition-colors whitespace-nowrap shrink-0"
                    >
                      <PlayCircle className="h-4 w-4" aria-hidden="true" />
                      <span>Xem video</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenLesson(entry.id)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors whitespace-nowrap shrink-0"
                  >
                    <BookOpen className="h-4 w-4" aria-hidden="true" />
                    <span>{hasStartedFirst ? 'Tiếp tục học' : 'Vào bài học'}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </section>

        {/* Warm Teal Spaced Review Card */}
        <section
          aria-label="Lịch ôn tập giãn cách"
          className="rounded-2xl border border-teal-border/80 bg-gradient-to-br from-surface via-surface to-teal-soft/45 card-elevated p-5 sm:p-6 flex flex-col justify-between gap-5"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 text-ink">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-soft text-teal shrink-0">
                <CalendarClock className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <div className="text-xs font-semibold text-teal">Ôn tập giãn cách</div>
                <h2 className="text-lg font-bold text-ink">Lịch ôn hôm nay</h2>
              </div>
            </div>

            {totalDuePhases > 0 ? (
              <div className="rounded-xl border border-warn-border bg-warn-soft/75 p-4 space-y-1.5">
                <p className="text-base font-bold text-warn tabular-nums">
                  {totalDuePhases} mốc cần ôn hôm nay
                </p>
                <p className="text-sm text-warn/90 leading-relaxed">
                  Tính theo ngày {formatIsoDateVi(today)}. Mở mục Ôn tập để làm bài kiểm tra cho từng mốc đến hạn.
                </p>
              </div>
            ) : anyScheduleStarted ? (
              <div className="rounded-xl border border-ok-border bg-ok-soft/65 p-4 space-y-1.5">
                <p className="text-base font-semibold text-ok flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Không có mốc cần ôn hôm nay</span>
                </p>
                <p className="text-sm text-muted leading-relaxed">
                  Lịch ôn theo các mốc D0, D1, D7 và D30 đang hoạt động. Bạn có thể xem ngày mở của mốc tiếp theo trong mục Ôn tập.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-teal-border/60 bg-surface p-4 space-y-1.5">
                <p className="text-base font-semibold text-ink flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-teal shrink-0" aria-hidden="true" />
                  <span>Chưa bắt đầu lịch ôn</span>
                </p>
                <p className="text-sm text-muted leading-relaxed">
                  Lịch ôn tự động kích hoạt khi bạn làm bài đầu vào T0 hoặc bắt đầu học mốc D0, giúp ghi nhớ bền vững theo chu kỳ D1, D7 và D30.
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onNavigateReview}
            className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-teal-border bg-surface px-4 text-sm font-semibold text-teal hover:bg-teal hover:text-white transition-colors whitespace-nowrap"
          >
            <span>Mở lịch Ôn tập</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </section>
      </div>

      {/* Course Roadmap Preview (Friendly Status Wording) */}
      <section
        aria-label="Lộ trình khóa học"
        className="rounded-2xl border border-line bg-surface card-elevated p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-brand">
              Lộ trình {catalog.courseId} · Phần {stats.modules[0]}–{stats.modules[stats.modules.length - 1]}
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-ink">
              Tổng quan {stats.total} bài trong khóa học
            </h2>
            <p className="text-xs sm:text-sm text-muted tabular-nums">
              <span className="font-semibold text-ok">{stats.pilotPackage} bài sẵn sàng học</span>
              <span aria-hidden="true"> · </span>
              <span className="font-semibold text-warn">{stats.draftSourceOnly} bài đang biên tập</span>
              <span aria-hidden="true"> · </span>
              <span>{stats.planned} bài sắp mở</span>
            </p>
          </div>

          <button
            type="button"
            onClick={onNavigateCatalog}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-line bg-surface-subtle px-4 text-sm font-semibold text-ink hover:border-brand/40 hover:text-brand transition-colors whitespace-nowrap shrink-0"
          >
            <span>Xem đủ {stats.total} bài</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <ul className="divide-y divide-line border-t border-line">
          {previewRoadmap.map((entry) => {
            const isOpenable =
              entry.availability === 'pilot_package' && Boolean(lessons[entry.id]);
            const isDraft = entry.availability === 'draft_source_only';

            return (
              <li
                key={entry.id}
                className={`py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isOpenable ? 'bg-brand-soft/25 -mx-3 px-3 rounded-xl' : ''
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold tabular-nums ${
                      isOpenable
                        ? 'bg-brand text-white'
                        : isDraft
                        ? 'bg-warn-soft text-warn'
                        : 'bg-surface-subtle text-muted'
                    }`}
                  >
                    {String(entry.order).padStart(2, '0')}
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                      <span className="font-semibold text-ink">{entry.id}</span>
                      <span aria-hidden="true">·</span>
                      <span>{entry.scope}</span>
                    </div>
                    <div
                      className={`text-sm sm:text-[15px] leading-snug ${
                        isOpenable ? 'font-bold text-ink' : 'font-medium text-ink/85'
                      }`}
                    >
                      {entry.title}
                    </div>
                  </div>
                </div>

                <div className="shrink-0 pl-10 sm:pl-0">
                  {isOpenable ? (
                    <button
                      type="button"
                      onClick={() => onOpenLesson(entry.id)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-brand px-3.5 text-xs sm:text-sm font-semibold text-white hover:bg-brand-hover transition-colors whitespace-nowrap"
                    >
                      <span>Học ngay</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : isDraft ? (
                    <span className="text-xs font-semibold text-warn">Đang biên tập</span>
                  ) : (
                    <span className="text-xs text-muted">Sắp mở</span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
};
