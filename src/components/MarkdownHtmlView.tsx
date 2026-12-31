import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DISCLAIMER_SUMMARY } from '../engine/engineeringDisclaimer';
import { DesignCalcsJumpTarget } from '../engine/designCalcsEngine';

interface MarkdownHtmlViewProps {
  markdown: string;
  scrollToTag?: string | null;
  scrollToSection?: DesignCalcsJumpTarget['section'] | null;
  scrollNonce?: number;
}

type TableAlign = 'left' | 'center' | 'right';

type MdBlock =
  | { type: 'heading'; level: number; text: string; id: string }
  | { type: 'paragraph'; text: string }
  | { type: 'hr' }
  | { type: 'blockquote'; lines: string[] }
  | { type: 'code'; lang: string; code: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'table'; headers: string[]; aligns: TableAlign[]; rows: string[][] };

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  const cells = trimmed
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

function parseMarkdownBlocks(md: string): MdBlock[] {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const blocks: MdBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();

    if (trimmed === '') {
      i++;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim().toLowerCase();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push({ type: 'code', lang, code: codeLines.join('\n') });
      continue;
    }

    // Heading
    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      const text = hMatch[2].trim();
      blocks.push({ type: 'heading', level: hMatch[1].length, text, id: slugify(text) });
      i++;
      continue;
    }

    // Horizontal rule
    if (/^[-*_]{3,}$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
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
      blocks.push({ type: 'blockquote', lines: qLines });
      continue;
    }

    // GFM Table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = parseTableCells(lines[i]);
      const sepCells = parseTableCells(lines[i + 1]);
      const aligns: TableAlign[] = sepCells.map((c) => {
        if (c.startsWith(':') && c.endsWith(':')) return 'center';
        if (c.endsWith(':')) return 'right';
        return 'left';
      });
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        rows.push(parseTableCells(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', headers, aligns, rows });
      continue;
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
        i++;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Paragraph
    const pLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('#') &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('>') &&
      !/^[-*+]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !(lines[i].trim().includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      pLines.push(lines[i].trim());
      i++;
    }
    blocks.push({ type: 'paragraph', text: pLines.join(' ') });
  }

  return blocks;
}

/**
 * Renders inline Markdown (`code`, **bold**, *italic*, [links](url)) as React nodes.
 */
function renderInlineReact(text: string): React.ReactNode[] {
  const tokenRegex = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)|\*[^*\n]+\*)/g;
  const nodes: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(text.slice(lastIdx, match.index));
    }
    const tok = match[0];
    if (tok.startsWith('`') && tok.endsWith('`')) {
      nodes.push(
        <code
          key={key++}
          className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700/80 text-cyan-300 font-mono text-[11px]"
        >
          {tok.slice(1, -1)}
        </code>
      );
    } else if (tok.startsWith('**') && tok.endsWith('**')) {
      nodes.push(
        <strong key={key++} className="font-semibold text-slate-50">
          {tok.slice(2, -2)}
        </strong>
      );
    } else if (tok.startsWith('[')) {
      const lm = tok.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (lm) {
        const [, label, href] = lm;
        const cleanHref = href.trim();
        if (cleanHref.startsWith('#')) {
          nodes.push(
            <a
              key={key++}
              href={cleanHref}
              className="text-cyan-300 hover:text-amber-300 underline decoration-cyan-700 font-medium"
            >
              {label}
            </a>
          );
        } else if (cleanHref.startsWith('http://') || cleanHref.startsWith('https://')) {
          nodes.push(
            <a
              key={key++}
              href={cleanHref}
              target="_blank"
              rel="noopener noreferrer"
              className="text-cyan-300 hover:text-amber-300 underline decoration-cyan-700"
            >
              {label}
            </a>
          );
        } else {
          nodes.push(
            <span key={key++} className="text-cyan-300 font-mono">
              {label}
            </span>
          );
        }
      }
    } else if (tok.startsWith('*') && tok.endsWith('*')) {
      nodes.push(
        <em key={key++} className="italic text-slate-300">
          {tok.slice(1, -1)}
        </em>
      );
    }
    lastIdx = match.index + tok.length;
  }

  if (lastIdx < text.length) {
    nodes.push(text.slice(lastIdx));
  }
  return nodes;
}

