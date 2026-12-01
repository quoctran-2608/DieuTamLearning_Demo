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
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;

    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong
          key={key}
          className="font-semibold text-ink rounded-[4px] bg-brand-soft/60 px-1 py-0.5"
        >
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono text-[0.9em] text-ink border border-line"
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
              className="inline-flex items-center gap-1 font-medium text-brand underline decoration-brand/40 underline-offset-2 hover:text-brand-hover hover:decoration-brand break-all"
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
              className="inline-flex items-center gap-1 font-medium text-brand underline decoration-brand/40 underline-offset-2 hover:text-brand-hover hover:decoration-brand break-all"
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
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

export const SafeMarkdown: React.FC<SafeMarkdownProps> = ({ content, className = '' }) => {
  const blocks = React.useMemo(() => parseBlocks(content), [content]);

  return (
    <div className={`space-y-4 text-[16px] sm:text-[17px] leading-[1.65] text-ink ${className}`}>
      {blocks.map((block, index) => {
        const key = `md-${index}`;
        if (block.type === 'heading') {
          if (block.level === 1) {
            return (
              <h2 key={key} className="text-xl sm:text-2xl font-bold tracking-tight text-ink">
                {renderInline(block.text, key)}
              </h2>
            );
          }
          if (block.level === 2) {
            return (
              <h3 key={key} className="text-lg sm:text-xl font-semibold text-ink pt-1">
                {renderInline(block.text, key)}
              </h3>
            );
          }
          return (
            <h4 key={key} className="text-base sm:text-lg font-semibold text-ink">
              {renderInline(block.text, key)}
            </h4>
          );
        }

        if (block.type === 'paragraph') {
          const lines = block.text.split('\n');
          return (
            <p key={key} className="text-ink/95">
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
            <ul key={key} className="space-y-2.5 pl-5 list-disc marker:text-brand">
              {block.items.map((item, iIdx) => (
                <li key={`${key}-li-${iIdx}`} className="pl-1">
                  {renderInline(item, `${key}-li-${iIdx}`)}
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === 'ol') {
          return (
            <ol key={key} className="space-y-2.5 pl-6 list-decimal marker:font-semibold marker:text-brand">
              {block.items.map((item, iIdx) => (
                <li key={`${key}-oli-${iIdx}`} className="pl-1">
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
              className="overflow-x-auto rounded-xl border border-line bg-surface-subtle p-4 font-mono text-[14px] leading-relaxed text-ink"
            >
              <code>{block.code}</code>
            </pre>
          );
        }

        if (block.type === 'table') {
          return (
            <div key={key} className="space-y-3">
              {/* Desktop & tablet table */}
              <div className="hidden sm:block overflow-x-auto rounded-xl border border-line bg-surface">
                <table className="w-full border-collapse text-left text-[15px]">
                  <thead>
                    <tr className="border-b border-line bg-surface-subtle">
                      {block.headers.map((header, hIdx) => {
                        const align = block.alignments[hIdx] ?? 'left';
                        return (
                          <th
                            key={`${key}-th-${hIdx}`}
                            className={`px-4 py-3 font-semibold text-ink ${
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
                      <tr key={`${key}-tr-${rIdx}`} className="align-top">
                        {block.headers.map((_, cIdx) => {
                          const cell = row[cIdx] ?? '';
                          const align = block.alignments[cIdx] ?? 'left';
                          return (
                            <td
                              key={`${key}-td-${rIdx}-${cIdx}`}
                              className={`px-4 py-3 text-ink/90 ${
                                align === 'right'
                                  ? 'text-right tabular-nums font-medium'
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

              {/* Mobile card-list rendering so long tables never clip or overflow */}
              <div className="sm:hidden space-y-3">
                {block.rows.map((row, rIdx) => (
                  <div
                    key={`${key}-mcard-${rIdx}`}
                    className="rounded-xl border border-line bg-surface-subtle p-4 space-y-2"
                  >
                    {block.headers.map((header, cIdx) => (
                      <div key={`${key}-mfield-${rIdx}-${cIdx}`} className="text-[15px]">
                        <div className="text-xs font-semibold text-muted">{header}</div>
                        <div className="text-ink tabular-nums">
                          {renderInline(row[cIdx] ?? '', `${key}-mval-${rIdx}-${cIdx}`)}
                        </div>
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
