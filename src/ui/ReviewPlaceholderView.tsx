import React from 'react';
import { BookOpen, CalendarClock, FolderOpen } from 'lucide-react';
import type { CatalogLessonEntry } from '../content/types';

interface ReviewPlaceholderViewProps {
  firstAvailableEntry: CatalogLessonEntry | null;
  onOpenLesson: (lessonId: string) => void;
  onNavigateCatalog: () => void;
}

export const ReviewPlaceholderView: React.FC<ReviewPlaceholderViewProps> = ({
  firstAvailableEntry,
  onOpenLesson,
  onNavigateCatalog,
}) => {
  return (
    <div className="space-y-6 max-w-[820px]">
      <header className="space-y-1.5">
        <div className="text-sm font-semibold text-brand">Ôn tập giãn cách</div>
        <h1 className="text-[24px] sm:text-[30px] font-bold text-ink">
          Lịch ôn tập T0 / D0 / D1 / D7 / D30
        </h1>
      </header>

      <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8 space-y-5">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
            <CalendarClock className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-brand">
              Đang triển khai lượt tiếp theo (Lượt 3)
            </div>
            <h2 className="text-lg font-bold text-ink">Chưa có lịch ôn tập</h2>
            <p className="text-[15px] text-muted leading-relaxed">
              Lịch ôn theo ngày lịch địa phương (D0, D1, D7, D30), lịch sử lượt làm và xuất/nhập tiến độ sẽ được hoàn thiện ở Lượt 3 sau khi các bài Tự kiểm &amp; Thực hành được triển khai ở Lượt 2.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          {firstAvailableEntry && (
            <button
              type="button"
              onClick={() => onOpenLesson(firstAvailableEntry.id)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors whitespace-nowrap shrink-0"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              <span>Học bài {firstAvailableEntry.id}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onNavigateCatalog}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0"
          >
            <FolderOpen className="h-4 w-4" aria-hidden="true" />
            <span>Xem danh mục môn học</span>
          </button>
        </div>
      </section>
    </div>
  );
};
