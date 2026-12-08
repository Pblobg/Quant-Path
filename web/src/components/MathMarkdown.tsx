import { useMemo } from 'react';
import { escapeHtml, renderLatexToHtml } from '../utils/katexRender';

interface MathMarkdownProps {
  content: string;
  className?: string;
  /** Render inline phrasing content (`<span>`) safe inside `<p>`, `<button>`, and headings. */
  inline?: boolean;
}

/**
 * Renders inline markdown + inline KaTeX ($...$) + inline code (`...`) safely to HTML.
 * Markdown links ([text](url)) are intentionally not converted to <a> elements so no
 * javascript:/data:/vbscript: URIs can ever be emitted.
 */
export function renderInline(raw: string): string {
  // Strip null bytes up front so untrusted text can never spoof internal token placeholders.
  let s = raw.replace(/\u0000/g, '');

  // Tokenize inline code and math first so their internals aren't mangled by bold/italic regexes.
  // Every stored token must already be safe HTML (HTML-escaped or trust:false KaTeX output).
  const tokens: string[] = [];
  const placeholder = (idx: number) => `\u0000TOK${idx}\u0000`;

  // 1. Inline code: `...` (escaped before wrapping in <code>)
  s = s.replace(/`([^`]+)`/g, (_m, code: string) => {
    const idx = tokens.length;
    tokens.push(`<code>${escapeHtml(code)}</code>`);
    return placeholder(idx);
  });

  // 2. Inline block-style math $$...$$ appearing inside a single line
  s = s.replace(/\$\$(.+?)\$\$/g, (_m, tex: string) => {
    const idx = tokens.length;
    tokens.push(`<span class="math-inline-display">${renderLatexToHtml(tex, true)}</span>`);
    return placeholder(idx);
  });

  // 3. Inline math $...$ (avoid matching currency like "$100 to $200" by checking leading/trailing spaces)
  s = s.replace(/(?<!\\)\$(?!\s)((?:\\.|[^$\\])+?)(?<!\s)\$/g, (_m, tex: string) => {
    const idx = tokens.length;
    tokens.push(renderLatexToHtml(tex, false));
    return placeholder(idx);
  });

  // 4. Escape ALL remaining plain-text HTML characters BEFORE emitting any markdown tags
  s = escapeHtml(s);

  // 5. Unescape literal \$
  s = s.replace(/\\\$/g, '$');

  // 6. Bold **...** (operates strictly on already-escaped text and verified placeholders)
  s = s.replace(/\*\*([^*]+)\*\*/g, (_m, inner: string) => `<strong>${inner}</strong>`);

  // 7. Italic *...* (single asterisk, operates strictly on already-escaped text and placeholders)
  s = s.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, (_m, inner: string) => `<em>${inner}</em>`);

  // 8. Restore tokens with strict index bounds checking
  s = s.replace(/\u0000TOK(\d+)\u0000/g, (_m, i: string) => {
    const idx = Number(i);
    return Number.isInteger(idx) && idx >= 0 && idx < tokens.length ? tokens[idx] : '';
  });

  return s;
}

export type ListItemPart =
  | { kind: 'text'; text: string }
  | { kind: 'math'; latex: string };

export type BlockNode =
  | { kind: 'heading'; level: 2 | 3 | 4; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'math'; latex: string }
  | { kind: 'code'; lang: string; code: string }
  | { kind: 'quote'; text: string }
  | { kind: 'ul'; items: ListItemPart[][] }
  | { kind: 'ol'; start: number; items: ListItemPart[][] }
  | { kind: 'table'; headers: string[]; rows: string[][] };

function leadingIndent(line: string): number {
  const m = line.match(/^\s*/);
  return m ? m[0].length : 0;
}

function readDisplayMathBlock(lines: string[], startIdx: number): { latex: string; nextIdx: number } {
  const trimmed = lines[startIdx].trim();
  if (trimmed.endsWith('$$') && trimmed.length > 4) {
    return { latex: trimmed.slice(2, -2).trim(), nextIdx: startIdx + 1 };
  }
  const mathLines: string[] = [];
  const firstRest = trimmed.slice(2).trim();
  if (firstRest) mathLines.push(firstRest);
  let i = startIdx + 1;
  while (i < lines.length) {
    const cur = lines[i].trim();
    if (cur.endsWith('$$')) {
      const before = cur.slice(0, -2).trim();
      if (before) mathLines.push(before);
      i++;
      break;
    }
    mathLines.push(lines[i]);
    i++;
  }
  return { latex: mathLines.join('\n').trim(), nextIdx: i };
}

function appendItemText(parts: ListItemPart[], text: string): void {
  const last = parts[parts.length - 1];
  if (last && last.kind === 'text') {
    last.text = `${last.text} ${text}`;
  } else {
    parts.push({ kind: 'text', text });
  }
}

function parseListBlock(
  lines: string[],
  startIdx: number,
  ordered: boolean
): { block: BlockNode; nextIdx: number } {
  const markerRe = ordered ? /^(\d+)\.\s+(.*)$/ : /^[-*+]\s+(.*)$/;
  const otherMarkerRe = ordered ? /^[-*+]\s+/ : /^\d+\.\s+/;
  const baseIndent = leadingIndent(lines[startIdx]);
  const firstMatch = lines[startIdx].trim().match(markerRe);
  const startNum = ordered && firstMatch ? Math.max(1, parseInt(firstMatch[1], 10)) : 1;

  const items: ListItemPart[][] = [];
  let i = startIdx;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();
    const match = trimmed.match(markerRe);
    if (!match) break;

    const itemText = ordered ? match[2] : match[1];
    const parts: ListItemPart[] = [{ kind: 'text', text: itemText }];
    i++;

    // Attach indented continuation lines and display-math blocks to this <li>
    while (i < lines.length) {
      const curRaw = lines[i];
      const curTrim = curRaw.trim();

      if (curTrim === '') {
        // Peek past blank lines to keep loose lists and indented continuations grouped
        let j = i + 1;
        while (j < lines.length && lines[j].trim() === '') j++;
        if (j >= lines.length) break;
        const nextRaw = lines[j];
        const nextTrim = nextRaw.trim();
        const nextIndent = leadingIndent(nextRaw);

        if (nextIndent >= baseIndent + 2) {
          if (nextTrim.startsWith('$$')) {
            const { latex, nextIdx } = readDisplayMathBlock(lines, j);
            parts.push({ kind: 'math', latex });
            i = nextIdx;
            continue;
          }
          if (
            !nextTrim.startsWith('```') &&
            !nextTrim.startsWith('#') &&
            !nextTrim.startsWith('>') &&
            !markerRe.test(nextTrim) &&
            !otherMarkerRe.test(nextTrim)
          ) {
            appendItemText(parts, nextTrim);
            i = j + 1;
            continue;
          }
        }
        if (nextIndent <= baseIndent + 1 && markerRe.test(nextTrim)) {
          i = j;
        }
        break;
      }

      const curIndent = leadingIndent(curRaw);

      // Next item of the same list starts here
      if (curIndent <= baseIndent + 1 && markerRe.test(curTrim)) {
        break;
      }
      // Switch to other list kind or structural block at base indentation
      if (
        curIndent <= baseIndent + 1 &&
        (otherMarkerRe.test(curTrim) ||
          curTrim.startsWith('```') ||
          curTrim.startsWith('#') ||
          curTrim.startsWith('>'))
      ) {
        break;
      }

      // Display math block immediately inside or following a list item
      if (curTrim.startsWith('$$')) {
        const { latex, nextIdx } = readDisplayMathBlock(lines, i);
        parts.push({ kind: 'math', latex });
        i = nextIdx;
        continue;
      }

      // Indented prose continuation inside the current list item
      if (
        curIndent >= baseIndent + 2 &&
        !curTrim.startsWith('```') &&
        !curTrim.startsWith('#') &&
        !curTrim.startsWith('>')
      ) {
        appendItemText(parts, curTrim);
        i++;
        continue;
      }

      // Unindented plain prose ends the list
      break;
    }

    items.push(parts);
  }

  const block: BlockNode = ordered
    ? { kind: 'ol', start: startNum, items }
    : { kind: 'ul', items };
  return { block, nextIdx: i };
}

