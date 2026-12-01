import type { LessonPackage, LessonTabId } from '../content/types';
import { evaluateCaseRows, formatVndMillions } from './debt';

export type MindmapAccent = 'brand' | 'ok' | 'warn' | 'slate';

export interface MindmapLeafItem {
  id: string;
  label: string;
  detail?: string;
}

export interface MindmapBranch {
  id: string;
  orderLabel: string;
  title: string;
  subtitle: string;
  accent: MindmapAccent;
  items: MindmapLeafItem[];
  targetSectionId?: string;
  targetTab?: LessonTabId;
  targetTabLabel?: string;
  refIds: string[];
}

export interface LessonMindmapModel {
  centerCode: string;
  centerTitle: string;
  centerScope: string;
  branches: MindmapBranch[];
}

export interface LessonQuickSummaryModel {
  coreTakeaway: string | null;
  objectivesCount: number;
  firstObjectivePreview: string | null;
  diagramTitle: string | null;
  diagramStepCount: number;
  workedExampleTitle: string | null;
  workedExampleTotalUnpaidLabel: string | null;
  workedExampleDebtLabel: string | null;
  workedExampleExcludedCount: number;
  flashcardCount: number;
  quizCount: number;
  practiceCount: number;
  reviewIntervalsLabel: string;
}

function stripMarkdownFormatting(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim();
}

function extractFirstBoldOrSentence(markdown: string): string | null {
  const trimmed = markdown.trim();
  if (!trimmed) return null;
  const boldMatch = /\*\*([^*]+)\*\*/.exec(trimmed);
  if (boldMatch && boldMatch[1].trim().length > 0) {
    return boldMatch[1].trim();
  }
  const plain = stripMarkdownFormatting(trimmed).replace(/\s+/g, ' ');
  const firstSentence = plain.split(/(?<=[.!?])\s+/)[0];
  return firstSentence ? firstSentence.trim() : plain;
}

function extractTableFirstColumnRows(markdown: string): Array<{ label: string; detail?: string }> {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const results: Array<{ label: string; detail?: string }> = [];
  for (let i = 0; i < lines.length - 2; i++) {
    const line = lines[i].trim();
    const sep = lines[i + 1].trim();
    if (line.includes('|') && sep.includes('|') && /-{2,}/.test(sep)) {
      let r = i + 2;
      while (r < lines.length && lines[r].trim().includes('|') && lines[r].trim() !== '') {
        const cells = lines[r]
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => stripMarkdownFormatting(c));
        if (cells[0]) {
          results.push({
            label: cells[0],
            detail: cells[1] ? cells[1] : undefined,
          });
        }
        r += 1;
      }
      break;
    }
  }
  return results;
}

function extractBulletItems(markdown: string): string[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const items: string[] = [];
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (/^[-*]\s+/.test(trimmed)) {
      items.push(stripMarkdownFormatting(trimmed.replace(/^[-*]\s+/, '')));
    }
  }
  return items;
}

function splitClausesFromMarkdown(markdown: string): string[] {
  const plain = stripMarkdownFormatting(markdown).replace(/\s+/g, ' ').trim();
  if (!plain) return [];
  const parts = plain
    .split(/;\s+/)
    .map((p) => p.replace(/\.$/, '').trim())
    .filter(Boolean);
  return parts;
}

/**
 * Pure presentation model builder: derives an interactive overview mindmap
 * strictly from the validated LessonPackage without inventing any legal facts.
 */
