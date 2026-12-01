import React from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FolderOpen,
} from 'lucide-react';
import type { CatalogLessonEntry, CourseCatalog, LessonPackage } from '../content/types';
import {
  evaluateLessonReviewSummary,
  getMilestoneStatusLabel,
  getTodayLocalDate,
  type ReviewPhase,
} from '../domain/review';
import type { ActiveDraftLock } from '../domain/routeGuard';
import { formatIsoDateVi } from '../domain/statusGuard';
import type { GuidedStudyRecord } from '../storage/localStore';

interface ReviewViewProps {
  catalog: CourseCatalog;
  lessons: Record<string, LessonPackage>;
  recordsByLessonId: Record<string, GuidedStudyRecord>;
  firstAvailableEntry: CatalogLessonEntry | null;
  activeDraftLock: ActiveDraftLock | null;
  todayLocalDate?: string;
  onOpenLessonTab: (lessonId: string, tab: 'bai-giang' | 'on-tap' | 'trac-nghiem' | 'thuc-hanh') => void;
  onLaunchMilestoneQuiz: (lessonId: string, phase: ReviewPhase) => void;
  onNavigateCatalog: () => void;
}

export const ReviewView: React.FC<ReviewViewProps> = ({
  catalog,
  lessons,
  recordsByLessonId,
  firstAvailableEntry,
  activeDraftLock,
  todayLocalDate,
  onOpenLessonTab,
  onLaunchMilestoneQuiz,
  onNavigateCatalog,
}) => {
  const today = todayLocalDate ?? getTodayLocalDate();

  const lessonSummaries = React.useMemo(() => {
    return Object.values(lessons).map((lesson) => {
      const record = recordsByLessonId[lesson.id];
      const summary = evaluateLessonReviewSummary(
        lesson,
        record?.firstStudyLocalDate ?? null,
        record?.milestones ?? [],
        record?.quizAttempts ?? [],
        record?.practiceAttempts ?? [],
        today
      );
      return { lesson, record, summary };
    });
  }, [lessons, recordsByLessonId, today]);

  const dueItems = React.useMemo(() => {
    const items: Array<{
      lesson: LessonPackage;
      phase: 'D0' | 'D1' | 'D7' | 'D30';
      scheduledDate: string | null;
      statusLabel: string;
      isOverdue: boolean;
      eligibleNow: boolean;
    }> = [];

    for (const { lesson, summary } of lessonSummaries) {
      for (const m of summary.milestones) {
        if (
          m.phase !== 'T0' &&
          m.eligibleNow &&
          (m.status === 'due' ||
            m.status === 'overdue' ||
            m.status === 'attempted_not_passed' ||
            m.status === 'missed')
        ) {
          items.push({
            lesson,
            phase: m.phase,
            scheduledDate: m.scheduledDate,
            statusLabel: getMilestoneStatusLabel(m.status),
            isOverdue: m.status === 'overdue' || m.status === 'missed',
            eligibleNow: m.eligibleNow,
          });
        }
      }
    }
    return items;
  }, [lessonSummaries]);

  const anyStarted = lessonSummaries.some((item) => item.summary.firstStudyLocalDate !== null);

  return (
    <div className="space-y-6 max-w-[960px]">
      <header className="space-y-1.5">
        <div className="text-sm font-semibold text-brand">
          Ôn tập giãn cách · {catalog.title} ({catalog.courseId})
        </div>
        <h1 className="text-[24px] sm:text-[30px] font-bold text-ink">
          Lịch ôn tập &amp; Trạng thái đạt ngưỡng pilot
        </h1>
        <p className="text-sm sm:text-[15px] text-muted">
          Ngày lịch địa phương hôm nay:{' '}
          <strong className="font-semibold text-ink tabular-nums">{formatIsoDateVi(today)}</strong>.
          Hệ thống chỉ tính lịch ôn thực từ các bài bạn đã chốt ngày bắt đầu (T0 hoặc D0) — không tạo chuỗi ngày học hay phần trăm tiến độ giả.
        </p>
      </header>

      {/* Active due/overdue milestones */}
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-brand shrink-0" aria-hidden="true" />
            <h2 className="text-lg font-bold text-ink">Mốc đến hạn hoặc cần ôn ngay</h2>
          </div>
          <span className="text-xs font-semibold text-muted tabular-nums">
            {dueItems.length} mốc cần xử lý
          </span>
        </div>

        {dueItems.length === 0 ? (
          <div className="rounded-xl border border-line bg-surface-subtle p-5 space-y-3">
            <p className="text-base font-semibold text-ink">
              {anyStarted
                ? 'Hiện chưa có mốc ôn tập nào đến hạn hoặc quá hạn hôm nay.'
                : 'Chưa có lịch ôn tập nào được kích hoạt.'}
            </p>
            <p className="text-sm text-muted leading-relaxed">
              {anyStarted
                ? 'Bạn có thể xem chi tiết mốc D7/D30 sắp tới hoặc mở lại bài học để luyện thêm.'
                : 'Lịch ôn D0 / D1 / D7 / D30 chỉ khởi tạo khi bạn làm bài đầu vào T0 hoặc chủ động chọn bắt đầu học trong tab Ôn tập của bài học.'}
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              {firstAvailableEntry && (
                <button
                  type="button"
                  onClick={() => onOpenLessonTab(firstAvailableEntry.id, 'on-tap')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors"
                >
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  <span>Mở tab Ôn tập ({firstAvailableEntry.id})</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={onNavigateCatalog}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors"
              >
                <FolderOpen className="h-4 w-4 text-brand" aria-hidden="true" />
                <span>Xem danh mục khóa học</span>
              </button>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-line rounded-xl border border-line bg-surface-subtle">
            {dueItems.map((item) => (
              <li
                key={`${item.lesson.id}-${item.phase}`}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-brand">{item.lesson.id}</span>
                    <span aria-hidden="true" className="text-muted">·</span>
                    <span className="font-bold text-ink">Mốc {item.phase}</span>
                    <span aria-hidden="true" className="text-muted">·</span>
                    <span className={item.isOverdue ? 'font-semibold text-danger' : 'font-semibold text-warn'}>
                      {item.statusLabel}
                    </span>
                  </div>
                  <div className="font-semibold text-ink">{item.lesson.title}</div>
                  {item.scheduledDate && (
                    <div className="text-xs text-muted tabular-nums">
                      Lịch dự kiến: {formatIsoDateVi(item.scheduledDate)}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={Boolean(activeDraftLock)}
                  onClick={() => onLaunchMilestoneQuiz(item.lesson.id, item.phase)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                >
                  <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Làm bài mốc {item.phase}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Per-lesson honest status overview */}
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6 space-y-4">
        <h2 className="text-lg font-bold text-ink">
          Trạng thái các gói bài học khả dụng ({lessonSummaries.length} bài)
        </h2>

        <div className="space-y-3">
          {lessonSummaries.map(({ lesson, summary }) => (
            <div
              key={lesson.id}
              className="rounded-xl border border-line bg-surface-subtle p-4 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                    <span className="font-bold text-brand">{lesson.id}</span>
                    <span aria-hidden="true">·</span>
                    <span>Phần {lesson.module}</span>
                    <span aria-hidden="true">·</span>
                    <span>v{lesson.contentVersion}</span>
                  </div>
                  <div className="text-base font-bold text-ink">{lesson.title}</div>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                    summary.learningStatus === 'dat_nguong_pilot'
                      ? 'text-ok'
                      : summary.learningStatus === 'can_on'
                      ? 'text-warn'
                      : summary.learningStatus === 'dang_hoc'
                      ? 'text-brand'
                      : 'text-muted'
                  }`}
                >
                  {summary.learningStatus === 'dat_nguong_pilot' && (
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>{summary.learningStatusLabel}</span>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted tabular-nums">
                <span>
                  Bắt đầu:{' '}
                  <strong className="text-ink">
                    {summary.firstStudyLocalDate
                      ? formatIsoDateVi(summary.firstStudyLocalDate)
                      : 'Chưa chốt'}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>D0: {summary.d0Passed ? 'Đạt' : 'Chưa đạt'}</span>
                <span aria-hidden="true">·</span>
                <span>D1: {summary.d1Passed ? 'Đạt' : 'Chưa đạt'}</span>
                <span aria-hidden="true">·</span>
                <span>Thực hành: {summary.practicePassed ? 'Đạt' : 'Chưa đạt'}</span>
                <span aria-hidden="true">·</span>
                <span>D7: {getMilestoneStatusLabel(summary.d7Retention)}</span>
                <span aria-hidden="true">·</span>
                <span>D30: {getMilestoneStatusLabel(summary.d30Retention)}</span>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenLessonTab(lesson.id, 'on-tap')}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-brand px-3.5 text-xs font-semibold text-white hover:bg-brand-hover transition-colors"
                >
                  <span>Mở chi tiết lịch ôn</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLessonTab(lesson.id, 'bai-giang')}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-surface-subtle transition-colors"
                >
                  <span>Mở bài giảng</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
