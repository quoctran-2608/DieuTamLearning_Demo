import React from 'react';
import { ArrowRight, BookOpen, CalendarClock, FolderOpen, Lock } from 'lucide-react';
import type { CatalogLessonEntry, CourseCatalog, LessonPackage } from '../content/types';
import type { CatalogStats } from '../content/catalogStore';
import { evaluateLessonGovernance, formatIsoDateVi } from '../domain/statusGuard';
import { loadGuidedStudyRecord } from '../storage/localStore';
import { PilotBanner } from './PilotBanner';

interface HomeViewProps {
  catalog: CourseCatalog;
  stats: CatalogStats;
  lessons: Record<string, LessonPackage>;
  firstAvailableEntry: CatalogLessonEntry | null;
  onOpenLesson: (lessonId: string) => void;
  onNavigateCatalog: () => void;
  onNavigateReview: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  catalog,
  stats,
  lessons,
  firstAvailableEntry,
  onOpenLesson,
  onNavigateCatalog,
  onNavigateReview,
}) => {
  const firstLesson = firstAvailableEntry ? lessons[firstAvailableEntry.id] ?? null : null;
  const firstGovernance = React.useMemo(
    () => (firstLesson ? evaluateLessonGovernance(firstLesson) : null),
    [firstLesson]
  );

  const hasStartedFirst = React.useMemo(() => {
    if (!firstLesson) return false;
    const loaded = loadGuidedStudyRecord(firstLesson);
    return loaded.record.readSectionIds.length > 0 || loaded.record.videoMarkedWatched;
  }, [firstLesson]);

  const openableLessons = React.useMemo(() => {
    return catalog.lessons
      .filter((entry) => entry.availability === 'pilot_package' && Boolean(lessons[entry.id]))
      .map((entry) => ({ entry, pkg: lessons[entry.id] }));
  }, [catalog.lessons, lessons]);

  return (
    <div className="space-y-6 max-w-[960px]">
      {/* Hero section */}
      <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8 space-y-6">
        <div className="space-y-3">
          <div className="text-sm font-semibold text-brand">
            Diệu Tâm Academy · Chương trình {catalog.title} ({catalog.courseId})
          </div>
          <h1 className="text-[26px] sm:text-[34px] font-bold leading-tight tracking-tight text-ink">
            Học để hiểu, hiểu để làm
          </h1>
          <p className="text-base sm:text-[17px] text-muted max-w-2xl leading-relaxed">
            Không gian học luật thuế có cấu trúc gồm bài giảng 10 phần, video, sơ đồ quyết định và căn cứ đối chiếu tại một nơi. Mọi nội dung được nạp trực tiếp từ gói dữ liệu đã xác thực, không dùng AI sinh kiến thức.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {firstAvailableEntry && firstLesson ? (
            <button
              type="button"
              onClick={() => onOpenLesson(firstAvailableEntry.id)}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-brand px-5 text-sm sm:text-base font-semibold text-white hover:bg-brand-hover transition-colors whitespace-nowrap shrink-0"
            >
              <span>
                {hasStartedFirst
                  ? `Tiếp tục ${firstAvailableEntry.id}`
                  : `Bắt đầu ${firstAvailableEntry.id}`}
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
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border border-line bg-surface px-5 text-sm sm:text-base font-semibold text-ink hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0"
          >
            <FolderOpen className="h-4 w-4 text-brand" aria-hidden="true" />
            <span>Xem danh mục {stats.total} bài</span>
          </button>
        </div>

        {firstGovernance && firstLesson && (
          <PilotBanner governance={firstGovernance} legalAsOf={firstLesson.legalAsOf} />
        )}
      </section>

      {/* Honest catalog numbers strip (real counts only, zero fake percentages/streaks) */}
      <section
        aria-label="Tổng quan danh mục khóa học"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
      >
        <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-1">
          <div className="text-xs sm:text-sm text-muted">Tổng số bài trong danh mục</div>
          <div className="text-2xl sm:text-[28px] font-bold text-ink tabular-nums">
            {stats.total}
          </div>
          <div className="text-xs text-muted">
            Phần {stats.modules[0]}–{stats.modules[stats.modules.length - 1]} ({catalog.courseId})
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-1">
          <div className="text-xs sm:text-sm text-muted">Bài đã có gói khả dụng</div>
          <div className="text-2xl sm:text-[28px] font-bold text-ok tabular-nums">
            {stats.pilotPackage}
          </div>
          <div className="text-xs text-muted">Mở học ngay trong pilot</div>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-1">
          <div className="text-xs sm:text-sm text-muted">Đã có bài gốc, chưa đóng gói</div>
          <div className="text-2xl sm:text-[28px] font-bold text-warn tabular-nums">
            {stats.draftSourceOnly}
          </div>
          <div className="text-xs text-muted">Chỉ hiển thị metadata</div>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-4 sm:p-5 space-y-1">
          <div className="text-xs sm:text-sm text-muted">Bài đang chuẩn bị</div>
          <div className="text-2xl sm:text-[28px] font-bold text-muted tabular-nums">
            {stats.planned}
          </div>
          <div className="text-xs text-muted">Chưa có nội dung gói</div>
        </div>
      </section>

      {/* Available Lessons + Review Status */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-5 items-stretch">
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg sm:text-xl font-bold text-ink">Bài học khả dụng hiện tại</h2>
              <span className="text-xs font-medium text-ok tabular-nums">
                {openableLessons.length} gói hợp lệ
              </span>
            </div>

            {openableLessons.map(({ entry, pkg }) => {
              const readCount = loadGuidedStudyRecord(pkg).record.readSectionIds.length;
              return (
                <div
                  key={entry.id}
                  className="rounded-xl border border-line bg-surface-subtle p-4 sm:p-5 space-y-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                      <span className="font-semibold text-brand">{entry.id}</span>
                      <span aria-hidden="true">·</span>
                      <span>Phần {entry.module}</span>
                      <span aria-hidden="true">·</span>
                      <span>{pkg.scope}</span>
                    </div>
                    <h3 className="text-base sm:text-lg font-bold text-ink">{pkg.title}</h3>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                      <span>Đối chiếu ngày {formatIsoDateVi(pkg.legalAsOf)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {pkg.sections.length} phần bài giảng
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        Đã đánh dấu đọc: {readCount}/{pkg.sections.length}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-warn">
                      <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Thử nghiệm nội bộ · Xuất bản đang khóa</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenLesson(entry.id)}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors whitespace-nowrap shrink-0"
                    >
                      <BookOpen className="h-4 w-4" aria-hidden="true" />
                      <span>Mở bàn học</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-ink">
              <CalendarClock className="h-5 w-5 text-brand shrink-0" aria-hidden="true" />
              <h2 className="text-lg sm:text-xl font-bold text-ink">Lịch ôn tập đến hạn</h2>
            </div>
            <p className="text-base font-semibold text-ink">Chưa có lịch ôn</p>
            <p className="text-sm text-muted leading-relaxed">
              Mốc ôn tập T0 / D0 / D1 / D7 / D30 chỉ được tạo khi người học thực hiện phiên tự kiểm tra (triển khai ở lượt tiếp theo). Ứng dụng không tạo chuỗi ngày học hay phần trăm tiến độ giả.
            </p>
          </div>

          <div>
            <button
              type="button"
              onClick={onNavigateReview}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface-subtle px-4 text-sm font-semibold text-ink hover:bg-brand-soft/60 hover:text-brand transition-colors whitespace-nowrap shrink-0"
            >
              <span>Xem thông tin mục Ôn tập</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
