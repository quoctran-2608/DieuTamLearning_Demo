import type { LessonDiagram, LessonPackage } from '../../../content/types';

/**
 * Extensible diagram renderer registry types.
 * Current schema V1.0/V1.1 defines kind === 'decision_sequence'.
 * Additional visual kinds (mind_map, comparison, process_flow) are reserved as
 * clean extension points without altering lesson.schema.json or inventing data.
 */
export type ExtensibleDiagramKind =
  | LessonDiagram['kind']
  | 'mind_map'
  | 'comparison'
  | 'process_flow';

export interface DiagramRendererProps {
  lesson: LessonPackage;
  diagram: LessonDiagram;
  onOpenReference: (refId: string) => void;
}
