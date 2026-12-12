import { processSocialExtras } from './social-extras';
import type { WorkbenchSuiteProcessor } from '../types';

export const processSocialSuite: WorkbenchSuiteProcessor = async (slug, values, files) => {
  const extra = await processSocialExtras(slug, values, files);
  if (extra) return extra;
  const input = String(values.input || '');

  if (slug === 'social-count') {
    const len = input.length;
    const limits: [string, number][] = [
      ['X / Twitter Post', 280],
      ['Bluesky Post', 300],
      ['Mastodon Toot', 500],
      ['Instagram Caption', 2200],
      ['LinkedIn Post', 3000],
      ['YouTube Title', 100],
      ['SEO Meta Description', 160],
    ];
    return {
      meta: `${len} character(s) · ${input.trim() ? input.trim().split(/\s+/).length : 0} word(s)`,
      rows: [
        ['Platform / Limit', 'Limit', 'Used', 'Remaining'],
        ...limits.map(([name, cap]) => [name, String(cap), String(len), String(cap - len)]),
      ],
    };
  }

  if (slug === 'thread-splitter') {
    const maxLen = Math.max(80, Math.min(500, Number(values.maxChars) || 270));
    const words = input.trim().split(/\s+/).filter(Boolean);
    if (!words.length) throw new Error('Enter long-form text to split into thread posts.');
    const chunks: string[] = [];
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length + 8 > maxLen && current) {
        chunks.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) chunks.push(current);
    const total = chunks.length;
    const numbered = chunks.map((chunk, i) => `${i + 1}/${total} ${chunk}`);
    return {
      meta: `Split into ${total} post(s) (≤ ${maxLen} chars each).`,
      text: numbered.join('\n\n---\n\n'),
    };
  }

  if (slug === 'hashtag-organizer') {
    const raw = input.match(/#?[\p{L}\p{N}_]+/gu) ?? [];
    const seen = new Set<string>();
    const tags: string[] = [];
    for (const token of raw) {
      const clean = `#${token.replace(/^#+/, '')}`;
      const key = clean.toLowerCase();
      if (!seen.has(key) && clean.length > 1) {
        seen.add(key);
        tags.push(clean);
      }
    }
    return {
      meta: `${tags.length} unique hashtag(s)`,
      text: tags.join(' '),
    };
  }

  if (slug === 'share-link-generator') {
    const url = String(values.url || '').trim();
    const message = String(values.message || '').trim();
    const platform = String(values.platform || 'X');
    if (!url) throw new Error('Enter a target web URL.');
    const encUrl = encodeURIComponent(url);
    const encText = encodeURIComponent(message);
    const link = platform === 'LinkedIn'
      ? `https://www.linkedin.com/sharing/share-offsite/?url=${encUrl}`
      : platform === 'WhatsApp'
        ? `https://wa.me/?text=${encodeURIComponent(message ? `${message} ${url}` : url)}`
        : `https://twitter.com/intent/tweet?url=${encUrl}${encText ? `&text=${encText}` : ''}`;
    return { meta: `${platform} share link`, text: link };
  }

  if (slug === 'og-image-maker') {
    const title = String(values.title || 'Scribbleminds Local Tools');
    const subtitle = String(values.subtitle || 'Private · Fast · Offline-Ready');
    const bg = String(values.background || '#051c2c');
    const fg = String(values.foreground || '#ffffff');
    const accent = String(values.accent || '#2251ff');
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1200, 630);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 28, 630);
    ctx.fillStyle = fg;
    ctx.font = '700 60px Inter, sans-serif';
    const words = title.split(/\s+/);
    const lines: string[] = [];
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > 1020 && line) {
        lines.push(line);
        line = w;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    lines.slice(0, 4).forEach((l, i) => ctx.fillText(l, 84, 210 + i * 78));
    ctx.globalAlpha = 0.82;
    ctx.font = '500 32px Inter, sans-serif';
    ctx.fillText(subtitle, 84, 530);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png'));
    return {
      meta: 'Rendered 1200 × 630 OpenGraph social image.',
      downloads: [{ filename: 'og-banner-1200x630.png', blob, previewKind: 'img' }],
    };
  }

  if (slug === 'profile-picture-maker') {
    const file = files[0];
    if (!file) throw new Error('Choose an image file to frame as a profile picture.');
    const shape = String(values.shape || 'circle');
    const size = Math.max(128, Math.min(1024, Number(values.size) || 512));
    const bitmap = await createImageBitmap(file);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d')!;
      if (shape === 'circle') {
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
        ctx.clip();
      }
      const side = Math.min(bitmap.width, bitmap.height);
      const sx = (bitmap.width - side) / 2;
      const sy = (bitmap.height - side) / 2;
      ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Avatar export failed'))), 'image/png'));
      return {
        meta: `Exported ${size} × ${size} ${shape} avatar PNG.`,
        downloads: [{ filename: `avatar-${size}px.png`, blob, previewKind: 'img' }],
      };
    } finally {
      bitmap.close();
    }
  }

  if (slug === 'resume-layout') {
    const name = String(values.name || 'Alex Rivera');
    const contact = String(values.contact || 'alex@example.com · San Francisco, CA');
    const body = input || 'EXPERIENCE\nSenior Product Engineer (2022–Present)\n- Led browser-first document suite.\n\nEDUCATION\nB.S. Computer Science';
    const doc = [
      name.toUpperCase(),
      contact,
      '============================================================',
      '',
      body.trim(),
    ].join('\n');
    return {
      meta: 'Formatted printable plain-text résumé (use Print / Save as PDF).',
      document: doc,
      downloads: [{ filename: 'resume.txt', blob: new Blob([doc], { type: 'text/plain' }) }],
    };
  }

  if (slug === 'cover-letter-layout') {
    const name = String(values.name || 'Alex Rivera');
    const recipient = String(values.recipient || 'Hiring Manager');
    const body = input || 'I am excited to apply for the Product Engineer role...';
    const today = new Date().toISOString().slice(0, 10);
    const doc = [
      name,
      today,
      '',
      `Dear ${recipient},`,
      '',
      body.trim(),
      '',
      'Sincerely,',
      name,
    ].join('\n');
    return {
      meta: 'Formatted printable cover letter (use Print / Save as PDF).',
      document: doc,
      downloads: [{ filename: 'cover-letter.txt', blob: new Blob([doc], { type: 'text/plain' }) }],
    };
  }

  if (slug === 'keyword-match') {
    const keywordsRaw = String(values.keywords || '');
    const keywords = [...new Set(keywordsRaw.split(/[,\n]+/).map((k) => k.trim()).filter(Boolean))];
    if (!keywords.length) throw new Error('Enter job keywords separated by commas or newlines.');
    const hay = input.toLowerCase();
    const matched = keywords.filter((k) => hay.includes(k.toLowerCase()));
    const missing = keywords.filter((k) => !hay.includes(k.toLowerCase()));
    const pct = Math.round((matched.length / keywords.length) * 100);
    return {
      meta: `Match rate: ${pct}% (${matched.length} of ${keywords.length} keywords)`,
      rows: [
        ['Status', 'Keywords'],
        [`Matched (${matched.length})`, matched.join(', ') || '—'],
        [`Missing (${missing.length})`, missing.join(', ') || '—'],
      ],
    };
  }

  if (slug === 'caption-formatter' || slug === 'line-break-formatter') {
    const lines = input.replace(/\r\n/g, '\n').split('\n').map((l) => l.trim());
    const formatted = lines.map((l) => (l === '' ? '⠀' : l)).join('\n');
    return { meta: 'Preserved blank lines for Instagram/LinkedIn captions.', text: formatted };
  }

  throw new Error(`Unknown social/career tool: ${slug}`);
};