function renderInlineHtml(raw: string): string {
  let s = escapeHtml(raw);
  const codeSpans: string[] = [];
  s = s.replace(/`([^`]+)`/g, (_m, inner: string) => {
    const idx = codeSpans.length;
    codeSpans.push(`<code>${inner}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label: string, href: string) => {
    const cleanHref = href.trim();
    if (cleanHref.startsWith('#')) return `<a href="${cleanHref}">${label}</a>`;
    if (cleanHref.startsWith('http://') || cleanHref.startsWith('https://')) {
      return `<a href="${cleanHref}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    }
    return `<code>${label}</code>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:]|$)/g, '$1<em>$2</em>');
  s = s.replace(/\u0000CODE(\d+)\u0000/g, (_m, idxStr: string) => codeSpans[Number(idxStr)] ?? '');
  return s;
}

/**
 * Generates a standalone printable/shareable HTML document for download.
 */
export function buildStandaloneHtmlDocument(title: string, markdown: string): string {
  const blocks = parseMarkdownBlocks(markdown);
  const body = blocks
    .map((b) => {
      if (b.type === 'heading') return `<h${b.level} id="${b.id}">${renderInlineHtml(b.text)}</h${b.level}>`;
      if (b.type === 'paragraph') return `<p>${renderInlineHtml(b.text)}</p>`;
      if (b.type === 'hr') return '<hr />';
      if (b.type === 'blockquote') {
        return `<blockquote>${b.lines.map(renderInlineHtml).join('<br />')}</blockquote>`;
      }
      if (b.type === 'code') return `<pre><code>${escapeHtml(b.code)}</code></pre>`;
      if (b.type === 'ul') return `<ul>${b.items.map((it) => `<li>${renderInlineHtml(it)}</li>`).join('')}</ul>`;
      if (b.type === 'ol') return `<ol>${b.items.map((it) => `<li>${renderInlineHtml(it)}</li>`).join('')}</ol>`;
      const thead = b.headers
        .map((h, i) => `<th style="text-align:${b.aligns[i] ?? 'left'}">${renderInlineHtml(h)}</th>`)
        .join('');
      const tbody = b.rows
        .map(
          (row) =>
            `<tr>${b.headers
              .map((_, i) => `<td style="text-align:${b.aligns[i] ?? 'left'}">${renderInlineHtml(row[i] ?? '')}</td>`)
              .join('')}</tr>`
        )
        .join('');
      return `<table><thead><tr>${thead}</tr></thead><tbody>${tbody}</tbody></table>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(title)} — SuperChE Plant-as-Code</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0f172a; color: #e2e8f0; max-width: 1180px; margin: 0 auto; padding: 28px; line-height: 1.55; }
  h1 { font-size: 1.5rem; border-bottom: 1px solid #334155; padding-bottom: 8px; color: #f8fafc; }
  h2 { font-size: 1.15rem; border-bottom: 1px solid #1e293b; padding-bottom: 5px; margin-top: 24px; color: #67e8f9; }
  h3 { font-size: 1rem; margin-top: 16px; color: #f1f5f9; }
  table { width: 100%; border-collapse: collapse; margin: 14px 0; font-size: 12.5px; border: 1px solid #334155; }
  th { background: #1e293b; color: #cbd5e1; padding: 8px 10px; border: 1px solid #334155; font-family: ui-monospace, monospace; font-size: 11px; text-transform: uppercase; }
  td { padding: 7px 10px; border: 1px solid #1e293b; font-variant-numeric: tabular-nums; }
  tr:nth-child(even) td { background: rgba(30, 41, 59, 0.45); }
  code { background: #1e293b; color: #67e8f9; padding: 1px 5px; border-radius: 4px; font-family: ui-monospace, monospace; font-size: 11.5px; }
  pre { background: #020617; border: 1px solid #1e293b; padding: 12px; border-radius: 8px; overflow-x: auto; color: #6ee7b7; }
  blockquote { border-left: 4px solid #f59e0b; background: rgba(120, 53, 15, 0.25); padding: 10px 14px; margin: 12px 0; color: #fef3c7; }
  a { color: #67e8f9; }
  .disclaimer-banner { border: 1px solid #f59e0b; border-left: 4px solid #f59e0b; background: rgba(120, 53, 15, 0.3); color: #fef3c7; padding: 10px 14px; border-radius: 6px; margin: 0 0 18px 0; font-size: 12px; }
  @media print { body { background: #fff; color: #0f172a; } th { background: #f1f5f9; color: #0f172a; } td { border-color: #cbd5e1; } code { background: #f1f5f9; color: #0369a1; } .disclaimer-banner { background: #fffbeb; color: #78350f; border-color: #d97706; } }
</style>
</head>
<body>
<div class="disclaimer-banner"><strong>&ldquo;Not Engineering Advice&rdquo; Disclaimer:</strong> ${escapeHtml(DISCLAIMER_SUMMARY)}</div>
${body}
</body>
</html>`;
}

export const MarkdownHtmlView: React.FC<MarkdownHtmlViewProps> = ({
  markdown,
  scrollToTag,
  scrollToSection,
  scrollNonce,
}) => {
  const blocks = useMemo(() => parseMarkdownBlocks(markdown), [markdown]);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [highlightedBlockIdx, setHighlightedBlockIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!scrollNonce || (!scrollToTag && !scrollToSection)) return;

    const preferredSec =
      scrollToSection === 'HX_NTU'
        ? 1
        : scrollToSection === 'TRANSIENT_DAE'
        ? 2
        : scrollToSection === 'EQUIPMENT_CALCS'
        ? 3
        : scrollToSection === 'PIPING'
        ? 4
        : 0;

    let currentSec = 0;
    let targetIdx = -1;
    let fallbackIdx = -1;
    const tagLower = (scrollToTag ?? '').toLowerCase();
    const backtickTag = tagLower ? `\`${tagLower}\`` : '';

    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      if (b.type !== 'heading') continue;
      if (b.level === 2) {
        const m = /^(\d+)\./.exec(b.text.trim());
        if (m) currentSec = Number(m[1]);
        if (scrollToSection === 'PIPING' && currentSec === 4) {
          targetIdx = i;
          break;
        }
      }
      if (tagLower && b.level >= 3) {
        const txt = b.text.toLowerCase();
        if (txt.includes(backtickTag) || txt.includes(tagLower)) {
          if (currentSec === preferredSec) {
            targetIdx = i;
            break;
          }
          if (fallbackIdx === -1) fallbackIdx = i;
        }
      }
    }

    const finalIdx = targetIdx !== -1 ? targetIdx : fallbackIdx;
    if (finalIdx === -1) return;

    setHighlightedBlockIdx(finalIdx);
    const timer = window.setTimeout(() => {
      const el = containerRef.current?.querySelector(`[data-block-idx="${finalIdx}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
    const clearTimer = window.setTimeout(() => setHighlightedBlockIdx(null), 2600);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(clearTimer);
    };
  }, [blocks, scrollToTag, scrollToSection, scrollNonce]);

  return (
    <div ref={containerRef} className="p-5 max-h-[68vh] overflow-y-auto scroll-smooth space-y-3">
      {blocks.map((block, bIdx) => {
        if (block.type === 'heading') {
          const hlCls =
            highlightedBlockIdx === bIdx
              ? 'ring-2 ring-cyan-400/80 bg-cyan-500/15 rounded-md px-2 py-1 transition-all duration-300'
              : 'transition-all duration-300';
          if (block.level === 1) {
            return (
              <h1
                key={bIdx}
                id={block.id}
                data-block-idx={bIdx}
                className={`text-xl font-bold text-slate-50 border-b border-slate-700/80 pb-2 pt-1 ${hlCls}`}
              >
                {renderInlineReact(block.text)}
              </h1>
            );
          }
          if (block.level === 2) {
            return (
              <h2
                key={bIdx}
                id={block.id}
                data-block-idx={bIdx}
                className={`text-base font-bold text-cyan-300 border-b border-slate-800 pb-1.5 pt-3 ${hlCls}`}
              >
                {renderInlineReact(block.text)}
              </h2>
            );
          }
          if (block.level === 3) {
            return (
              <h3
                key={bIdx}
                id={block.id}
                data-block-idx={bIdx}
                className={`text-sm font-bold text-slate-100 pt-2 ${hlCls}`}
              >
                {renderInlineReact(block.text)}
              </h3>
            );
          }
          return (
            <h4
              key={bIdx}
              id={block.id}
              data-block-idx={bIdx}
              className={`text-xs font-bold uppercase tracking-wider text-slate-300 pt-1.5 ${hlCls}`}
            >
              {renderInlineReact(block.text)}
            </h4>
          );
        }

        if (block.type === 'paragraph') {
          return (
            <p key={bIdx} className="text-xs text-slate-300 leading-relaxed">
              {renderInlineReact(block.text)}
            </p>
          );
        }

        if (block.type === 'hr') {
          return <hr key={bIdx} className="my-3 border-slate-800" />;
        }

        if (block.type === 'blockquote') {
          return (
            <blockquote
              key={bIdx}
              className="px-3.5 py-2.5 rounded-r-lg border-l-4 border-amber-500/80 bg-amber-950/25 text-amber-100/95 text-xs leading-relaxed space-y-1"
            >
              {block.lines.map((l, idx) => (
                <div key={idx}>{renderInlineReact(l)}</div>
              ))}
            </blockquote>
          );
        }

        if (block.type === 'code') {
          return (
            <div key={bIdx} className="rounded-lg border border-slate-800 bg-slate-950 overflow-hidden">
              {block.lang && (
                <div className="px-3 py-1 bg-slate-900 border-b border-slate-800 text-[10px] font-mono uppercase tracking-wider text-cyan-400">
                  {block.lang === 'mermaid' ? 'Mermaid Block Flow Diagram' : block.lang}
                </div>
              )}
              <pre className="p-3 text-[11.5px] leading-relaxed font-mono text-emerald-300/95 overflow-x-auto">
                <code>{block.code}</code>
              </pre>
            </div>
          );
        }

        if (block.type === 'ul') {
          return (
            <ul key={bIdx} className="pl-5 list-disc space-y-1 text-xs text-slate-300 leading-relaxed">
              {block.items.map((it, idx) => (
                <li key={idx}>{renderInlineReact(it)}</li>
              ))}
            </ul>
          );
        }

        if (block.type === 'ol') {
          return (
            <ol key={bIdx} className="pl-5 list-decimal space-y-1 text-xs text-slate-300 leading-relaxed">
              {block.items.map((it, idx) => (
                <li key={idx}>{renderInlineReact(it)}</li>
              ))}
            </ol>
          );
        }

        // Native HTML <table> with crisp column alignment & cell borders
        return (
          <div key={bIdx} className="overflow-x-auto rounded-lg border border-slate-700/80 bg-slate-950/80 shadow-sm">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-slate-900">
                  {block.headers.map((h, hIdx) => {
                    const align = block.aligns[hIdx] ?? 'left';
                    const alignCls =
                      align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left';
                    return (
                      <th
                        key={hIdx}
                        className={`px-3 py-2 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-cyan-200 border-b border-r last:border-r-0 border-slate-700/80 whitespace-nowrap ${alignCls}`}
                      >
                        {renderInlineReact(h)}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className={`${
                      rIdx % 2 === 0 ? 'bg-slate-950/60' : 'bg-slate-900/45'
                    } hover:bg-cyan-950/30 transition-colors`}
                  >
                    {block.headers.map((_, cIdx) => {
                      const align = block.aligns[cIdx] ?? 'left';
                      const alignCls =
                        align === 'right'
                          ? 'text-right font-mono tabular-nums whitespace-nowrap'
                          : align === 'center'
                          ? 'text-center'
                          : 'text-left';
                      return (
                        <td
                          key={cIdx}
                          className={`px-3 py-1.5 text-[11.5px] text-slate-200 border-b border-r last:border-r-0 border-slate-800/80 ${alignCls}`}
                        >
                          {renderInlineReact(row[cIdx] ?? '')}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
};