export function parseMarkdownBlocks(source: string): BlockNode[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const blocks: BlockNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block ```
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // skip closing ```
      blocks.push({ kind: 'code', lang, code: codeLines.join('\n') });
      continue;
    }

    // Block math $$ ... $$
    if (trimmed.startsWith('$$')) {
      const { latex, nextIdx } = readDisplayMathBlock(lines, i);
      blocks.push({ kind: 'math', latex });
      i = nextIdx;
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const rawLevel = headingMatch[1].length;
      const level = (rawLevel <= 2 ? 2 : rawLevel === 3 ? 3 : 4) as 2 | 3 | 4;
      blocks.push({ kind: 'heading', level, text: headingMatch[2].trim() });
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({ kind: 'quote', text: qLines.join(' ') });
      continue;
    }

    // Markdown table: current line has | and next line is separator |---|
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1].trim())
    ) {
      const splitRow = (row: string) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => cell.trim());

      const headers = splitRow(trimmed);
      i += 2; // skip header + separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        rows.push(splitRow(lines[i]));
        i++;
      }
      blocks.push({ kind: 'table', headers, rows });
      continue;
    }

    // Unordered list (preserving nested $$ display math & indented continuations)
    if (/^[-*+]\s+/.test(trimmed)) {
      const { block, nextIdx } = parseListBlock(lines, i, false);
      blocks.push(block);
      i = nextIdx;
      continue;
    }

    // Ordered list (preserving numbering across $$ display math & indented continuations)
    if (/^\d+\.\s+/.test(trimmed)) {
      const { block, nextIdx } = parseListBlock(lines, i, true);
      blocks.push(block);
      i = nextIdx;
      continue;
    }

    // Paragraph: gather contiguous plain lines
    const pLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('$$') &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('>') &&
      !/^[-*+]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      pLines.push(lines[i].trim());
      i++;
    }
    if (pLines.length > 0) {
      blocks.push({ kind: 'paragraph', text: pLines.join(' ') });
    } else {
      i++;
    }
  }

  return blocks;
}