export function buildLessonMindmapModel(lesson: LessonPackage): LessonMindmapModel {
  const sectionById = new Map(lesson.sections.map((s) => [s.id, s]));
  const s01 = sectionById.get('s01');
  const s02 = sectionById.get('s02');
  const s03 = sectionById.get('s03');
  const s04 = sectionById.get('s04');
  const s07 = sectionById.get('s07');
  const s10 = sectionById.get('s10');

  const branches: MindmapBranch[] = [];

  // Branch 1: Objectives & Legal Scope (derived from s02, s03, lesson.scope)
  const objectiveClauses = s02 ? splitClausesFromMarkdown(s02.markdown) : [];
  const scopeItems: MindmapLeafItem[] = [];
  if (s02 && objectiveClauses.length > 0) {
    objectiveClauses.slice(0, 3).forEach((clause, idx) => {
      scopeItems.push({
        id: `obj-${idx}`,
        label: clause,
      });
    });
  } else if (s01) {
    scopeItems.push({
      id: 'ctx-0',
      label: s01.title,
      detail: extractFirstBoldOrSentence(s01.markdown) ?? undefined,
    });
  }
  if (s03) {
    scopeItems.push({
      id: 'legal-scope',
      label: lesson.scope,
      detail: `${s03.refs.length} căn cứ pháp lý đối chiếu`,
    });
  }

  branches.push({
    id: 'branch-scope',
    orderLabel: '01',
    title: s02 ? s02.title : 'Phạm vi & Mục tiêu',
    subtitle: lesson.scope,
    accent: 'brand',
    items: scopeItems,
    targetSectionId: s02 ? s02.id : lesson.sections[0]?.id,
    targetTab: 'tra-cuu',
    targetTabLabel: 'Xem căn cứ pháp lý',
    refIds: (s03?.refs ?? s02?.refs ?? []).slice(0, 4),
  });

  // Branch 2: Core Concept Classification (derived from s04 table or headings)
  if (s04) {
    const tableRows = extractTableFirstColumnRows(s04.markdown);
    const conceptItems: MindmapLeafItem[] =
      tableRows.length > 0
        ? tableRows.slice(0, 4).map((row, idx) => ({
            id: `concept-${idx}`,
            label: row.label,
            detail: row.detail,
          }))
        : [
            {
              id: 'concept-summary',
              label: extractFirstBoldOrSentence(s04.markdown) ?? s04.title,
            },
          ];

    branches.push({
      id: 'branch-concepts',
      orderLabel: '02',
      title: s04.title,
      subtitle:
        tableRows.length > 0
          ? `${tableRows.length} nhóm khái niệm trong bài`
          : 'Hệ thống khái niệm trọng tâm',
      accent: 'brand',
      items: conceptItems,
      targetSectionId: s04.id,
      targetTab: 'bai-giang',
      targetTabLabel: 'Đọc phần 04',
      refIds: s04.refs.slice(0, 4),
    });
  }

  // Branch 3: Decision Filter / Diagram (derived strictly from lesson.diagram)
  if (lesson.diagram && lesson.diagram.steps.length > 0) {
    branches.push({
      id: 'branch-diagram',
      orderLabel: '03',
      title: lesson.diagram.title,
      subtitle: `${lesson.diagram.steps.length} bước kiểm tra lần lượt`,
      accent: 'ok',
      items: lesson.diagram.steps.map((step, idx) => ({
        id: `gate-${step.id}`,
        label: `Cửa ${String(idx + 1).padStart(2, '0')}: ${step.question}`,
        detail: `Có: ${step.yes} · Không: ${step.no}`,
      })),
      targetSectionId: sectionById.get('s05')?.id,
      targetTab: 'so-do',
      targetTabLabel: 'Thử Bộ lọc tương tác',
      refIds: lesson.diagram.refs,
    });
  }

  // Branch 4: Worked Example & Knowledge Traps (derived from lesson.cases worked_example + s07)
  const workedCase = lesson.cases.find((c) => c.mode === 'worked_example');
  const trapItems = s07 ? extractBulletItems(s07.markdown) : [];
  const appliedItems: MindmapLeafItem[] = [];

  if (workedCase) {
    const summary = evaluateCaseRows(workedCase.rows);
    appliedItems.push({
      id: `case-${workedCase.id}`,
      label: workedCase.title,
      detail: `Chưa thanh toán: ${formatVndMillions(summary.totalUnpaidVnd)} → Tiền thuế nợ: ${formatVndMillions(workedCase.expectedDebtVnd)}`,
    });
  }
  trapItems.slice(0, 3).forEach((trap, idx) => {
    appliedItems.push({
      id: `trap-${idx}`,
      label: trap,
    });
  });

  if (appliedItems.length > 0) {
    branches.push({
      id: 'branch-traps',
      orderLabel: '04',
      title: s07 ? `Ví dụ & ${s07.title}` : 'Ví dụ & Lưu ý quan trọng',
      subtitle:
        trapItems.length > 0
          ? `${trapItems.length} bẫy sai lầm cần tránh`
          : 'Áp dụng số liệu giả định học tập',
      accent: 'warn',
      items: appliedItems,
      targetSectionId: s07?.id ?? workedCase?.sectionId,
      targetTab: workedCase ? 'vi-du' : 'bai-giang',
      targetTabLabel: workedCase ? 'Thử Ví dụ tương tác' : 'Xem bẫy kiến thức',
      refIds: (workedCase?.refs ?? s07?.refs ?? []).slice(0, 3),
    });
  }

  // Branch 5: Retention, Practice & Spaced Review (derived from s10, flashcards, quiz, practice, review)
  const practiceCases = lesson.cases.filter((c) => c.mode === 'practice');
  const retentionItems: MindmapLeafItem[] = [];
  if (s10) {
    const coreLine = extractFirstBoldOrSentence(s10.markdown);
    if (coreLine) {
      retentionItems.push({
        id: 'core-takeaway',
        label: coreLine,
      });
    }
  }
  retentionItems.push({
    id: 'active-recall',
    label: `${lesson.flashcards.length} Flashcard · ${lesson.quiz.length} câu Trắc nghiệm · ${practiceCases.length} tình huống Thực hành`,
    detail: `Mốc ôn tập: ${lesson.review.intervalDays.map((d) => `D${d}`).join(' · ')}`,
  });

  branches.push({
    id: 'branch-retention',
    orderLabel: String(branches.length + 1).padStart(2, '0'),
    title: s10 ? `${s10.title} & Luyện tập` : 'Chốt kiến thức & Tự kiểm',
    subtitle: `Đạt tự kiểm: ≥ ${lesson.review.passScore}/${lesson.review.maxScore} độc lập`,
    accent: 'slate',
    items: retentionItems,
    targetSectionId: s10?.id,
    targetTab: 'trac-nghiem',
    targetTabLabel: 'Vào Tự kiểm tra',
    refIds: s10?.refs ?? [],
  });

  return {
    centerCode: lesson.id,
    centerTitle: lesson.title,
    centerScope: lesson.scope,
    branches,
  };
}

