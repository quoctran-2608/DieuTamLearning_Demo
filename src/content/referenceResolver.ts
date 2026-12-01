import type { LessonPackage, LessonReference, LessonSource, ReferenceKind } from './types';

export interface ResolvedReference {
  reference: LessonReference;
  source: LessonSource | null;
  kindLabel: string;
  kindNote: string;
  isAnswerSource: boolean;
}

export const REFERENCE_KIND_META: Record<
  ReferenceKind,
  { label: string; note: string }
> = {
  verbatim: {
    label: 'Nguyên văn pháp lý',
    note: 'Trích nguyên văn từ văn bản nguồn đã đối chiếu.',
  },
  paraphrase: {
    label: 'Diễn giải (không phải nguyên văn)',
    note: 'Tóm lược/diễn giải phục vụ học tập, không trích nguyên văn điều luật.',
  },
  illustration: {
    label: 'Minh họa học tập',
    note: 'Tình huống và số liệu giả định phục vụ minh họa, không phải hồ sơ thực tế.',
  },
  pedagogy: {
    label: 'Sư phạm / Tự luyện',
    note: 'Tài liệu hướng dẫn tự kiểm tra và ôn tập.',
  },
};

export function isAnswerSourceId(sourceId: string): boolean {
  return sourceId === 'answers';
}

export function resolveLessonReferences(
  lesson: LessonPackage,
  refIds?: string[]
): ResolvedReference[] {
  const sourceMap = new Map<string, LessonSource>();
  for (const s of lesson.sources) {
    sourceMap.set(s.id, s);
  }

  const refMap = new Map<string, LessonReference>();
  for (const r of lesson.references) {
    refMap.set(r.id, r);
  }

  const targetRefs = refIds
    ? refIds
        .map((id) => refMap.get(id))
        .filter((item): item is LessonReference => Boolean(item))
    : lesson.references;

  return targetRefs.map((reference) => {
    const source = sourceMap.get(reference.sourceId) ?? null;
    const meta = REFERENCE_KIND_META[reference.kind];
    return {
      reference,
      source,
      kindLabel: meta.label,
      kindNote: meta.note,
      isAnswerSource: isAnswerSourceId(reference.sourceId),
    };
  });
}
