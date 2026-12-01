import React from 'react';
import { ExternalLink } from 'lucide-react';
import { isSafeHttpsUrl } from '../domain/video';

interface SafeMarkdownProps {
  content: string;
  className?: string;
}

type Block =
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'code'; code: string }
  | {
      type: 'table';
      headers: string[];
      alignments: Array<'left' | 'right' | 'center'>;
      rows: string[][];
    };

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((cell) => /^:?-{2,}:?$/.test(cell));
}

function parseAlignments(line: string): Array<'left' | 'right' | 'center'> {
  return splitTableRow(line).map((cell) => {
    const starts = cell.startsWith(':');
    const ends = cell.endsWith(':');
    if (starts && ends) return 'center';
    if (ends) return 'right';
    return 'left';
  });
}

function parseBlocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && lines[i].trim().startsWith('```')) {
        i += 1;
      }
      blocks.push({ type: 'code', code: codeLines.join('\n') });
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      blocks.push({ type: 'heading', level, text: headingMatch[2].trim() });
      i += 1;
      continue;
    }

    // GFM Table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(trimmed);
      const alignments = parseAlignments(lines[i + 1]);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      blocks.push({ type: 'table', headers, alignments, rows });
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Paragraph (collect contiguous plain lines until blank line or structural marker)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !/^#{1,3}\s+/.test(lines[i].trim()) &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !(lines[i].trim().includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', text: paraLines.join('\n') });
    }
  }

  return blocks;
}

/**
 * Gently highlights Vietnamese legal article/clause locators in plain text
 * using clean typographic color emphasis (no boxes or pills, verbatim text preserved).
 */
function renderPlainWithLegalCitations(text: string, keyPrefix: string): React.ReactNode[] {
  const citationRegex =
    /((?:điểm\s+[a-zđ]\s+)?(?:khoản\s+\d+(?:[–-]\d+)?\s+)?Điều\s+\d+(?:\s+khoản\s+\d+(?:[–-]\d+)?(?:\s+điểm\s+[a-zđ])?)?|khoản\s+\d+(?:[–-]\d+)?|\bk\.\d+(?:[–-]\d+)?)/g;
  const parts: React.ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = citationRegex.exec(text)) !== null) {
    if (match.index > last) {
      parts.push(text.slice(last, match.index));
    }
    parts.push(
      <span key={`${keyPrefix}-leg-${idx++}`} className="font-medium text-brand">
        {match[0]}
      </span>
    );
    last = match.index + match[0].length;
  }

  if (last < text.length) {
    parts.push(text.slice(last));
  }

  return parts.length > 0 ? parts : [text];
}

/**
 * Safely renders inline markdown tokens without any raw HTML injection.
 * Only https:// URLs are rendered as links; javascript:, data:, http: remain inert text.
 */