/**
 * Pure presentation helper for the "Tóm tắt nhanh / Học nhanh" strip.
 * Every number and phrase is computed or extracted directly from LessonPackage.
 */
export function buildLessonQuickSummary(lesson: LessonPackage): LessonQuickSummaryModel {
  const sectionById = new Map(lesson.sections.map((s) => [s.id, s]));
  const s02 = sectionById.get('s02');
  const s10 = sectionById.get('s10');

  const objectiveClauses = s02 ? splitClausesFromMarkdown(s02.markdown) : [];
  const workedCase = lesson.cases.find((c) => c.mode === 'worked_example');
  const practiceCases = lesson.cases.filter((c) => c.mode === 'practice');

  let workedExampleTotalUnpaidLabel: string | null = null;
  let workedExampleDebtLabel: string | null = null;
  let workedExampleExcludedCount = 0;

  if (workedCase) {
    const summary = evaluateCaseRows(workedCase.rows);
    workedExampleTotalUnpaidLabel = formatVndMillions(summary.totalUnpaidVnd);
    workedExampleDebtLabel = formatVndMillions(workedCase.expectedDebtVnd);
    workedExampleExcludedCount = summary.rows.filter((r) => !r.isEligible).length;
  }

  return {
    coreTakeaway: s10 ? extractFirstBoldOrSentence(s10.markdown) : null,
    objectivesCount: objectiveClauses.length,
    firstObjectivePreview: objectiveClauses[0] ?? null,
    diagramTitle: lesson.diagram?.title ?? null,
    diagramStepCount: lesson.diagram?.steps.length ?? 0,
    workedExampleTitle: workedCase?.title ?? null,
    workedExampleTotalUnpaidLabel,
    workedExampleDebtLabel,
    workedExampleExcludedCount,
    flashcardCount: lesson.flashcards.length,
    quizCount: lesson.quiz.length,
    practiceCount: practiceCases.length,
    reviewIntervalsLabel: lesson.review.intervalDays.map((d) => `D${d}`).join(' · '),
  };
}