function renderListItemParts(parts: ListItemPart[]) {
  if (parts.length === 1 && parts[0].kind === 'text') {
    return <span dangerouslySetInnerHTML={{ __html: renderInline(parts[0].text) }} />;
  }
  return parts.map((part, pIdx) =>
    part.kind === 'math' ? (
      <div
        key={pIdx}
        className="math-display-block"
        dangerouslySetInnerHTML={{ __html: renderLatexToHtml(part.latex, true) }}
      />
    ) : (
      <span
        key={pIdx}
        style={pIdx > 0 ? { display: 'block', marginTop: 4 } : undefined}
        dangerouslySetInnerHTML={{ __html: renderInline(part.text) }}
      />
    )
  );
}

export function MathMarkdown({ content, className, inline = false }: MathMarkdownProps) {
  const inlineHtml = useMemo(
    () => (inline ? renderInline(content || '') : ''),
    [content, inline]
  );
  const blocks = useMemo(
    () => (inline ? [] : parseMarkdownBlocks(content || '')),
    [content, inline]
  );

  if (inline) {
    return (
      <span
        className={className ? `prose-inline ${className}` : 'prose-inline'}
        dangerouslySetInnerHTML={{ __html: inlineHtml }}
      />
    );
  }

  return (
    <div className={className ? `prose ${className}` : 'prose'}>
      {blocks.map((block, idx) => {
        switch (block.kind) {
          case 'heading': {
            const html = renderInline(block.text);
            if (block.level === 2) {
              return <h2 key={idx} dangerouslySetInnerHTML={{ __html: html }} />;
            }
            if (block.level === 3) {
              return <h3 key={idx} dangerouslySetInnerHTML={{ __html: html }} />;
            }
            return <h4 key={idx} dangerouslySetInnerHTML={{ __html: html }} />;
          }
          case 'math':
            return (
              <div
                key={idx}
                className="math-display-block"
                dangerouslySetInnerHTML={{ __html: renderLatexToHtml(block.latex, true) }}
              />
            );
          case 'code':
            return (
              <pre key={idx}>
                <code>{block.code}</code>
              </pre>
            );
          case 'quote':
            return (
              <blockquote
                key={idx}
                dangerouslySetInnerHTML={{ __html: renderInline(block.text) }}
              />
            );
          case 'ul':
            return (
              <ul key={idx}>
                {block.items.map((parts, j) => (
                  <li key={j}>{renderListItemParts(parts)}</li>
                ))}
              </ul>
            );
          case 'ol':
            return (
              <ol key={idx} start={block.start !== 1 ? block.start : undefined}>
                {block.items.map((parts, j) => (
                  <li key={j}>{renderListItemParts(parts)}</li>
                ))}
              </ol>
            );
          case 'table':
            return (
              <div key={idx} className="prose-table-wrap">
                <table>
                  <thead>
                    <tr>
                      {block.headers.map((h, j) => (
                        <th key={j} dangerouslySetInnerHTML={{ __html: renderInline(h) }} />
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, r) => (
                      <tr key={r}>
                        {row.map((cell, c) => (
                          <td key={c} dangerouslySetInnerHTML={{ __html: renderInline(cell) }} />
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case 'paragraph':
          default:
            return (
              <p
                key={idx}
                dangerouslySetInnerHTML={{ __html: renderInline(block.text) }}
              />
            );
        }
      })}
    </div>
  );
}
