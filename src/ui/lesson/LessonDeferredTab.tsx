import React from 'react';
import { BookOpen, Clock, FileText, GitBranch } from 'lucide-react';
import type { LessonPackage, LessonTabId } from '../../content/types';

interface LessonDeferredTabProps {
  tabId: Extract<LessonTabId, 'vi-du' | 'flashcard' | 'trac-nghiem' | 'thuc-hanh' | 'on-tap'>;
  lesson: LessonPackage;
  onSelectTab: (tab: LessonTabId) => void;
}

const DEFERRED_META: Record<
  LessonDeferredTabProps['tabId'],
  { title: string; turnLabel: string; summary: string }
> = {
  'vi-du': {
    title: 'Ví dụ minh họa tương tác',
    turnLabel: 'Lượt 2',
    summary:
      'Trình mô phỏng bảng số liệu VND nguyên theo từng dòng, giả định và biến thể nộp thêm từ gói dữ liệu bài học.',
  },
  flashcard: {
    title: 'Thẻ ghi nhớ (Flashcard)',
    turnLabel: 'Lượt 2',
    summary:
      'Thẻ lật hai mặt theo hành động người học và tự đánh giá Nhớ / Chưa nhớ theo thứ tự ưu tiên xác định.',
  },
  'trac-nghiem': {
    title: 'Tự kiểm tra (Trắc nghiệm & Câu mở)',
    turnLabel: 'Lượt 2',
    summary:
      'Phiên tự kiểm tra độc lập không trợ giúp, chấm theo mã lựa chọn và tự đối chiếu rubric sau khi nộp bài.',
  },
  'thuc-hanh': {
    title: 'Bài tập thực hành tình huống',
    turnLabel: 'Lượt 2',
    summary:
      'Phiên thực hành nhập dòng tính nợ, số tiền, lý do loại trừ và biến thể gia hạn với bảng đối chiếu rubric sau khi nộp.',
  },
  'on-tap': {
    title: 'Lịch ôn tập giãn cách (T0 / D0 / D1 / D7 / D30)',
    turnLabel: 'Lượt 3',
    summary:
      'Theo dõi mốc ngày học đầu theo lịch địa phương, lịch sử lượt làm và trạng thái đến hạn ôn tập.',
  },
};

export const LessonDeferredTab: React.FC<LessonDeferredTabProps> = ({
  tabId,
  lesson,
  onSelectTab,
}) => {
  const meta = DEFERRED_META[tabId];

  // Show only non-leaking structural counts from the validated lesson package
  let dataAvailabilityNote = '';
  if (tabId === 'vi-du') {
    const count = lesson.cases.filter((c) => c.mode === 'worked_example').length;
    dataAvailabilityNote = `Gói dữ liệu đã sẵn sàng ${count} ví dụ minh họa đã xác thực công thức VND nguyên.`;
  } else if (tabId === 'flashcard') {
    dataAvailabilityNote = `Gói dữ liệu đã sẵn sàng ${lesson.flashcards.length} thẻ ghi nhớ (mặt sau được giữ kín cho tới khi triển khai tương tác).`;
  } else if (tabId === 'trac-nghiem') {
    dataAvailabilityNote = `Gói dữ liệu đã sẵn sàng ${lesson.quiz.length} câu hỏi tự kiểm (đáp án không hiển thị tại đây).`;
  } else if (tabId === 'thuc-hanh') {
    const count = lesson.cases.filter((c) => c.mode === 'practice').length;
    dataAvailabilityNote = `Gói dữ liệu đã sẵn sàng ${count} tình huống thực hành (số liệu đáp án được giữ kín).`;
  } else if (tabId === 'on-tap') {
    dataAvailabilityNote = `Cấu hình chu kỳ ôn trong gói dữ liệu: ngày ${lesson.review.intervalDays.join(', ')}.`;
  }

  return (
    <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8 space-y-5">
      <div className="flex items-start gap-3.5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
          <Clock className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-brand">
            Đang triển khai lượt tiếp theo ({meta.turnLabel})
          </div>
          <h2 className="text-xl font-bold text-ink">{meta.title}</h2>
          <p className="text-[15px] sm:text-base text-muted leading-relaxed">{meta.summary}</p>
        </div>
      </div>

      <div className="rounded-xl border border-line bg-surface-subtle px-4 py-3 text-sm text-ink/90">
        {dataAvailabilityNote}
      </div>

      <p className="text-sm text-muted">
        Mục này hiện chưa mở tương tác trong Lượt 1 (nền tảng &amp; học có hướng dẫn) và không sử dụng nút giả hay dữ liệu mô phỏng. Bạn có thể học trước ở các mục đã hoàn thiện bên dưới:
      </p>

      <div className="flex flex-wrap gap-3 pt-1">
        <button
          type="button"
          onClick={() => onSelectTab('bai-giang')}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors whitespace-nowrap shrink-0"
        >
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          <span>Đọc Bài giảng (10 phần)</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('so-do')}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0"
        >
          <GitBranch className="h-4 w-4" aria-hidden="true" />
          <span>Xem Sơ đồ</span>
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
