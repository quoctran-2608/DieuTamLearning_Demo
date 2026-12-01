import React from 'react';
import type { LessonPackage } from '../../content/types';
import { DiagramRegistry } from './diagram/DiagramRegistry';

interface LessonDiagramTabProps {
  lesson: LessonPackage;
  onOpenReference: (refId: string) => void;
}

export const LessonDiagramTab: React.FC<LessonDiagramTabProps> = ({
  lesson,
  onOpenReference,
}) => {
  const diagram = lesson.diagram;

  if (!diagram) {
    return (
      <section className="rounded-2xl border border-line bg-surface p-6">
        <h2 className="text-xl font-bold text-ink">Sơ đồ tư duy</h2>
        <p className="mt-2 text-muted">Gói bài học này chưa có dữ liệu sơ đồ.</p>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      <DiagramRegistry
        lesson={lesson}
        diagram={diagram}
        onOpenReference={onOpenReference}
      />
    </div>
  );
};
