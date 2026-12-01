import type { LessonPackage, LessonReference, LessonSource } from '../content/types';
import type { ResolvedReference } from '../content/referenceResolver';

export interface StructuredReferenceDocument {
  documentTitle: string;
  documentCategory: string;
  relevanceLabel: string;
  citedInSections: string[];
  summaryText: string;
  keyExcerptHeading: string | null;
  keyExcerptText: string | null;
  fullTextParagraphs: Array<{ kind: 'heading' | 'clause' | 'paragraph'; text: string }>;
  applicationNotes: string[];
  isMarkdownSource: boolean;
}

/**
 * Maps internal source IDs/filenames into clean, student-friendly Vietnamese document names
 * without altering any underlying source text.
 */
export function getFriendlySourceTitle(source: LessonSource, lesson: LessonPackage): string {
  if (source.id === 'legal') {
    return `Văn bản pháp lý — ${lesson.scope}`;
  }
  if (source.id === 'lesson') {
    return `Tài liệu bài giảng gốc — ${lesson.id}`;
  }
  if (source.id === 'answers') {
    return `Đáp án & hướng dẫn tự luyện — ${lesson.id}`;
  }
  return source.title.replace(/^\d+_/, '').replace(/\.(md|txt)$/i, '').replace(/_/g, ' ');
}

export function getFriendlySourceCategory(sourceId: string): string {
  if (sourceId === 'legal') return 'Văn bản pháp luật đối chiếu';
  if (sourceId === 'lesson') return 'Giáo trình & tình huống học tập';
  if (sourceId === 'answers') return 'Tài liệu đáp án tự luyện';
  return 'Tài liệu tham khảo';
}

