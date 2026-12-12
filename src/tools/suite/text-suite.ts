import { processTextExtras } from './text-extras';
import type { WorkbenchSuiteProcessor } from '../types';

function toWords(input: string): string[] {
  return input
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[\s_\-./]+/)
    .filter(Boolean);
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function markdownToHtml(md: string): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const html: string[] = [];
  let inList = false;
  let inCode = false;

  const inline = (s: string) =>
    escapeHtml(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>');

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      if (inList) { html.push('</ul>'); inList = false; }
      html.push(inCode ? '</code></pre>' : '<pre><code>');
      inCode = !inCode;
      continue;
    }
    if (inCode) {
      html.push(escapeHtml(line));
      continue;
    }
    const h = /^(#{1,6})\s+(.+)$/.exec(line);
    if (h) {
      if (inList) { html.push('</ul>'); inList = false; }
      html.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`);
      continue;
    }
    const li = /^\s*[-*+]\s+(.+)$/.exec(line);
    if (li) {
      if (!inList) { html.push('<ul>'); inList = true; }
      html.push(`  <li>${inline(li[1])}</li>`);
      continue;
    }
    if (inList) { html.push('</ul>'); inList = false; }
    if (!line.trim()) continue;
    if (line.trim().startsWith('> ')) {
      html.push(`<blockquote>${inline(line.trim().slice(2))}</blockquote>`);
    } else {
      html.push(`<p>${inline(line)}</p>`);
    }
  }
  if (inList) html.push('</ul>');
  if (inCode) html.push('</code></pre>');
  return html.join('\n');
}

function htmlToMarkdown(html: string): string {
  return html
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n, inner) => `${'#'.repeat(Number(n))} ${inner.trim()}\n\n`)
    .replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, '**$1**')
    .replace(/<b[^>]*>([\s\S]*?)<\/b>/gi, '**$1**')
    .replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, '*$1*')
    .replace(/<i[^>]*>([\s\S]*?)<\/i>/gi, '*$1*')
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')
    .replace(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n')
    .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, '$1\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export const processTextSuite: WorkbenchSuiteProcessor = async (slug, values, files) => {
  const extra = await processTextExtras(slug, values);
  if (extra) return extra;
  void files;
  const input = String(values.input || '');

  if (slug === 'word-count') {
    const trimmed = input.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const chars = input.length;
    const charsNoSpaces = input.replace(/\s/g, '').length;
    const lines = input ? input.split(/\r?\n/).length : 0;
    const paragraphs = trimmed ? trimmed.split(/\n\s*\n/).filter((p) => p.trim()).length : 0;
    const sentences = trimmed ? trimmed.split(/[.!?]+/).filter((s) => s.trim()).length : 0;
    const readMinutes = Math.max(0, Math.ceil(words / 220));
    return {
      meta: `${words.toLocaleString()} words · ${chars.toLocaleString()} characters`,
      rows: [
        ['Metric', 'Count'],
        ['Words', String(words)],
        ['Characters (with spaces)', String(chars)],
        ['Characters (no spaces)', String(charsNoSpaces)],
        ['Lines', String(lines)],
        ['Sentences', String(sentences)],
        ['Paragraphs', String(paragraphs)],
        ['Estimated reading time', words === 0 ? '0 min' : `~${readMinutes} min (220 WPM)`],
      ],
    };
  }

  if (slug === 'case-converter') {
    const mode = String(values.mode || 'all');
    const words = toWords(input);
    const title = input.replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase());
    const camel = words.map((w, i) => (i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join('');
    const pascal = words.map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join('');
    const snake = words.map((w) => w.toLowerCase()).join('_');
    const kebab = words.map((w) => w.toLowerCase()).join('-');
    const constant = words.map((w) => w.toUpperCase()).join('_');
    const map: Record<string, string> = {
      upper: input.toUpperCase(),
      lower: input.toLowerCase(),
      title,
      camel,
      pascal,
      snake,
      kebab,
      constant,
    };
    if (mode !== 'all' && mode in map) return { text: map[mode] };
    return {
      text: [
        `UPPERCASE:     ${map.upper}`,
        `lowercase:     ${map.lower}`,
        `Title Case:    ${map.title}`,
        `camelCase:     ${map.camel}`,
        `PascalCase:    ${map.pascal}`,
        `snake_case:    ${map.snake}`,
        `kebab-case:    ${map.kebab}`,
        `CONSTANT_CASE: ${map.constant}`,
      ].join('\n'),
    };
  }

  if (slug === 'sort-lines') {
    const lines = input.split(/\r?\n/);
    const order = String(values.order || 'asc');
    if (order === 'reverse') return { text: lines.reverse().join('\n') };
    const sorted = [...lines].sort((a, b) =>
      order === 'length'
        ? a.length - b.length || a.localeCompare(b)
        : order === 'desc'
          ? b.localeCompare(a)
          : a.localeCompare(b),
    );
    return { meta: `Sorted ${sorted.length} lines (${order}).`, text: sorted.join('\n') };
  }

  if (slug === 'unique-lines') {
    const lines = input.split(/\r?\n/);
    const ignoreCase = Boolean(values.ignoreCase);
    const seen = new Set<string>();
    const out: string[] = [];
    for (const line of lines) {
      const key = ignoreCase ? line.toLowerCase() : line;
      if (!seen.has(key)) {
        seen.add(key);
        out.push(line);
      }
    }
    return {
      meta: `Kept ${out.length} unique lines (removed ${lines.length - out.length} duplicate(s)).`,
      text: out.join('\n'),
    };
  }

  if (slug === 'text-cleaner') {
    const mode = String(values.mode || 'standard');
    let out = input.replace(/\r\n/g, '\n');
    if (mode === 'strip-html') out = out.replace(/<[^>]+>/g, ' ');
    if (mode === 'strip-links') out = out.replace(/https?:\/\/\S+|[\w.+-]+@[\w-]+\.[\w.-]+/g, '');
    const lines = out
      .split('\n')
      .map((l) => l.trim().replace(/[ \t]{2,}/g, ' '))
      .filter(Boolean);
    const finalLines = mode === 'dedupe' ? [...new Set(lines)] : lines;
    return { meta: `Cleaned to ${finalLines.length} non-empty line(s).`, text: finalLines.join('\n') };
  }

  if (slug === 'find-replace') {
    const find = String(values.find || '');
    const replace = String(values.replace || '');
    const useRegex = Boolean(values.regex);
    if (!find) return { text: input };
    if (useRegex) {
      const rx = new RegExp(find, values.ignoreCase ? 'gi' : 'g');
      return { text: input.replace(rx, replace) };
    }
    if (values.ignoreCase) {
      const escaped = find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return { text: input.replace(new RegExp(escaped, 'gi'), replace) };
    }
    return { text: input.split(find).join(replace) };
  }

  if (slug === 'diff-checker') {
    const left = String(values.left || '').split(/\r?\n/);
    const right = String(values.right || '').split(/\r?\n/);
    const ignoreSpace = Boolean(values.ignoreWhitespace);
    const norm = (s: string) => (ignoreSpace ? s.trim() : s);
    const out: string[] = [];
    const max = Math.max(left.length, right.length);
    let diffs = 0;
    for (let i = 0; i < max; i += 1) {
      const a = left[i];
      const b = right[i];
      if (a === undefined) {
        diffs += 1;
        out.push(`+ ${i + 1}: ${b}`);
      } else if (b === undefined) {
        diffs += 1;
        out.push(`- ${i + 1}: ${a}`);
      } else if (norm(a) !== norm(b)) {
        diffs += 1;
        out.push(`- ${i + 1}: ${a}\n+ ${i + 1}: ${b}`);
      } else {
        out.push(`  ${i + 1}: ${a}`);
      }
    }
    return { meta: `${diffs} changed line(s) across ${max} total lines.`, text: out.join('\n') };
  }

  if (slug === 'markdown-to-html') {
    const html = markdownToHtml(input);
    return {
      meta: `Converted Markdown (${html.length} chars of HTML).`,
      text: html,
      format: 'code',
      downloads: [{ filename: 'converted.html', blob: new Blob([html], { type: 'text/html' }) }],
    };
  }

  if (slug === 'html-to-markdown') {
    const md = htmlToMarkdown(input);
    return {
      meta: 'Converted HTML to clean Markdown.',
      text: md,
      downloads: [{ filename: 'converted.md', blob: new Blob([md], { type: 'text/markdown' }) }],
    };
  }

  if (slug === 'extract-from-text') {
    const kind = String(values.kind || 'urls');
    const patterns: Record<string, RegExp> = {
      urls: /https?:\/\/[^\s<>"')\]]+/gi,
      emails: /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi,
      hashtags: /#[a-z0-9_\p{L}]+/giu,
      numbers: /-?\d+(?:\.\d+)?/g,
    };
    const matches = [...new Set(input.match(patterns[kind] ?? patterns.urls) ?? [])];
    return {
      meta: `Found ${matches.length} unique ${kind} match(es).`,
      text: matches.join('\n') || '(No matches found)',
    };
  }

  if (slug === 'text-redactor') {
    const mask = String(values.replacement || '[REDACTED]');
    let out = input;
    let count = 0;
    const patterns: [boolean, RegExp][] = [
      [values.emails !== false, /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi],
      [values.phones !== false, /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}/g],
      [Boolean(values.ips), /\b(?:\d{1,3}\.){3}\d{1,3}\b/g],
    ];
    for (const [enabled, rx] of patterns) {
      if (!enabled) continue;
      out = out.replace(rx, () => {
        count += 1;
        return mask;
      });
    }
    const custom = String(values.customTerms || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const term of custom) {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      out = out.replace(new RegExp(escaped, 'gi'), () => {
        count += 1;
        return mask;
      });
    }
    return { meta: `Redacted ${count} match(es).`, text: out };
  }

  if (slug === 'character-counter') {
    const noSpaces = input.replace(/\s/g, '').length;
    return {
      meta: `${input.length} characters (${noSpaces} without spaces)`,
      rows: [['Metric', 'Count'], ['Characters (total)', String(input.length)], ['Characters (no whitespace)', String(noSpaces)], ['Bytes (UTF-8)', String(new TextEncoder().encode(input).byteLength)]],
    };
  }

  if (slug === 'reading-time') {
    const words = input.trim() ? input.trim().split(/\s+/).length : 0;
    const wpm = Math.max(60, Number(values.wpm) || 220);
    const mins = words / wpm;
    return {
      meta: `~${Math.max(1, Math.ceil(mins))} min read at ${wpm} WPM`,
      rows: [['Metric', 'Value'], ['Words', String(words)], ['Reading Speed', `${wpm} WPM`], ['Estimated Duration', `${Math.floor(mins)}m ${Math.round((mins % 1) * 60)}s`]],
    };
  }

  if (slug === 'lorem-ipsum') {
    const unit = String(values.unit || 'paragraphs');
    const count = Math.max(1, Math.min(30, Number(values.count) || 3));
    const sentences = [
      'Lorem ipsum dolor sit amet, consectetur adipiscing elit.',
      'Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
      'Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.',
      'Duis aute irure dolor in reprehenderit in voluptate velit esse cillum.',
      'Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia.',
    ];
    if (unit === 'sentences') {
      return { text: Array.from({ length: count }, (_, i) => sentences[i % sentences.length]).join(' ') };
    }
    const paras = Array.from({ length: count }, (_, p) =>
      Array.from({ length: 4 }, (__, s) => sentences[(p + s) % sentences.length]).join(' '),
    );
    return { text: paras.join('\n\n') };
  }

  if (slug === 'reverse-lines') {
    return { text: input.split(/\r?\n/).reverse().join('\n') };
  }

  if (slug === 'remove-empty-lines') {
    const lines = input.split(/\r?\n/).filter((l) => l.trim() !== '');
    return { meta: `Kept ${lines.length} non-empty line(s).`, text: lines.join('\n') };
  }

  if (slug === 'shuffle-lines') {
    const lines = input.split(/\r?\n/);
    for (let i = lines.length - 1; i > 0; i -= 1) {
      const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
      [lines[i], lines[j]] = [lines[j], lines[i]];
    }
    return { meta: `Shuffled ${lines.length} line(s).`, text: lines.join('\n') };
  }

  if (slug === 'line-numbers') {
    const lines = input.split(/\r?\n/);
    const pad = String(lines.length).length;
    return { text: lines.map((l, i) => `${String(i + 1).padStart(pad, ' ')}  ${l}`).join('\n') };
  }

  if (slug === 'duplicate-word-finder') {
    const counts = new Map<string, number>();
    for (const w of input.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
      counts.set(w, (counts.get(w) ?? 0) + 1);
    }
    const dupes = [...counts.entries()].filter(([, c]) => c > 1).sort((a, b) => b[1] - a[1]).slice(0, 50);
    return {
      meta: `${dupes.length} repeated word(s)`,
      rows: [['Word', 'Occurrences'], ...dupes.map(([w, c]) => [w, String(c)])],
    };
  }

  if (slug === 'smart-quotes') {
    const mode = String(values.mode || 'curly');
    if (mode === 'straight') {
      return { text: input.replace(/[“”]/g, '"').replace(/[‘’]/g, "'") };
    }
    return {
      text: input
        .replace(/(^|[\s(\[])"/g, '$1“')
        .replace(/"/g, '”')
        .replace(/(^|[\s(\[])'/g, '$1‘')
        .replace(/'/g, '’'),
    };
  }

  if (slug === 'fancy-text-generator') {
    const style = String(values.style || 'bold');
    const shift = (ch: string, upperStart: number, lowerStart: number) => {
      const code = ch.charCodeAt(0);
      if (code >= 65 && code <= 90) return String.fromCodePoint(upperStart + (code - 65));
      if (code >= 97 && code <= 122) return String.fromCodePoint(lowerStart + (code - 97));
      return ch;
    };
    const [u, l] = style === 'italic' ? [0x1d434, 0x1d44e] : style === 'mono' ? [0x1d670, 0x1d68a] : [0x1d400, 0x1d41a];
    return { text: [...input].map((c) => shift(c, u, l)).join('') };
  }

  if (slug === 'upside-down-text') {
    const FLIP: Record<string, string> = {
      a: 'ɐ', b: 'q', c: 'ɔ', d: 'p', e: 'ǝ', f: 'ɟ', g: 'ƃ', h: 'ɥ', i: 'ᴉ', j: 'ɾ', k: 'ʞ', l: 'l', m: 'ɯ',
      n: 'u', o: 'o', p: 'd', q: 'b', r: 'ɹ', s: 's', t: 'ʇ', u: 'n', v: 'ʌ', w: 'ʍ', x: 'x', y: 'ʎ', z: 'z',
      '!': '¡', '?': '¿', '.': '˙', ',': '\'',
    };
    return { text: [...input.toLowerCase()].reverse().map((c) => FLIP[c] ?? c).join('') };
  }

  if (slug === 'markdown-toc') {
    const headings = [...input.matchAll(/^(#{1,6})\s+(.+)$/gm)];
    const toc = headings.map((m) => {
      const depth = m[1].length - 1;
      const text = m[2].trim();
      const anchor = text.toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-');
      return `${'  '.repeat(depth)}- [${text}](#${anchor})`;
    });
    return { meta: `${toc.length} heading(s)`, text: toc.join('\n') || '(No Markdown headings found)' };
  }

  if (slug === 'markdown-link-extractor') {
    const links = [...input.matchAll(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g)];
    return {
      meta: `${links.length} Markdown link(s)`,
      rows: [['Label', 'URL'], ...links.map((m) => [m[1], m[2]])],
      text: links.map((m) => `${m[1]} -> ${m[2]}`).join('\n'),
    };
  }

  throw new Error(`Unknown text-suite tool: ${slug}`);
};
