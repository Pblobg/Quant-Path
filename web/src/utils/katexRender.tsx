import { useMemo } from 'react';
import katex from 'katex';

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderLatexToHtml(latex: string, displayMode = false): string {
  try {
    return katex.renderToString(latex.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
      maxExpand: 1000,
      maxSize: 20,
    });
  } catch {
    return escapeHtml(latex);
  }
}

interface MathProps {
  latex: string;
  className?: string;
}

export function MathInline({ latex, className }: MathProps) {
  const html = useMemo(() => renderLatexToHtml(latex, false), [latex]);
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function MathBlock({ latex, className }: MathProps) {
  const html = useMemo(() => renderLatexToHtml(latex, true), [latex]);
  return (
    <div
      className={className ? `math-display-block ${className}` : 'math-display-block'}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
