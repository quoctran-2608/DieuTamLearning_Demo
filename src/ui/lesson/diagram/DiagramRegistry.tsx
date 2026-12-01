import React from 'react';
import { AlertTriangle } from 'lucide-react';
import type { DiagramRendererProps, ExtensibleDiagramKind } from './types';
import { DecisionSequenceRenderer } from './DecisionSequenceRenderer';

type DiagramRendererComponent = React.FC<DiagramRendererProps>;

/**
 * Registry mapping diagram.kind -> renderer component.
 * Future lesson packages can register 'mind_map', 'comparison', or 'process_flow'
 * renderers here without changing LessonDiagramTab or lesson.schema.json today.
 */
const DIAGRAM_RENDERERS: Partial<Record<ExtensibleDiagramKind, DiagramRendererComponent>> = {
  decision_sequence: DecisionSequenceRenderer,
};

export const DiagramRegistry: React.FC<DiagramRendererProps> = ({
  lesson,
  diagram,
  onOpenReference,
}) => {
  const kind = diagram.kind as ExtensibleDiagramKind;
  const Renderer = DIAGRAM_RENDERERS[kind];

  if (!Renderer) {
    return (
      <section className="rounded-2xl border border-warn-border bg-warn-soft p-6 space-y-2 text-warn">
        <div className="flex items-center gap-2 font-bold">
          <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>Trình hiển thị sơ đồ chưa được hỗ trợ</span>
        </div>
        <p className="text-sm leading-relaxed">
          Gói bài học yêu cầu loại sơ đồ <code className="font-mono font-semibold">{String(diagram.kind)}</code> chưa được đăng ký trong phiên bản pilot hiện tại. Nội dung không bị bỏ qua âm thầm.
        </p>
      </section>
    );
  }

  return (
    <Renderer
      lesson={lesson}
      diagram={diagram}
      onOpenReference={onOpenReference}
    />
  );
};
