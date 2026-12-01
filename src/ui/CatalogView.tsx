import React from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Clock, FileEdit, Search, X } from 'lucide-react';
import type {
  CourseCatalog,
  LessonAvailability,
  LessonPackage,
} from '../content/types';
import type { CatalogStats } from '../content/catalogStore';

interface CatalogViewProps {
  catalog: CourseCatalog;
  stats: CatalogStats;
  lessons: Record<string, LessonPackage>;
  onOpenLesson: (lessonId: string) => void;
}

const AVAILABILITY_META: Record<
  LessonAvailability,
  {
    label: string;
    textClass: string;
    numClass: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  pilot_package: {
    label: 'Khả dụng (Mở học ngay)',
    textClass: 'text-ok font-semibold',
    numClass: 'bg-brand text-white',
    icon: CheckCircle2,
  },
  draft_source_only: {
    label: 'Đã có bài giảng gốc · Chưa đóng gói',
    textClass: 'text-warn font-semibold',
    numClass: 'bg-warn-soft text-warn border border-warn-border',
    icon: FileEdit,
  },
  planned: {
    label: 'Đang chuẩn bị',
    textClass: 'text-muted font-medium',
    numClass: 'bg-surface-subtle text-muted border border-line',
    icon: Clock,
  },
};

export const CatalogView: React.FC<CatalogViewProps> = ({
  catalog,
  stats,
  lessons,
  onOpenLesson,
}) => {
  const [selectedModule, setSelectedModule] = React.useState<string>('ALL');
  const [selectedAvailability, setSelectedAvailability] = React.useState<
    'ALL' | LessonAvailability
  >('ALL');
  const [query, setQuery] = React.useState('');

  const filteredLessons = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.lessons.filter((entry) => {
      if (selectedModule !== 'ALL' && entry.module !== selectedModule) return false;
      if (selectedAvailability !== 'ALL' && entry.availability !== selectedAvailability) {
        return false;
      }
      if (q) {
        const hay = `${entry.id} ${entry.title} ${entry.scope} Phần ${entry.module}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [catalog.lessons, selectedModule, selectedAvailability, query]);

  const groupedByModule = React.useMemo(() => {
    const groups: Array<{ module: string; items: typeof filteredLessons }> = [];
    for (const entry of filteredLessons) {
      let group = groups.find((g) => g.module === entry.module);
      if (!group) {
        group = { module: entry.module, items: [] };
        groups.push(group);
      }
      group.items.push(entry);
    }
    return groups;
  }, [filteredLessons]);

  const hasFilters =
    selectedModule !== 'ALL' || selectedAvailability !== 'ALL' || query.trim() !== '';

  return (
    <div className="space-y-6 max-w-[1000px]">
      <header className="space-y-2">
        <div className="text-xs sm:text-sm font-semibold text-brand">
          Lộ trình khóa học · {catalog.courseId}
        </div>
        <h1 className="font-editorial text-[26px] sm:text-[34px] font-bold leading-tight text-ink">
          {catalog.title}
        </h1>
        <p className="text-sm sm:text-[15px] text-muted tabular-nums">
          Tổng {stats.total} bài (Phần {stats.modules[0]}–{stats.modules[stats.modules.length - 1]})
          <span aria-hidden="true"> · </span>
          <span className="text-ok font-semibold">{stats.pilotPackage} khả dụng</span>
          <span aria-hidden="true"> · </span>
          <span className="text-warn font-semibold">
            {stats.draftSourceOnly} đã có bài giảng chưa đóng gói
          </span>
          <span aria-hidden="true"> · </span>
          <span>{stats.planned} đang chuẩn bị</span>
        </p>
      </header>

      {/* Search & Filter Toolbar */}
      <section className="rounded-2xl border border-line bg-surface card-elevated p-4 sm:p-5 space-y-4">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo mã bài (QLT-002), tên bài hoặc điều luật (Điều 4)..."
            aria-label="Tìm kiếm bài học trong danh mục"
            className="w-full min-h-[46px] rounded-xl border border-line bg-surface-subtle pl-10 pr-10 text-[15px] text-ink placeholder:text-muted focus:border-brand focus:bg-surface"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Xóa từ khóa tìm kiếm"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-lg text-muted hover:bg-line/40 hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Module filters A-F */}
          <div
            role="group"
            aria-label="Lọc theo phần A đến F"
            className="flex flex-wrap items-center gap-1.5"
          >
            <button
              type="button"
              onClick={() => setSelectedModule('ALL')}
              aria-pressed={selectedModule === 'ALL'}
              className={`min-h-[44px] rounded-xl px-3.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                selectedModule === 'ALL'
                  ? 'bg-brand text-white'
                  : 'border border-line bg-surface-subtle text-ink hover:border-brand/40 hover:text-brand'
              }`}
            >
              Tất cả phần
            </button>
            {stats.modules.map((mod) => {
              const active = selectedModule === mod;
              return (
                <button
                  key={mod}
                  type="button"
                  onClick={() => setSelectedModule(mod)}
                  aria-pressed={active}
                  className={`min-h-[44px] rounded-xl px-3.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-brand text-white'
                      : 'border border-line bg-surface-subtle text-ink hover:border-brand/40 hover:text-brand'
                  }`}
                >
                  Phần {mod}
                </button>
              );
            })}
          </div>

          {/* Availability filters */}
          <div
            role="group"
            aria-label="Lọc theo trạng thái bài"
            className="flex flex-wrap items-center gap-1.5"
          >
            {(
              [
                { value: 'ALL', label: 'Mọi trạng thái' },
                { value: 'pilot_package', label: 'Khả dụng' },
                { value: 'draft_source_only', label: 'Chưa đóng gói' },
                { value: 'planned', label: 'Đang chuẩn bị' },
              ] as const
            ).map((opt) => {
              const active = selectedAvailability === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setSelectedAvailability(opt.value)}
                  aria-pressed={active}
                  className={`min-h-[44px] rounded-xl px-3 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-ink text-white'
                      : 'border border-line bg-surface text-muted hover:text-ink hover:bg-surface-subtle'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {hasFilters && (
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-line text-xs text-muted">
            <span className="tabular-nums">
              Hiển thị {filteredLessons.length}/{stats.total} bài học
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedModule('ALL');
                setSelectedAvailability('ALL');
                setQuery('');
              }}
              className="font-semibold text-brand hover:underline"
            >
              Xóa bộ lọc
            </button>
          </div>
        )}
      </section>

      {/* Grouped Lessons */}
      {groupedByModule.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center space-y-2">
          <p className="text-base font-semibold text-ink">
            Không tìm thấy bài học phù hợp với bộ lọc hiện tại.
          </p>
          <p className="text-sm text-muted">
            Thử đổi từ khóa hoặc chọn “Tất cả phần” để xem lại đủ {stats.total} bài.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedByModule.map((group) => (
            <section
              key={group.module}
              className="rounded-2xl border border-line bg-surface card-elevated overflow-hidden"
            >
              <div className="border-b border-line bg-surface-subtle px-5 py-3.5 flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-ink">Phần {group.module}</h2>
                <span className="text-xs font-semibold text-muted tabular-nums">
                  {group.items.length} bài
                </span>
              </div>

              <ul className="divide-y divide-line">
                {group.items.map((entry) => {
                  const meta = AVAILABILITY_META[entry.availability];
                  const StatusIcon = meta.icon;
                  const isOpenable =
                    entry.availability === 'pilot_package' && Boolean(lessons[entry.id]);

                  return (
                    <li
                      key={entry.id}
                      className={`px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 transition-colors ${
                        isOpenable
                          ? 'bg-brand-soft/30 hover:bg-brand-soft/45'
                          : entry.availability === 'draft_source_only'
                          ? 'bg-warn-soft/20'
                          : 'bg-surface'
                      }`}
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <span
                          className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold tabular-nums ${meta.numClass}`}
                        >
                          {String(entry.order).padStart(2, '0')}
                        </span>

                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                            <span className="font-mono font-semibold text-ink">{entry.id}</span>
                            <span aria-hidden="true">·</span>
                            <span>{entry.scope}</span>
                          </div>

                          <div
                            className={`text-[15.5px] leading-snug ${
                              isOpenable ? 'font-bold text-ink' : 'font-semibold text-ink/85'
                            }`}
                          >
                            {entry.title}
                          </div>

                          <div className={`inline-flex items-center gap-1.5 text-xs ${meta.textClass}`}>
                            <StatusIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{meta.label}</span>
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 pl-11 sm:pl-0">
                        {isOpenable ? (
                          <button
                            type="button"
                            onClick={() => onOpenLesson(entry.id)}
                            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover transition-colors whitespace-nowrap shrink-0"
                          >
                            <BookOpen className="h-4 w-4" aria-hidden="true" />
                            <span>Vào học ngay</span>
                            <ArrowRight className="h-4 w-4" aria-hidden="true" />
                          </button>
                        ) : (
                          <span className="inline-block text-xs text-muted">
                            Chưa có gói dữ liệu để mở
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
