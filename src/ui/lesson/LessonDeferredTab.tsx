import React from 'react';
import { BookOpen, ClipboardCheck, Clock, FileText } from 'lucide-react';
import type { LessonPackage, LessonTabId } from '../../content/types';

interface LessonDeferredTabProps {
  tabId: 'on-tap';
  lesson: LessonPackage;
  onSelectTab: (tab: LessonTabId) => void;
}

export const LessonDeferredTab: React.FC<LessonDeferredTabProps> = ({
  lesson,
  onSelectTab,
}) => {
  return (
    <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8 space-y-5">
      <div className="flex items-start gap-3.5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
          <Clock className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-brand">
            Đang triển khai lượt tiếp theo (Lượt 3)
          </div>
          <h2 className="text-xl font-bold text-ink">
            Lịch ôn tập giãn cách (T0 / D0 / D1 / D7 / D30)
          </h2>
          <p className="text-[15px] sm:text-base text-muted leading-relaxed">
            Lịch ôn theo ngày lịch địa phương, trạng thái đến hạn / quá hạn và xuất-nhập tiến độ JSON sẽ được hoàn thiện ở Lượt 3.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-line bg-surface-subtle px-4 py-3 text-sm text-ink/90">
        Cấu hình chu kỳ ôn trong gói dữ liệu: ngày{' '}
        <strong className="font-semibold tabular-nums">
          {lesson.review.intervalDays.join(', ')}
        </strong>
        . Các lượt Trắc nghiệm và Thực hành bạn thực hiện ở Lượt 2 đã được lưu nối tiếp trong bộ nhớ cục bộ.
      </div>

      <div className="flex flex-wrap gap-3 pt-1">
        <button
          type="button"
          onClick={() => onSelectTab('trac-nghiem')}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors whitespace-nowrap shrink-0"
        >
          <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
          <span>Làm bài Trắc nghiệm</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('bai-giang')}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0"
        >
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          <span>Đọc Bài giảng (10 phần)</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('tra-cuu')}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0"
        >
          <FileText className="h-4 w-4" aria-hidden="true" />
          <span>Mở Tra cứu luật</span>
        </button>
      </div>
    </section>
  );
};