function splitParagraphs(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * Extracts the exact relevant clause or section from source.text for a given reference
 * strictly from the existing archived text (zero invented prose).
 */
function extractKeyExcerpt(
  reference: LessonReference,
  source: LessonSource
): { heading: string | null; text: string | null } {
  const normalized = source.text.replace(/\r\n/g, '\n');

  // 1. Clause-level match in legal source (e.g. "Điều 4 khoản 4")
  const clauseMatch = /Điều\s+(\d+)\s+khoản\s+(\d+)/i.exec(reference.locator);
  if (clauseMatch && source.id === 'legal') {
    const articleNum = clauseMatch[1];
    const clauseNum = clauseMatch[2];
    const lines = normalized.split('\n');

    // Look for numbered verbatim clause line like "4. Tiền thuế nợ là..."
    const exactClauseLine = lines.find((l) =>
      new RegExp(`^${clauseNum}\\.\\s+`).test(l.trim())
    );
    if (exactClauseLine && articleNum === '4') {
      return {
        heading: `Trích nguyên văn Điều ${articleNum} khoản ${clauseNum}`,
        text: exactClauseLine.trim(),
      };
    }

    // Look for supplementary paraphrase paragraph mentioning the article (e.g. Điều 38 / Điều 39)
    const paragraphs = splitParagraphs(normalized);
    const matchingPara = paragraphs.find((p) =>
      new RegExp(`Điều\\s+${articleNum}`, 'i').test(p) &&
      !/^Nguồn chính:|^Đối chiếu bổ sung:/.test(p)
    );
    if (matchingPara) {
      return {
        heading: `Nội dung dẫn chiếu Điều ${articleNum}`,
        text: matchingPara,
      };
    }
  }

  // 2. Section-level match in lesson markdown source (e.g. "Mục 06", "Mục 04", "Mục 03", "Mục 08")
  const secMatch = /Mục\s+(\d{2})/i.exec(reference.locator);
  if (secMatch && source.id === 'lesson') {
    const secNum = secMatch[1];
    const regex = new RegExp(`##\\s+${secNum}\\.[^\\n]+\\n([\\s\\S]*?)(?=\\n##\\s+\\d{2}\\.|$)`);
    const found = regex.exec(normalized);
    if (found && found[1].trim()) {
      const firstBlock = found[1].trim().split('\n\n')[0]?.trim() ?? found[1].trim();
      return {
        heading: `Trích từ mục ${secNum} trong bài giảng`,
        text: firstBlock,
      };
    }
  }

  // 3. Answer source match (e.g. "Đáp án mục 08", "Đáp án mục 09")
  const ansMatch = /mục\s+(\d{2})/i.exec(reference.locator);
  if (ansMatch && source.id === 'answers') {
    const num = ansMatch[1];
    const line = normalized
      .split('\n')
      .find((l) => new RegExp(`^Bài\\s+${num}:`, 'i').test(l.trim()));
    if (line) {
      return {
        heading: `Nội dung đáp án mục ${num}`,
        text: line.trim(),
      };
    }
  }

  return { heading: null, text: null };
}

/**
 * Separates source body into clean structured paragraphs & application notes
 * strictly from the archived source text (never modifies or omits legal text).
 */
function parseStructuredSourceBody(source: LessonSource): {
  paragraphs: Array<{ kind: 'heading' | 'clause' | 'paragraph'; text: string }>;
  applicationNotes: string[];
} {
  const rawParagraphs = splitParagraphs(source.text);
  const paragraphs: Array<{ kind: 'heading' | 'clause' | 'paragraph'; text: string }> = [];
  const applicationNotes: string[] = [];

  for (const block of rawParagraphs) {
    // Capture source scope / effective-date / disclaimer lines as structured application notes
    if (
      /^Nguồn chính:/i.test(block) ||
      /^Đối chiếu bổ sung:/i.test(block) ||
      /^Chỉ mở sau khi tự trả lời/i.test(block)
    ) {
      const lines = block
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      applicationNotes.push(...lines);
      continue;
    }

    // Skip duplicate internal title banner line already shown in header
    if (/^Diệu Tâm Academy\s*\|/i.test(block) || /^QLT-\d+\s*[—-]/i.test(block)) {
      continue;
    }

    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    for (const line of lines) {
      if (/^Điều\s+\d+\./i.test(line) || /^Dẫn chiếu bổ trợ/i.test(line)) {
        paragraphs.push({ kind: 'heading', text: line });
      } else if (/^\d+\.\s+/.test(line)) {
        paragraphs.push({ kind: 'clause', text: line });
      } else {
        paragraphs.push({ kind: 'paragraph', text: line });
      }
    }
  }

  return { paragraphs, applicationNotes };
}

/**
 * Builds a clean, publication-grade reference document view model strictly from LessonPackage data.
 */
export function buildStructuredReferenceDocument(
  lesson: LessonPackage,
  resolved: ResolvedReference
): StructuredReferenceDocument {
  const { reference, source, kindLabel, kindNote } = resolved;

  const citedInSections = lesson.sections
    .filter((s) => s.refs.includes(reference.id))
    .map((s, _idx) => s.title);

  const relevanceLabel =
    reference.kind === 'verbatim'
      ? 'Căn cứ trực tiếp của bài học'
      : reference.kind === 'paraphrase'
      ? 'Tài liệu bổ trợ & dẫn chiếu liên quan'
      : reference.kind === 'illustration'
      ? 'Tình huống minh họa trong bài'
      : 'Hướng dẫn tự luyện & đối chiếu';

  const documentTitle = source
    ? getFriendlySourceTitle(source, lesson)
    : reference.locator;

  const documentCategory = source
    ? getFriendlySourceCategory(source.id)
    : kindLabel;

  if (!source) {
    return {
      documentTitle,
      documentCategory,
      relevanceLabel,
      citedInSections,
      summaryText: kindNote,
      keyExcerptHeading: null,
      keyExcerptText: null,
      fullTextParagraphs: [],
      applicationNotes: [],
      isMarkdownSource: false,
    };
  }

  const excerpt = extractKeyExcerpt(reference, source);
  const parsed = parseStructuredSourceBody(source);
  const isMarkdownSource = source.title.toLowerCase().endsWith('.md');

  return {
    documentTitle,
    documentCategory,
    relevanceLabel,
    citedInSections,
    summaryText: kindNote,
    keyExcerptHeading: excerpt.heading,
    keyExcerptText: excerpt.text,
    fullTextParagraphs: parsed.paragraphs,
    applicationNotes: parsed.applicationNotes,
    isMarkdownSource,
  };
}
