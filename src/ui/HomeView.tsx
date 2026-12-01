import React from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FolderOpen,
  Lock,
  Network,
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
    <div className="space-y-7 max-w-[1040px]">
      {/* Student-First Learning Hero */}
      <section className="rounded-3xl border border-line bg-surface card-elevated overflow-hidden">
        <div className="p-6 sm:p-8 lg:p-9 space-y-6 bg-gradient-to-br from-surface via-surface to-brand-soft/45">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-brand">
              <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Diệu Tâm Academy · {catalog.title} ({catalog.courseId})
              </span>
            </div>

            <h1 className="font-editorial text-[28px] sm:text-[38px] font-bold leading-[1.18] tracking-tight text-ink">
              Học để hiểu, hiểu để làm
            </h1>

            <p className="text-[15.5px] sm:text-[17px] text-muted leading-relaxed">
              Không gian tự học luật thuế rõ ràng và có cấu trúc: bắt đầu từ video bài giảng, nắm mạch bằng Mindmap tổng quan, đọc giáo trình 10 phần đối chiếu nguyên văn điều luật rồi thực hành tình huống thực tế.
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
                    : `Bắt đầu học ${firstAvailableEntry.id}`}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <span className="text-sm font-medium text-danger">
                Chưa có gói bài học hợp lệ nào được nạp.
              </span>
            )}

            <button
              type="button"
              onClick={onNavigateCatalog}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-line bg-surface px-5 text-sm sm:text-base font-semibold text-ink hover:border-brand/40 hover:text-brand transition-colors whitespace-nowrap shrink-0"
            >
              <FolderOpen className="h-4 w-4 text-brand" aria-hidden="true" />
              <span>Xem lộ trình {stats.total} bài</span>
            </button>
          </div>

          {/* 4-Step Learning Method Overview (clean unboxed rhythm) */}
          <div className="pt-5 border-t border-line/80 grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs sm:text-sm">
            <div className="flex items-start gap-2.5">
              <PlayCircle className="h-4 w-4 text-brand shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-semibold text-ink">1. Video bài học</div>
                <div className="text-xs text-muted">Tiếp cận nhanh ý chính</div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Network className="h-4 w-4 text-brand shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-semibold text-ink">2. Mindmap &amp; Bộ lọc</div>
                <div className="text-xs text-muted">Nhìn trọn cấu trúc bài</div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <BookOpen className="h-4 w-4 text-brand shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-semibold text-ink">3. Giáo trình 10 phần</div>
                <div className="text-xs text-muted">Gắn căn cứ pháp lý gốc</div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <ClipboardCheck className="h-4 w-4 text-brand shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-semibold text-ink">4. Thực hành &amp; Ôn tập</div>
                <div className="text-xs text-muted">Nhắc lại D0 · D1 · D7 · D30</div>
              </div>
            </div>
          </div>
        </div>

        {/* Calm, honest governance footer attached cleanly to hero */}
        {firstGovernance && firstLesson && (
          <div className="px-6 py-4 sm:px-8 border-t border-line bg-canvas/55">
            <PilotBanner governance={firstGovernance} legalAsOf={firstLesson.legalAsOf} />
          </div>
        )}
      </section>

      {/* Main Workspace Row: Featured Active Lesson + Review Schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.6fr_1fr] gap-6 items-stretch">
        {/* Active Lesson Spotlight */}
        <section
          aria-label="Bài học sẵn sàng mở học ngay"
          className="rounded-2xl border border-line bg-surface card-elevated p-6 sm:p-7 flex flex-col justify-between gap-5"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-ok">Sẵn sàng mở học ngay</div>
                <h2 className="text-xl font-bold text-ink">Bài học khả dụng</h2>
              </div>
              <span className="text-xs font-semibold text-muted tabular-nums">
                {openableLessons.length} gói hợp lệ
              </span>
            </div>

            {openableLessons.map(({ entry, pkg, record, review }) => {
              const readCount = record?.readSectionIds.length ?? 0;
              const readPct =
                pkg.sections.length > 0
                  ? Math.round((readCount / pkg.sections.length) * 100)
                  : 0;
              const quizCount = record?.quizAttempts.length ?? 0;
              const practiceCount = record?.practiceAttempts.length ?? 0;

              return (
                <article
                  key={entry.id}
                  className="rounded-2xl border border-brand/20 bg-brand-soft/25 p-5 space-y-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-mono font-bold text-brand">{entry.id}</span>
                        <span aria-hidden="true">·</span>
                        <span>Phần {entry.module}</span>
                        <span aria-hidden="true">·</span>
                        <span>{pkg.scope}</span>
                      </div>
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

                    <h3 className="font-editorial text-xl sm:text-[22px] font-bold text-ink leading-snug">
                      {pkg.title}
                    </h3>

                    <p className="text-xs sm:text-sm text-muted">
                      Đối chiếu ngày {formatIsoDateVi(pkg.legalAsOf)} · {pkg.sections.length} phần bài giảng ·{' '}
                      {pkg.flashcards.length} flashcard · {pkg.quiz.length} câu tự kiểm
                    </p>
                  </div>

                  {/* Honest Personal Progress Summary */}
                  <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted tabular-nums">
                      <span>
                        Đã đánh dấu đọc: <strong className="text-ink">{readCount}/{pkg.sections.length}</strong> phần
                      </span>
                      <span>
                        Tự kiểm: <strong className="text-ink">{quizCount}</strong> · Thực hành:{' '}
                        <strong className="text-ink">{practiceCount}</strong>
                      </span>
                    </div>
                    <div
                      className="h-2 w-full overflow-hidden rounded-full bg-surface"
                      role="progressbar"
                      aria-valuenow={readCount}
                      aria-valuemin={0}
                      aria-valuemax={pkg.sections.length}
                      aria-label={`Số phần bài giảng đã đọc của ${entry.id}`}
                    >
                      <div
                        className="h-full rounded-full bg-brand transition-all duration-300"
                        style={{ width: `${readPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line/80">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-warn">
                      <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Pilot nội bộ · Xuất bản đang khóa</span>
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      {pkg.video && (
                        <button
                          type="button"
                          onClick={() => handleOpenTab(entry.id, 'video')}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-sm font-semibold text-ink hover:border-brand/40 hover:text-brand transition-colors whitespace-nowrap shrink-0"
                        >
                          <PlayCircle className="h-4 w-4 text-brand" aria-hidden="true" />
                          <span>Video</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenLesson(entry.id)}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors whitespace-nowrap shrink-0"
                      >
                        <BookOpen className="h-4 w-4" aria-hidden="true" />
                        <span>{hasStartedFirst ? 'Tiếp tục học' : 'Vào học ngay'}</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Honest Spaced Review Card */}
        <section
          aria-label="Lịch ôn tập giãn cách"
          className="rounded-2xl border border-line bg-surface card-elevated p-6 sm:p-7 flex flex-col justify-between gap-5"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 text-ink">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand shrink-0">
                <CalendarClock className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <div className="text-xs font-semibold text-muted">Ôn tập giãn cách</div>
                <h2 className="text-lg font-bold text-ink">Lịch ôn hôm nay</h2>
              </div>
            </div>

            {totalDuePhases > 0 ? (
              <div className="rounded-xl border border-warn-border bg-warn-soft/70 p-4 space-y-1.5">
                <p className="text-base font-bold text-warn tabular-nums">
                  {totalDuePhases} mốc cần ôn hôm nay
                </p>
                <p className="text-sm text-warn/90 leading-relaxed">
                  Tính theo ngày lịch địa phương ({formatIsoDateVi(today)}). Mở mục Ôn tập để làm lượt kiểm tra độc lập cho từng mốc đến hạn.
                </p>
              </div>
            ) : anyScheduleStarted ? (
              <div className="rounded-xl border border-ok-border bg-ok-soft/60 p-4 space-y-1.5">
                <p className="text-base font-semibold text-ok flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Không có mốc quá hạn hôm nay</span>
                </p>
                <p className="text-sm text-muted leading-relaxed">
                  Lịch ôn T0 / D0 / D1 / D7 / D30 đã được chốt theo ngày lịch địa phương. Bạn có thể xem chi tiết ngưỡng pilot và mốc duy trì trong mục Ôn tập.
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-line bg-surface-subtle p-4 space-y-1.5">
                <p className="text-base font-semibold text-ink flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
                  <span>Chưa khởi tạo lịch ôn</span>
                </p>
                <p className="text-sm text-muted leading-relaxed">
                  Lịch ôn T0 / D0 / D1 / D7 / D30 chỉ bắt đầu khi bạn làm bài đầu vào T0 hoặc chủ động chốt ngày học. Không có chuỗi ngày học hay phần trăm giả.
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onNavigateReview}
            className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl border border-line bg-surface-subtle px-4 text-sm font-semibold text-ink hover:border-brand/40 hover:bg-brand-soft/60 hover:text-brand transition-colors whitespace-nowrap"
          >
            <span>Mở lịch Ôn tập</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </section>
      </div>

      {/* Course Roadmap Preview (clear visual distinction: Available vs Draft vs Planned) */}
      <section
        aria-label="Lộ trình khóa học"
        className="rounded-2xl border border-line bg-surface card-elevated p-6 sm:p-7 space-y-5"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-brand">
              Lộ trình {catalog.courseId} · Phần {stats.modules[0]}–{stats.modules[stats.modules.length - 1]}
            </div>
            <h2 className="text-xl font-bold text-ink">Tổng quan {stats.total} bài trong khóa học</h2>
            <p className="text-sm text-muted tabular-nums">
              <span className="font-semibold text-ok">{stats.pilotPackage} bài khả dụng</span>
              <span aria-hidden="true"> · </span>
              <span className="font-semibold text-warn">
                {stats.draftSourceOnly} bài đã có bài gốc chưa đóng gói
              </span>
              <span aria-hidden="true"> · </span>
              <span>{stats.planned} bài đang chuẩn bị</span>
            </p>
          </div>

          <button
            type="button"
            onClick={onNavigateCatalog}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-surface-subtle px-4 text-sm font-semibold text-ink hover:border-brand/40 hover:text-brand transition-colors whitespace-nowrap shrink-0"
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
                  isOpenable ? 'bg-brand-soft/20 -mx-3 px-3 rounded-xl' : ''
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
                      <span className="font-mono font-semibold text-ink">{entry.id}</span>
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
                    <span className="text-xs font-semibold text-warn">
                      Đã có bài gốc · Chưa đóng gói
                    </span>
                  ) : (
                    <span className="text-xs text-muted">Đang chuẩn bị</span>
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
