import React from 'react';
import { GitBranch, LayoutGrid, Network } from 'lucide-react';
import type { LessonPackage, LessonTabId } from '../../content/types';
import { DiagramRegistry } from './diagram/DiagramRegistry';
import { LessonMindmap } from './diagram/LessonMindmap';

interface LessonDiagramTabProps {
  lesson: LessonPackage;
  onOpenReference: (refId: string) => void;
  onJumpToSection?: (sectionId: string) => void;
  onSelectTab?: (tab: LessonTabId) => void;
}

type DiagramViewMode = 'all' | 'mindmap' | 'decision';

export const LessonDiagramTab: React.FC<LessonDiagramTabProps> = ({
  lesson,
  onOpenReference,
  onJumpToSection,
  onSelectTab,
}) => {
  const diagram = lesson.diagram;
  const [viewMode, setViewMode] = React.useState<DiagramViewMode>('all');

  React.useEffect(() => {
    setViewMode('all');
  }, [lesson.id]);

  return (
    <div className="space-y-6">
      {/* Clean view mode switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-ink">
            Sơ đồ hóa kiến thức {lesson.id}
          </h2>
          <p className="text-sm text-muted">
            Kết hợp Mindmap tổng quan mạch bài học và {diagram ? diagram.title : 'sơ đồ phân tích'} tương tác.
          </p>
        </div>

        <div
          role="group"
          aria-label="Chọn kiểu hiển thị sơ đồ"
          className="inline-flex items-center rounded-xl border border-line bg-surface p-1 gap-1"
        >
          {(
            [
              { id: 'all', label: 'Cả hai', icon: LayoutGrid },
              { id: 'mindmap', label: 'Mindmap', icon: Network },
              { id: 'decision', label: 'Bộ lọc 3 cửa', icon: GitBranch },
            ] as const
          ).map((mode) => {
            const Icon = mode.icon;
            const active = viewMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => setViewMode(mode.id)}
                aria-pressed={active}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-brand text-white'
                    : 'text-muted hover:text-ink hover:bg-surface-subtle'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{mode.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Overview Mindmap (derived 100% from LessonPackage) */}
      {(viewMode === 'all' || viewMode === 'mindmap') && (
        <LessonMindmap
          lesson={lesson}
          onJumpToSection={onJumpToSection}
          onSelectTab={onSelectTab}
          onOpenReference={onOpenReference}
        />
      )}

      {/* Interactive Decision Sequence Diagram (3-Gate Filter) */}
      {(viewMode === 'all' || viewMode === 'decision') &&
        (diagram ? (
          <DiagramRegistry
            lesson={lesson}
            diagram={diagram}
            onOpenReference={onOpenReference}
          />
        ) : (
          <section className="rounded-2xl border border-line bg-surface p-6">
            <h3 className="text-lg font-bold text-ink">Sơ đồ quyết định</h3>
            <p className="mt-2 text-sm text-muted">
              Gói bài học này chưa có dữ liệu sơ đồ quyết định riêng.
            </p>
          </section>
        ))}
    </div>
  );
};
