import type { WorkbenchOutput } from '../types';

/**
 * Additional text-suite tools (Jellykit catalog parity).
 * Returns null for slugs this module does not handle so the host suite can continue.
 */
export async function processTextExtras(
  slug: string,
  values: Record<string, unknown>,
): Promise<WorkbenchOutput | null> {
  const input = String(values.input || '');
  const lines = input ? input.split(/\r?\n/) : [];

  if (slug === 'text-analyzer') {
    const trimmed = input.trim();
    const words = trimmed ? trimmed.split(/\s+/) : [];
    const sentences = trimmed ? trimmed.split(/[.!?]+/).filter((s) => s.trim()).length : 0;
    const paragraphs = trimmed ? trimmed.split(/\n\s*\n/).filter((p) => p.trim()).length : 0;
    const uniqueWords = new Set(words.map((w) => w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, ''))).size;
    const longest = words.reduce((a, b) => (b.length > a.length ? b : a), '');
    const avgWordLen = words.length ? words.reduce((s, w) => s + w.length, 0) / words.length : 0;
    const freq = new Map<string, number>();
    for (const w of words) {
      const key = w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, '');
      if (key) freq.set(key, (freq.get(key) ?? 0) + 1);
    }
    const topWords = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    return {
      meta: `${words.length} words · ${sentences} sentence(s) · ${paragraphs} paragraph(s)`,
      rows: [
        ['Metric', 'Value'],
        ['Words', String(words.length)],
        ['Unique words', String(uniqueWords)],
        ['Characters (incl. spaces)', String(input.length)],
        ['Characters (no spaces)', String(input.replace(/\s/g, '').length)],
        ['Sentences', String(sentences)],
        ['Paragraphs', String(paragraphs)],
        ['Lines', String(lines.length)],
        ['Average word length', `${avgWordLen.toFixed(1)} chars`],
        ['Longest word', longest || '—'],
        ['Reading time (220 WPM)', words.length ? `~${Math.ceil(words.length / 220)} min` : '0 min'],
        ...topWords.map(([w, c]) => [`Word “${w}”`, `${c}×`]),
      ],
    };
  }

  if (slug === 'sentence-counter') {
    const count = input.split(/[.!?]+/).filter((s) => s.trim()).length;
    const avg = count ? Math.round(input.trim().split(/\s+/).filter(Boolean).length / count) : 0;
    return { meta: `${count} sentence(s)`, rows: [['Metric', 'Count'], ['Sentences', String(count)], ['Avg. words / sentence', String(avg)]] };
  }

  if (slug === 'paragraph-counter') {
    const paras = input.trim() ? input.split(/\n\s*\n/).filter((p) => p.trim()) : [];
    return { meta: `${paras.length} paragraph(s)`, rows: [['Metric', 'Count'], ['Paragraphs', String(paras.length)], ...paras.slice(0, 20).map((p, i) => [`Paragraph ${i + 1} (${p.trim().split(/\s+/).length} words)`, p.trim().slice(0, 60) + (p.trim().length > 60 ? '…' : '')])] };
  }

  if (slug === 'line-counter') {
    const nonEmpty = lines.filter((l) => l.trim() !== '').length;
    return { meta: `${lines.length} line(s)`, rows: [['Metric', 'Count'], ['Total lines', String(lines.length)], ['Non-empty lines', String(nonEmpty)], ['Empty lines', String(lines.length - nonEmpty)], ['Longest line (chars)', String(lines.reduce((m, l) => Math.max(m, l.length), 0))]] };
  }

  if (slug === 'remove-duplicate-lines') {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const line of lines) {
      const key = values.ignoreCase ? line.toLowerCase() : line;
      if (!seen.has(key)) {
        seen.add(key);
        out.push(line);
      }
    }
    return { meta: `Kept ${out.length} unique line(s), removed ${lines.length - out.length}.`, text: out.join('\n') };
  }

  if (slug === 'trim-whitespace') {
    const mode = String(values.mode || 'lines');
    let out: string;
    if (mode === 'both') out = input.trim().replace(/[ \t]+/g, ' ');
    else if (mode === 'ends') out = lines.map((l) => l.trim()).join('\n');
    else out = lines.map((l) => l.trim()).join('\n');
    return { meta: 'Trimmed surrounding whitespace.', text: out };
  }

  if (slug === 'remove-extra-spaces') {
    const out = input.replace(/[ \t]{2,}/g, ' ').replace(/ +\n/g, '\n').replace(/\n{3,}/g, '\n\n');
    return { meta: 'Collapsed runs of spaces to one.', text: out };
  }

  if (slug === 'strip-html-tags') {
    const out = input
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/[ \t]{2,}/g, ' ').replace(/\n\s*\n\s*\n/g, '\n\n')
      .trim();
    return { meta: 'Removed HTML tags and script/style blocks.', text: out };
  }

  if (slug === 'extract-phone-numbers') {
    const matches = [...new Set(input.match(/\+?\(?\d[\d\s().-]{6,}\d/g) ?? [])].map((s) => s.trim()).filter((s) => (s.match(/\d/g) ?? []).length >= 7);
    return { meta: `Found ${matches.length} phone-number-like match(es).`, text: matches.join('\n') || '(No phone numbers found)' };
  }

  if (slug === 'extract-mentions') {
    const raw = input.match(/@[\p{L}\p{N}_][\p{L}\p{N}_.-]*/gu) ?? [];
    const seen = new Set<string>();
    const mentions: string[] = [];
    for (const m of raw) {
      const cleaned = m.replace(/\.+$/u, '');
      const key = cleaned.toLowerCase();
      if (cleaned.length > 1 && !seen.has(key)) {
        seen.add(key);
        mentions.push(cleaned);
      }
    }
    return {
      meta: `Found ${mentions.length} unique mention(s).`,
      text: mentions.join('\n') || '(No @mentions found)',
    };
  }

  if (slug === 'repeated-phrase-finder') {
    const n = Math.max(2, Math.min(6, Math.round(Number(values.phraseSize) || 3)));
    const words = input.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
    const freq = new Map<string, number>();
    for (let i = 0; i + n <= words.length; i += 1) {
      const phrase = words.slice(i, i + n).join(' ');
      freq.set(phrase, (freq.get(phrase) ?? 0) + 1);
    }
    const repeated = [...freq.entries()].filter(([, c]) => c > 1).sort((a, b) => b[1] - a[1]).slice(0, 30);
    return {
      meta: `${repeated.length} repeated ${n}-word phrase(s)`,
      rows: [['Phrase', 'Occurrences'], ...repeated.map(([p, c]) => [p, String(c)])],
      text: repeated.map(([p, c]) => `${c}×  ${p}`).join('\n') || '(No repeated phrases found)',
    };
  }

  if (slug === 'text-diff') {
    const left = String(values.left || '').split(/\r?\n/);
    const right = String(values.right || '').split(/\r?\n/);
    const out: string[] = [];
    let changes = 0;
    const max = Math.max(left.length, right.length);
    for (let i = 0; i < max; i += 1) {
      if (left[i] === right[i]) out.push(`  ${left[i] ?? ''}`);
      else {
        changes += 1;
        if (left[i] !== undefined) out.push(`- ${left[i]}`);
        if (right[i] !== undefined) out.push(`+ ${right[i]}`);
      }
    }
    return { meta: `${changes} changed line(s).`, text: out.join('\n') };
  }

  if (slug === 'markdown-formatter') {
    const out = input
      .replace(/\r\n/g, '\n')
      .replace(/^[ \t]+/gm, (m) => (m.includes('\t') ? '  ' : m))
      .replace(/^(\s*)[-*+]\s+/gm, '$1- ')
      .replace(/\n{3,}/g, '\n\n')
      .split('\n')
      .map((l, i, arr) => {
        if (/^#{1,6}\s/.test(l) && i > 0 && arr[i - 1].trim()) return `\n${l}`;
        if (i + 1 < arr.length && /^#{1,6}\s/.test(arr[i + 1]) && l.trim()) return `${l}\n`;
        return l;
      })
      .join('\n')
      .trim();
    return { meta: 'Normalized lists, heading spacing, and blank lines.', text: out };
  }

  if (slug === 'markdown-diff') {
    const left = String(values.left || '').split(/\r?\n/);
    const right = String(values.right || '').split(/\r?\n/);
    const section = (arr: string[]) => {
      const map = new Map<string, string[]>();
      let current = '';
      for (const line of arr) {
        const h = /^(#{1,6})\s+(.+)$/.exec(line);
        if (h) current = h[2].trim();
        if (!map.has(current)) map.set(current, []);
        if (line.trim()) map.get(current)!.push(line);
      }
      return map;
    };
    const a = section(left);
    const b = section(right);
    const keys = [...new Set([...a.keys(), ...b.keys()])];
    const rows: string[][] = [['Section', 'Status']];
    const detail: string[] = [];
    for (const key of keys) {
      const la = (a.get(key) ?? []).join('\n');
      const lb = (b.get(key) ?? []).join('\n');
      const status = !a.has(key) ? 'Added' : !b.has(key) ? 'Removed' : la === lb ? 'Unchanged' : 'Changed';
      if (key) rows.push([key, status]);
      if (status !== 'Unchanged') detail.push(`## ${key || '(preamble)'} — ${status}\n${status === 'Removed' ? la : lb}`);
    }
    return { meta: `${rows.length - 1} Markdown section(s) compared.`, rows, text: detail.join('\n\n') || 'No section differences.' };
  }

  const fancyStyles: Record<string, (s: string) => string> = {
    bold: (s) => [...s].map((c) => {
      const code = c.charCodeAt(0);
      if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d400 + code - 65);
      if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d41a + code - 97);
      if (code >= 48 && code <= 57) return String.fromCodePoint(0x1d7ce + code - 48);
      return c;
    }).join(''),
    italic: (s) => [...s].map((c) => {
      const code = c.charCodeAt(0);
      if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d434 + code - 65);
      if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d44e + code - 97);
      return c;
    }).join(''),
    cursive: (s) => [...s].map((c) => {
      const code = c.charCodeAt(0);
      if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d49c + code - 65);
      if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d4b6 + code - 97);
      return c;
    }).join(''),
    boldItalic: (s) => [...s].map((c) => {
      const code = c.charCodeAt(0);
      if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d468 + code - 65);
      if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d482 + code - 97);
      return c;
    }).join(''),
    monospace: (s) => [...s].map((c) => {
      const code = c.charCodeAt(0);
      if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d670 + code - 65);
      if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d68a + code - 97);
      if (code >= 48 && code <= 57) return String.fromCodePoint(0x1d7f6 + code - 48);
      return c;
    }).join(''),
  };

  if (slug === 'bold-text-generator') return { text: fancyStyles.bold(input) };
  if (slug === 'italic-text-generator') return { text: fancyStyles.italic(input) };
  if (slug === 'cursive-text-generator') return { text: fancyStyles.cursive(input) };
  if (slug === 'strikethrough-text') {
    return { text: input.split('').map((c) => (c === '\n' || c === ' ' ? c : `${c}̶`)).join('') };
  }
  if (slug === 'small-caps-text') {
    const SMALL: Record<string, string> = {
      a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ꜰ', g: 'ɢ', h: 'ʜ', i: 'ɪ', j: 'ᴊ', k: 'ᴋ', l: 'ʟ', m: 'ᴍ',
      n: 'ɴ', o: 'ᴏ', p: 'ᴘ', q: 'ǫ', r: 'ʀ', s: 'ꜱ', t: 'ᴛ', u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x', y: 'ʏ', z: 'ᴢ',
    };
    return { text: [...input.toLowerCase()].map((c) => SMALL[c] ?? c).join('') };
  }
  if (slug === 'bubble-text') {
    const bubble = (c: string) => {
      const code = c.charCodeAt(0);
      if (code >= 65 && code <= 90) return String.fromCodePoint(0x24b6 + code - 65);
      if (code >= 97 && code <= 122) return String.fromCodePoint(0x24d0 + code - 97);
      if (code >= 48 && code <= 57) return String.fromCodePoint(0x2460 + code - 48);
      if (c === ' ') return ' ';
      return c;
    };
    return { text: [...input].map(bubble).join('') };
  }
  if (slug === 'fancy-to-plain-text') {
    const out = input.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
    // Map mathematical alphanumeric ranges back to ASCII where NFKD leaves them.
    const plain = [...out].map((c) => {
      const code = c.codePointAt(0) ?? 0;
      const ranges: [number, number, number][] = [
        [0x1d400, 0x1d41a, 65], [0x1d41a, 0x1d434, 97], [0x1d434, 0x1d44e, 65], [0x1d44e, 0x1d468, 97],
        [0x1d468, 0x1d482, 65], [0x1d482, 0x1d49c, 97], [0x1d670, 0x1d68a, 65], [0x1d68a, 0x1d6a4, 97],
        [0x1d7ce, 0x1d7d8, 48], [0x1d7d8, 0x1d7e2, 48], [0x1d7f6, 0x1d800, 48],
      ];
      for (const [start, end, base] of ranges) {
        if (code >= start && code < end) return String.fromCharCode(base + code - start);
      }
      if (code >= 0x24b6 && code <= 0x24cf) return String.fromCharCode(65 + code - 0x24b6);
      if (code >= 0x24d0 && code <= 0x24e9) return String.fromCharCode(97 + code - 0x24d0);
      if (code >= 0x2460 && code <= 0x2473) return String(code - 0x2460 + 1);
      return c;
    }).join('');
    return { text: plain };
  }

  return null;
}