function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const tokenRegex =
    /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\)|https:\/\/[^\s)\],;]+)/g;
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(
        ...renderPlainWithLegalCitations(
          text.slice(lastIndex, match.index),
          `${keyPrefix}-p-${idx++}`
        )
      );
    }

    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;

    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong
          key={key}
          className="font-semibold text-ink rounded-[5px] bg-brand-soft/75 px-1.5 py-0.5"
        >
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="rounded-md bg-surface-subtle px-1.5 py-0.5 font-mono text-[0.88em] text-ink border border-line"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch) {
        const label = linkMatch[1];
        const rawUrl = linkMatch[2].trim();
        if (isSafeHttpsUrl(rawUrl)) {
          nodes.push(
            <a
              key={key}
              href={rawUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-brand underline decoration-brand/35 underline-offset-3 hover:text-brand-hover hover:decoration-brand break-all"
            >
              <span>{label}</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </a>
          );
        } else {
          // Non-HTTPS URLs (e.g. javascript:, data:, http:) are strictly neutralized
          nodes.push(<span key={key}>{label}</span>);
        }
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith('https://')) {
      let cleanUrl = token;
      let trailing = '';
      while (cleanUrl.length > 8 && /[.)]$/.test(cleanUrl)) {
        trailing = cleanUrl.slice(-1) + trailing;
        cleanUrl = cleanUrl.slice(0, -1);
      }
      if (isSafeHttpsUrl(cleanUrl)) {
        nodes.push(
          <React.Fragment key={key}>
            <a
              href={cleanUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-brand underline decoration-brand/35 underline-offset-3 hover:text-brand-hover hover:decoration-brand break-all"
            >
              <span>{cleanUrl}</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </a>
            {trailing}
          </React.Fragment>
        );
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(token);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(...renderPlainWithLegalCitations(text.slice(lastIndex), `${keyPrefix}-tail`));
  }

  return nodes;
}

export const SafeMarkdown: React.FC<SafeMarkdownProps> = ({ content, className = '' }) => {
  const blocks = React.useMemo(() => parseBlocks(content), [content]);

  return (
    <div className={`space-y-4 text-[15.5px] sm:text-[16.5px] leading-[1.78] text-ink ${className}`}>
      {blocks.map((block, index) => {
        const key = `md-${index}`;
        if (block.type === 'heading') {
          if (block.level === 1) {
            return (
              <h2
                key={key}
                className="font-editorial text-xl sm:text-2xl font-bold tracking-tight text-ink pt-1"
              >
                {renderInline(block.text, key)}
              </h2>
            );
          }
          if (block.level === 2) {
            return (
              <h3 key={key} className="text-lg sm:text-xl font-bold text-ink pt-2">
                {renderInline(block.text, key)}
              </h3>
            );
          }
          return (
            <h4 key={key} className="text-base sm:text-lg font-semibold text-ink pt-1">
              {renderInline(block.text, key)}
            </h4>
          );
        }

        if (block.type === 'paragraph') {
          const lines = block.text.split('\n');
          return (
            <p key={key} className="max-w-[70ch] text-ink/95">
              {lines.map((line, lIdx) => (
                <React.Fragment key={`${key}-l-${lIdx}`}>
                  {lIdx > 0 && <br />}
                  {renderInline(line, `${key}-l-${lIdx}`)}
                </React.Fragment>
              ))}
            </p>
          );
        }

        if (block.type === 'ul') {
          return (
            <ul key={key} className="max-w-[70ch] space-y-3 pl-5 list-disc marker:text-brand">
              {block.items.map((item, iIdx) => (
                <li key={`${key}-li-${iIdx}`} className="pl-1.5 text-ink/95">
                  {renderInline(item, `${key}-li-${iIdx}`)}
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === 'ol') {
          return (
            <ol
              key={key}
              className="max-w-[70ch] space-y-3 pl-6 list-decimal marker:font-bold marker:text-brand"
            >
              {block.items.map((item, iIdx) => (
                <li key={`${key}-oli-${iIdx}`} className="pl-1.5 text-ink/95">
                  {renderInline(item, `${key}-oli-${iIdx}`)}
                </li>
              ))}
            </ol>
          );
        }

        if (block.type === 'code') {
          return (
            <pre
              key={key}
              className="overflow-x-auto rounded-2xl border border-brand/20 bg-brand-soft/35 p-4 sm:p-5 font-mono text-[13.5px] sm:text-[14.5px] leading-[1.7] text-ink"
            >
              <code>{block.code}</code>
            </pre>
          );
        }

        if (block.type === 'table') {
          return (
            <div key={key} className="space-y-3 pt-1">
              {/* Desktop & tablet clean textbook table */}
              <div className="hidden sm:block overflow-x-auto rounded-2xl border border-line bg-surface">
                <table className="w-full border-collapse text-left text-[15px]">
                  <thead>
                    <tr className="border-b border-line bg-surface-subtle">
                      {block.headers.map((header, hIdx) => {
                        const align = block.alignments[hIdx] ?? 'left';
                        return (
                          <th
                            key={`${key}-th-${hIdx}`}
                            className={`px-4 py-3.5 text-xs uppercase tracking-wider font-bold text-muted ${
                              align === 'right'
                                ? 'text-right'
                                : align === 'center'
                                ? 'text-center'
                                : 'text-left'
                            }`}
                          >
                            {renderInline(header, `${key}-th-${hIdx}`)}
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {block.rows.map((row, rIdx) => (
                      <tr
                        key={`${key}-tr-${rIdx}`}
                        className={`align-top transition-colors hover:bg-brand-soft/20 ${
                          rIdx % 2 === 1 ? 'bg-canvas/45' : 'bg-surface'
                        }`}
                      >
                        {block.headers.map((_, cIdx) => {
                          const cell = row[cIdx] ?? '';
                          const align = block.alignments[cIdx] ?? 'left';
                          return (
                            <td
                              key={`${key}-td-${rIdx}-${cIdx}`}
                              className={`px-4 py-3.5 leading-relaxed ${
                                cIdx === 0 ? 'font-semibold text-ink' : 'text-ink/90'
                              } ${
                                align === 'right'
                                  ? 'text-right tabular-nums font-semibold'
                                  : align === 'center'
                                  ? 'text-center'
                                  : 'text-left'
                              }`}
                            >
                              {renderInline(cell, `${key}-td-${rIdx}-${cIdx}`)}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile responsive definition-list layout so tables stay effortlessly legible */}
              <div className="sm:hidden divide-y divide-line rounded-2xl border border-line bg-surface overflow-hidden">
                {block.rows.map((row, rIdx) => (
                  <div
                    key={`${key}-mcard-${rIdx}`}
                    className={`p-4 space-y-2 ${rIdx % 2 === 1 ? 'bg-canvas/50' : 'bg-surface'}`}
                  >
                    {block.headers.map((header, cIdx) => (
                      <div key={`${key}-mfield-${rIdx}-${cIdx}`} className="text-[14.5px] leading-relaxed">
                        <span className="text-xs font-semibold uppercase tracking-wide text-muted block">
                          {header}
                        </span>
                        <span
                          className={`tabular-nums ${
                            cIdx === 0 ? 'font-semibold text-ink' : 'text-ink/90'
                          }`}
                        >
                          {renderInline(row[cIdx] ?? '', `${key}-mval-${rIdx}-${cIdx}`)}
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          );
        }

        return null;
      })}
    </div>
  );
};
