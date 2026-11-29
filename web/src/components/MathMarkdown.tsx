import { useMemo } from 'react';
import { escapeHtml, renderLatexToHtml } from '../utils/katexRender';

interface MathMarkdownProps {
  content: string;
  className?: string;
}

/**
 * Renders inline markdown + inline KaTeX ($...$) + inline code (`...`) safely to HTML.
 * Markdown links ([text](url)) are intentionally not converted to <a> elements so no
 * javascript:/data:/vbscript: URIs can ever be emitted.
 */
function renderInline(raw: string): string {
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

type BlockNode =
  | { kind: 'heading'; level: 2 | 3 | 4; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'math'; latex: string }
  | { kind: 'code'; lang: string; code: string }
  | { kind: 'quote'; text: string }
  | { kind: 'ul'; items: string[] }
  | { kind: 'ol'; items: string[] }
  | { kind: 'table'; headers: string[]; rows: string[][] };

function parseMarkdownBlocks(source: string): BlockNode[] {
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
      if (trimmed.endsWith('$$') && trimmed.length > 4) {
        blocks.push({ kind: 'math', latex: trimmed.slice(2, -2).trim() });
        i++;
        continue;
      }
      const mathLines: string[] = [];
      const firstRest = trimmed.slice(2).trim();
      if (firstRest) mathLines.push(firstRest);
      i++;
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
      blocks.push({ kind: 'math', latex: mathLines.join('\n').trim() });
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

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
        i++;
      }
      blocks.push({ kind: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push({ kind: 'ol', items });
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

export function MathMarkdown({ content, className }: MathMarkdownProps) {
  const blocks = useMemo(() => parseMarkdownBlocks(content || ''), [content]);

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
                {block.items.map((item, j) => (
                  <li key={j} dangerouslySetInnerHTML={{ __html: renderInline(item) }} />
                ))}
              </ul>
            );
          case 'ol':
            return (
              <ol key={idx}>
                {block.items.map((item, j) => (
                  <li key={j} dangerouslySetInnerHTML={{ __html: renderInline(item) }} />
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
