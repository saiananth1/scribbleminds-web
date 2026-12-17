import { processDevExtras } from './dev-extras';
import type { WorkbenchSuiteProcessor } from '../types';

function encodeBase64(text: string, urlSafe: boolean): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const b64 = btoa(bin);
  return urlSafe ? b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : b64;
}

function decodeBase64(b64: string): string {
  const norm = b64.trim().replace(/-/g, '+').replace(/_/g, '/');
  if (!norm || !/^[A-Za-z0-9+/]*={0,2}$/.test(norm) || /=/.test(norm.slice(0, -2)) || norm.length % 4 === 1) {
    throw new Error('Enter valid Base64 text; check the alphabet and padding, then try again.');
  }
  const padded = norm + '='.repeat((4 - (norm.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

function uuidv4(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function uuidv7(): string {
  const now = BigInt(Date.now());
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[0] = Number((now >> 40n) & 0xffn);
  b[1] = Number((now >> 32n) & 0xffn);
  b[2] = Number((now >> 24n) & 0xffn);
  b[3] = Number((now >> 16n) & 0xffn);
  b[4] = Number((now >> 8n) & 0xffn);
  b[5] = Number(now & 0xffn);
  b[6] = (b[6] & 0x0f) | 0x70;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function parseHexRgb(raw: string): [number, number, number] {
  const s = raw.trim();
  const hex3 = /^#?([0-9a-f]{3})$/i.exec(s);
  if (hex3) {
    const [r, g, b] = hex3[1].split('').map((c) => parseInt(c + c, 16));
    return [r, g, b];
  }
  const hex6 = /^#?([0-9a-f]{6})$/i.exec(s);
  if (hex6) {
    return [parseInt(hex6[1].slice(0, 2), 16), parseInt(hex6[1].slice(2, 4), 16), parseInt(hex6[1].slice(4, 6), 16)];
  }
  const rgb = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i.exec(s);
  if (rgb) {
    return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])].map((v) => Math.max(0, Math.min(255, v))) as [number, number, number];
  }
  throw new Error('Enter a valid HEX (#2251ff) or rgb(r, g, b) color.');
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h /= 6;
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const lin = [r, g, b].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

export const processDevSuite: WorkbenchSuiteProcessor = async (slug, values, files) => {
  const extra = await processDevExtras(slug, values, files);
  if (extra) return extra;
  const input = String(values.input || '');

  if (slug === 'base64-codec') {
    const action = String(values.action || 'encode');
    const urlSafe = values.urlSafe === 'url';
    if (!input) throw new Error('Enter text or Base64 input.');
    if (action === 'decode') {
      try {
        return { meta: 'Decoded UTF-8 text from Base64.', text: decodeBase64(input) };
      } catch {
        throw new Error('Input is not valid Base64.');
      }
    }
    return {
      meta: urlSafe ? 'Encoded as URL-safe Base64URL.' : 'Encoded as standard Base64.',
      text: encodeBase64(input, urlSafe),
    };
  }

  if (slug === 'url-codec') {
    const action = String(values.action || 'encode');
    if (!input) throw new Error('Enter text or a percent-encoded value to convert.');
    if (action === 'decode') {
      try {
        return { text: decodeURIComponent(input), status: 'done' };
      } catch {
        throw new Error('Malformed percent-encoded URL string.');
      }
    }
    return { text: encodeURIComponent(input), status: 'done' };
  }

  if (slug === 'url-parser') {
    let url: URL;
    try {
      url = new URL(input.trim());
    } catch {
      throw new Error('Enter a valid absolute URL (including https://).');
    }
    const utmKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid', 'ref'];
    const clean = new URL(url.href);
    for (const key of utmKeys) clean.searchParams.delete(key);
    const rows: string[][] = [
      ['Part', 'Value'],
      ['Origin', url.origin],
      ['Pathname', url.pathname],
      ['Hash', url.hash || '(none)'],
      ['Clean URL (no tracking)', clean.href],
    ];
    for (const [k, v] of url.searchParams.entries()) {
      rows.push([`Param: ${k}`, v]);
    }
    const paramCount = url.searchParams.size;
    return { meta: `${url.hostname} · ${paramCount} ${paramCount === 1 ? 'query parameter' : 'query parameters'}`, rows, text: clean.href };
  }

  if (slug === 'html-entities') {
    const action = String(values.action || 'encode');
    if (action === 'decode') {
      const textarea = document.createElement('textarea');
      textarea.innerHTML = input;
      return { text: textarea.value };
    }
    const encoded = input
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
    return { text: encoded };
  }

  if (slug === 'uuid-generator') {
    const version = String(values.version || 'v4');
    const count = Math.max(1, Math.min(50, Number(values.count) || 5));
    const format = String(values.format || 'lower');
    const out = Array.from({ length: count }, () => {
      let id = version === 'v7' ? uuidv7() : uuidv4();
      if (format === 'upper') id = id.toUpperCase();
      if (format === 'compact') id = id.replace(/-/g, '');
      return id;
    });
    return { meta: `Generated ${count} UUID ${version} ${count === 1 ? 'value' : 'values'}.`, text: out.join('\n') };
  }

  if (slug === 'jwt-decoder') {
    const parts = input.trim().split('.');
    if (parts.length < 2) throw new Error('Enter a JWT token with header.payload.signature segments.');
    try {
      const header = JSON.parse(decodeBase64(parts[0]));
      const payload = JSON.parse(decodeBase64(parts[1]));
      const exp = typeof payload.exp === 'number' ? new Date(payload.exp * 1000).toISOString() : 'None';
      const expired = typeof payload.exp === 'number' ? Date.now() > payload.exp * 1000 : false;
      return {
        meta: `alg: ${header.alg ?? 'unknown'} · exp: ${exp}${expired ? ' (EXPIRED)' : ''}`,
        text: JSON.stringify({ header, payload, signaturePresent: Boolean(parts[2]) }, null, 2),
        format: 'json',
      };
    } catch {
      throw new Error('Could not decode JWT header/payload JSON.');
    }
  }

  if (slug === 'regex-tester') {
    const pattern = String(values.pattern || '');
    const flags = String(values.flags || 'g').replace(/[^gimsuyd]/g, '');
    if (!pattern) throw new Error('Enter a regular expression pattern.');
    let rx: RegExp;
    try {
      rx = new RegExp(pattern, flags);
    } catch (err) {
      throw new Error(`Invalid regex: ${(err as Error).message}`);
    }
    const matches: string[] = [];
    if (flags.includes('g')) {
      for (const m of input.matchAll(rx)) {
        matches.push(`[${m.index ?? 0}] ${JSON.stringify(m[0])}${m.length > 1 ? ` groups=${JSON.stringify(m.slice(1))}` : ''}`);
        if (matches.length >= 200) break;
      }
    } else {
      const m = rx.exec(input);
      if (m) matches.push(`[${m.index}] ${JSON.stringify(m[0])}`);
    }
    const replace = String(values.replace || '');
    const replaced = replace !== '' ? `\n\n--- Replaced Output ---\n${input.replace(rx, replace)}` : '';
    return {
      meta: `${matches.length} ${matches.length === 1 ? 'match' : 'matches'} for /${pattern}/${flags}.`,
      text: (matches.length ? matches.join('\n') : '(No matches)') + replaced,
      status: matches.length ? 'done' : 'empty',
    };
  }

  if (slug === 'timestamp-converter') {
    const raw = input.trim();
    if (!raw) {
      const now = new Date();
      return {
        meta: 'Current timestamp',
        rows: [
          ['Format', 'Value'],
          ['Unix seconds', String(Math.floor(now.getTime() / 1000))],
          ['Unix milliseconds', String(now.getTime())],
          ['ISO 8601 (UTC)', now.toISOString()],
          ['Local string', now.toString()],
        ],
      };
    }
    let date: Date;
    if (/^-?\d+$/.test(raw)) {
      const num = Number(raw);
      date = new Date(Math.abs(num) < 1e12 ? num * 1000 : num);
    } else {
      date = new Date(raw);
    }
    if (Number.isNaN(date.getTime())) throw new Error('Enter a valid Unix timestamp or ISO date string.');
    return {
      meta: date.toISOString(),
      rows: [
        ['Format', 'Value'],
        ['Unix seconds', String(Math.floor(date.getTime() / 1000))],
        ['Unix milliseconds', String(date.getTime())],
        ['ISO 8601 (UTC)', date.toISOString()],
        ['UTC string', date.toUTCString()],
        ['Local string', date.toString()],
      ],
    };
  }

  if (slug === 'cron-helper') {
    const expr = input.trim().split(/\s+/);
    if (expr.length !== 5) throw new Error('Enter a 5-field cron expression (minute hour day month weekday).');
    const labels = ['Minute (0-59)', 'Hour (0-23)', 'Day of Month (1-31)', 'Month (1-12)', 'Day of Week (0-7)'];
    const limits: [number, number][] = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 7]];
    const names: Record<number, string[]> = { 3: ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'], 4: ['sun','mon','tue','wed','thu','fri','sat'] };
    expr.forEach((field, index) => {
      const validAtom = (atom: string): boolean => {
        const [range, stepText] = atom.split('/');
        if (atom.split('/').length > 2 || (stepText !== undefined && (!/^\d+$/.test(stepText) || Number(stepText) < 1))) return false;
        if (range === '*') return true;
        const parts = range.split('-');
        if (parts.length > 2) return false;
        const value = (part: string): number | null => {
          if (names[index]) { const found = names[index].indexOf(part.toLowerCase()); if (found >= 0) return index === 4 ? found : found + 1; }
          return /^\d+$/.test(part) ? Number(part) : null;
        };
        const start = value(parts[0]); const end = parts.length === 2 ? value(parts[1]) : start;
        return start !== null && end !== null && start >= limits[index][0] && start <= limits[index][1] && end >= limits[index][0] && end <= limits[index][1] && start <= end;
      };
      if (!field.split(',').every((atom) => atom.length > 0 && validAtom(atom))) {
        throw new Error(`Invalid cron ${labels[index]} field "${field}". Use values in range (for example, ${index === 0 ? '*/5' : '*'}), comma lists, ranges, or steps.`);
      }
    });
    const describe = (field: string) =>
      field === '*' ? 'Every' : field.startsWith('*/') ? `Every ${field.slice(2)}` : field;
    return {
      meta: `Cron expression: ${expr.join(' ')}`,
      rows: [
        ['Field', 'Expression', 'Meaning'],
        ...expr.map((part, i) => [labels[i], part, describe(part)]),
      ],
    };
  }

  if (slug === 'number-base-converter') {
    const raw = input.trim().toLowerCase();
    const base = Number(values.fromBase || 10);
    const prefixes: Record<number, string> = { 2: '0b', 8: '0o', 16: '0x' };
    const prefix = prefixes[base];
    const cleaned = prefix && raw.startsWith(prefix) ? raw.slice(2) : raw;
    const digits: Record<number, RegExp> = { 2: /^[01]+$/, 8: /^[0-7]+$/, 10: /^\d+$/, 16: /^[0-9a-f]+$/ };
    if (!digits[base] || !cleaned || !digits[base].test(cleaned)) throw new Error(`Enter a whole base-${base} integer${prefix ? ` (optional ${prefix} prefix)` : ''}; remove any invalid digits and try again.`);
    const num = BigInt(`${base === 2 ? '0b' : base === 8 ? '0o' : base === 16 ? '0x' : ''}${cleaned}`);
    return {
      meta: `Decimal ${num.toString()}`,
      rows: [
        ['Base', 'Representation'],
        ['Binary (base 2)', num.toString(2)],
        ['Octal (base 8)', num.toString(8)],
        ['Decimal (base 10)', num.toString(10)],
        ['Hexadecimal (base 16)', num.toString(16).toUpperCase()],
      ],
    };
  }

  if (slug === 'sql-formatter') {
    const keywords = [
      'SELECT', 'FROM', 'WHERE', 'INNER JOIN', 'LEFT JOIN', 'RIGHT JOIN', 'JOIN',
      'ON', 'GROUP BY', 'ORDER BY', 'HAVING', 'LIMIT', 'OFFSET', 'INSERT INTO', 'VALUES', 'UPDATE', 'SET',
    ];
    let out = input.replace(/\s+/g, ' ').trim();
    for (const kw of keywords) {
      out = out.replace(new RegExp(`\\b${kw}\\b`, 'gi'), `\n${kw}`);
    }
    return { text: out.trim().replace(/,\s*/g, ',\n  '), format: 'code' };
  }

  if (slug === 'color-converter') {
    const [r, g, b] = parseHexRgb(input || '#2251ff');
    const hex = `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
    const [h, s, l] = rgbToHsl(r, g, b);
    const lum = relativeLuminance([r, g, b]);
    const contrastWhite = (1.05) / (lum + 0.05);
    const contrastBlack = (lum + 0.05) / 0.05;
    return {
      meta: `${hex.toUpperCase()} · rgb(${r}, ${g}, ${b})`,
      swatchStyle: { background: hex },
      rows: [
        ['Format', 'Value'],
        ['HEX', hex.toUpperCase()],
        ['RGB', `rgb(${r}, ${g}, ${b})`],
        ['HSL', `hsl(${h}, ${s}%, ${l}%)`],
        ['Contrast vs #FFFFFF', `${contrastWhite.toFixed(2)}:1 (${contrastWhite >= 4.5 ? 'WCAG AA Pass' : 'Fail AA'})`],
        ['Contrast vs #000000', `${contrastBlack.toFixed(2)}:1 (${contrastBlack >= 4.5 ? 'WCAG AA Pass' : 'Fail AA'})`],
      ],
    };
  }

  if (slug === 'hex-encoder') {
    const bytes = new TextEncoder().encode(input);
    return { text: Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(' ') };
  }

  if (slug === 'hex-decoder') {
    const tokens = input.trim().split(/[\s:_-]+/).filter(Boolean);
    if (!tokens.length || tokens.some((token) => !/^(?:0x)?[0-9a-f]+$/i.test(token))) throw new Error('Enter hexadecimal bytes only (spaces and : _ - separators are allowed); remove invalid characters and try again.');
    const clean = tokens.map((token) => token.replace(/^0x/i, '')).join('');
    if (!clean || !/^[0-9a-f]+$/i.test(clean)) throw new Error('Enter hexadecimal bytes only (spaces and : _ - separators are allowed); remove invalid characters and try again.');
    if (clean.length % 2 !== 0) throw new Error('Hex input has an odd number of digits; add the missing nibble or remove the extra digit.');
    const bytes = new Uint8Array(clean.length / 2);
    for (let i = 0; i < clean.length; i += 2) bytes[i / 2] = parseInt(clean.slice(i, i + 2), 16);
    try { return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes) }; }
    catch { throw new Error('These hex bytes are not valid UTF-8. Check the byte values or use a byte viewer.'); }
  }

  if (slug === 'binary-converter') {
    const action = String(values.action || 'encode');
    if (action === 'decode') {
      const chunks = input.trim().split(/\s+/).filter(Boolean);
      const bytes = new Uint8Array(chunks.map((c) => {
        if (!/^[01]{1,8}$/.test(c)) throw new Error(`Invalid binary byte: "${c}"`);
        return parseInt(c, 2);
      }));
      return { text: new TextDecoder().decode(bytes) };
    }
    const bytes = new TextEncoder().encode(input);
    return { text: Array.from(bytes, (b) => b.toString(2).padStart(8, '0')).join(' ') };
  }

  if (slug === 'ascii-converter') {
    const action = String(values.action || 'encode');
    if (action === 'decode') {
      const codes = input.trim().split(/[\s,]+/).filter(Boolean).map(Number);
      if (codes.some((n) => !Number.isInteger(n) || n < 0 || n > 127)) throw new Error('Enter decimal ASCII codes between 0 and 127.');
      return { text: String.fromCharCode(...codes) };
    }
    return { text: Array.from(input, (ch) => ch.charCodeAt(0)).join(' ') };
  }

  if (slug === 'unicode-converter') {
    const action = String(values.action || 'encode');
    if (action === 'decode') {
      return {
        text: input.replace(/\\u\{([0-9a-f]+)\}|\\u([0-9a-f]{4})/gi, (_, a, b) =>
          String.fromCodePoint(parseInt(a || b, 16)),
        ),
      };
    }
    return {
      text: Array.from(input, (ch) => `\\u{${ch.codePointAt(0)!.toString(16).toUpperCase()}}`).join(''),
    };
  }

  if (slug === 'rot13') {
    return {
      text: input.replace(/[a-zA-Z]/g, (c) => {
        const base = c <= 'Z' ? 65 : 97;
        return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
      }),
    };
  }

  if (slug === 'morse-code') {
    const MORSE: Record<string, string> = {
      A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---',
      K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-',
      U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
      0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.',
    };
    const REV = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));
    if (String(values.action || 'encode') === 'decode') {
      return {
        text: input.trim().split(/\s*\/\s*|\s{3,}/).map((word) =>
          word.trim().split(/\s+/).map((tok) => REV[tok] ?? '?').join(''),
        ).join(' '),
      };
    }
    return {
      text: input.toUpperCase().trim().split(/\s+/).map((w) =>
        [...w].map((c) => MORSE[c] ?? '').filter(Boolean).join(' '),
      ).join(' / '),
    };
  }

  if (slug === 'base32-encoder') {
    const ALPH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    if (String(values.action || 'encode') === 'decode') {
      const clean = input.toUpperCase().replace(/=+$/, '').replace(/\s+/g, '');
      let bits = 0; let val = 0;
      const bytes: number[] = [];
      for (const ch of clean) {
        const idx = ALPH.indexOf(ch);
        if (idx < 0) throw new Error(`Invalid Base32 character: ${ch}`);
        val = (val << 5) | idx;
        bits += 5;
        if (bits >= 8) { bytes.push((val >>> (bits - 8)) & 255); bits -= 8; }
      }
      return { text: new TextDecoder().decode(new Uint8Array(bytes)) };
    }
    const data = new TextEncoder().encode(input);
    let bits = 0; let val = 0; let out = '';
    for (const byte of data) {
      val = (val << 8) | byte;
      bits += 8;
      while (bits >= 5) { out += ALPH[(val >>> (bits - 5)) & 31]; bits -= 5; }
    }
    if (bits > 0) out += ALPH[(val << (5 - bits)) & 31];
    while (out.length % 8 !== 0) out += '=';
    return { text: out };
  }

  if (slug === 'subnet-calculator') {
    const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(input.trim());
    if (!m) throw new Error('Enter IPv4 CIDR notation like 192.168.1.0/24.');
    const octets = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
    const prefix = Number(m[5]);
    if (octets.some((o) => o > 255) || prefix > 32) throw new Error('IPv4 octets must be 0–255 and prefix 0–32.');
    const ip = (((octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>> 0);
    const mask = prefix === 0 ? 0 : ((0xffffffff << (32 - prefix)) >>> 0);
    const network = (ip & mask) >>> 0;
    const broadcast = (network | (~mask >>> 0)) >>> 0;
    const toIp = (v: number) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255].join('.');
    const total = 2 ** (32 - prefix);
    const usable = prefix >= 31 ? total : Math.max(0, total - 2);
    return {
      meta: `${toIp(network)}/${prefix} · ${usable.toLocaleString()} usable ${usable === 1 ? 'host' : 'hosts'}`,
      rows: [
        ['Field', 'Value'],
        ['Network Address', toIp(network)],
        ['Broadcast Address', toIp(broadcast)],
        ['Subnet Mask', toIp(mask)],
        ['Wildcard Mask', toIp((~mask) >>> 0)],
        ['First Usable Host', prefix >= 31 ? toIp(network) : toIp((network + 1) >>> 0)],
        ['Last Usable Host', prefix >= 31 ? toIp(broadcast) : toIp((broadcast - 1) >>> 0)],
        ['Total / Usable IPs', `${total.toLocaleString()} / ${usable.toLocaleString()}`],
      ],
    };
  }

  if (slug === 'ip-converter') {
    const parts = input.trim().split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      throw new Error('Enter a valid IPv4 address (e.g. 192.168.1.1).');
    }
    const intVal = (((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0);
    const hex = parts.map((p) => p.toString(16).padStart(2, '0')).join('');
    return {
      meta: `IPv4 ${parts.join('.')}`,
      rows: [
        ['Format', 'Value'],
        ['Dotted Decimal', parts.join('.')],
        ['32-bit Integer', String(intVal)],
        ['Binary', parts.map((p) => p.toString(2).padStart(8, '0')).join('.')],
        ['Hexadecimal', `0x${hex.toUpperCase()}`],
        ['IPv6-Mapped', `::ffff:${hex.slice(0, 4)}:${hex.slice(4)}`],
      ],
    };
  }

  if (slug === 'chmod-calculator') {
    const raw = input.trim();
    const rwx = (d: number) => `${d & 4 ? 'r' : '-'}${d & 2 ? 'w' : '-'}${d & 1 ? 'x' : '-'}`;
    let digits: number[];
    let octalText: string;
    if (/^[0-7]{3}$/.test(raw)) {
      digits = raw.split('').map(Number);
      octalText = raw;
    } else if (/^[r-][w-][x-][r-][w-][x-][r-][w-][x-]$/.test(raw)) {
      const triad = (s: string) => (s[0] === 'r' ? 4 : 0) + (s[1] === 'w' ? 2 : 0) + (s[2] === 'x' ? 1 : 0);
      digits = [triad(raw.slice(0, 3)), triad(raw.slice(3, 6)), triad(raw.slice(6, 9))];
      octalText = digits.join('');
    } else if (/^([ugo]+=[rwx-]*(,\s*)?)+$/.test(raw.replace(/\s+/g, ''))) {
      const acc = [0, 0, 0];
      for (const clause of raw.replace(/\s+/g, '').split(',')) {
        const m = /^([ugo]+)=([rwx-]*)$/.exec(clause);
        if (!m) throw new Error('Enter a 3-digit octal mode like 755 or a 9-char symbolic string like rwxr-xr-x.');
        const value = (m[2].includes('r') ? 4 : 0) + (m[2].includes('w') ? 2 : 0) + (m[2].includes('x') ? 1 : 0);
        const targets = m[1] === 'a' ? [0, 1, 2] : [...m[1]].map((c) => (c === 'u' ? 0 : c === 'g' ? 1 : 2));
        for (const idx of targets) acc[idx] = value;
      }
      digits = acc;
      octalText = acc.join('');
    } else {
      throw new Error('Enter a 3-digit octal mode like 755 or a 9-char symbolic string like rwxr-xr-x.');
    }
    const [u, g, o] = digits;
    const sym = `${rwx(u)}${rwx(g)}${rwx(o)}`;
    return {
      meta: `chmod ${octalText} · ${sym}`,
      rows: [
        ['Scope', 'Octal', 'Symbolic', 'Permissions'],
        ['Owner (u)', String(u), rwx(u), `${u & 4 ? 'Read ' : ''}${u & 2 ? 'Write ' : ''}${u & 1 ? 'Execute' : ''}`.trim() || 'None'],
        ['Group (g)', String(g), rwx(g), `${g & 4 ? 'Read ' : ''}${g & 2 ? 'Write ' : ''}${g & 1 ? 'Execute' : ''}`.trim() || 'None'],
        ['Other (o)', String(o), rwx(o), `${o & 4 ? 'Read ' : ''}${o & 2 ? 'Write ' : ''}${o & 1 ? 'Execute' : ''}`.trim() || 'None'],
      ],
    };
  }

  if (slug === 'semver-parser') {
    const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/.exec(input.trim());
    if (!m) throw new Error('Enter a valid SemVer string (e.g. 2.4.1-beta.2+build.12).');
    const [major, minor, patch] = [Number(m[1]), Number(m[2]), Number(m[3])];
    return {
      meta: `v${major}.${minor}.${patch}`,
      rows: [
        ['Component', 'Value'],
        ['Major / Minor / Patch', `${major} / ${minor} / ${patch}`],
        ['Pre-release', m[4] || '(none)'],
        ['Build Metadata', m[5] || '(none)'],
        ['Next Patch', `${major}.${minor}.${patch + 1}`],
        ['Next Minor', `${major}.${minor + 1}.0`],
        ['Next Major', `${major + 1}.0.0`],
      ],
    };
  }

  if (slug === 'slug-generator') {
    const sep = String(values.separator || '-');
    const slugified = input
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, sep)
      .replace(new RegExp(`^\\${sep}+|\\${sep}+$`, 'g'), '');
    return { text: slugified };
  }

  if (slug === 'nanoid-generator' || slug === 'random-string') {
    const len = Math.max(4, Math.min(128, Number(values.length) || 21));
    const count = Math.max(1, Math.min(50, Number(values.count) || 5));
    const mode = String(values.alphabet || 'standard');
    const alph = mode === 'hex'
      ? '0123456789abcdef'
      : mode === 'alnum' || mode === 'alphanumeric'
        ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
        : mode === 'lower'
          ? 'abcdefghijklmnopqrstuvwxyz0123456789'
          : 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
    const out = Array.from({ length: count }, () => {
      const rand = new Uint32Array(len);
      crypto.getRandomValues(rand);
      return Array.from(rand, (v) => alph[v % alph.length]).join('');
    });
    return { meta: `Generated ${count} ${count === 1 ? 'ID' : 'IDs'} (${len} ${len === 1 ? 'character' : 'characters'} each).`, text: out.join('\n') };
  }

  if (slug === 'hmac-generator') {
    const secret = String(values.secret || '');
    if (!secret) throw new Error('Enter a signing secret.');
    const alg = String(values.algorithm || 'SHA-256') as 'SHA-256' | 'SHA-512';
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: alg }, false, ['sign']);
    const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(input)));
    const hex = Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('');
    let bin = '';
    for (const b of sig) bin += String.fromCharCode(b);
    return { meta: `HMAC-${alg}`, text: `Hex:    ${hex}\nBase64: ${btoa(bin)}` };
  }

  if (slug === 'jwt-generator') {
    const secret = String(values.secret || '');
    if (!secret) throw new Error('Enter an HS256 signing secret.');
    let payloadObj: unknown;
    try {
      payloadObj = JSON.parse(input || '{}');
    } catch {
      throw new Error('Payload must be valid JSON.');
    }
    const headerB64 = encodeBase64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }), true);
    const payloadB64 = encodeBase64(JSON.stringify(payloadObj), true);
    const signingInput = `${headerB64}.${payloadB64}`;
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signingInput)));
    let bin = '';
    for (const b of sig) bin += String.fromCharCode(b);
    const sigB64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return { meta: 'Signed HS256 JWT locally.', text: `${signingInput}.${sigB64}` };
  }

  if (slug === 'totp-generator') {
    const secretClean = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
    if (secretClean.length < 8) throw new Error('Enter a Base32 TOTP secret (at least 8 characters).');
    const ALPH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    let bits = 0; let val = 0;
    const keyBytes: number[] = [];
    for (const ch of secretClean) {
      val = (val << 5) | ALPH.indexOf(ch);
      bits += 5;
      if (bits >= 8) { keyBytes.push((val >>> (bits - 8)) & 255); bits -= 8; }
    }
    const step = 30;
    const nowSec = Math.floor(Date.now() / 1000);
    const counter = Math.floor(nowSec / step);
    const msg = new Uint8Array(8);
    let c = BigInt(counter);
    for (let i = 7; i >= 0; i -= 1) { msg[i] = Number(c & 0xffn); c >>= 8n; }
    const key = await crypto.subtle.importKey('raw', new Uint8Array(keyBytes), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
    const hmac = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg));
    const offset = hmac[hmac.length - 1] & 0x0f;
    const codeInt = ((hmac[offset] & 0x7f) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
    const otp = String(codeInt % 1_000_000).padStart(6, '0');
    const remaining = step - (nowSec % step);
    return { meta: `6-digit TOTP · valid for ~${remaining}s`, text: otp };
  }

  if (slug === 'curl-generator' || slug === 'fetch-generator') {
    const url = String(values.url || '').trim();
    if (!url) throw new Error('Enter a URL.');
    const method = String(values.method || 'POST').toUpperCase();
    const body = String(values.body || '').trim();
    if (slug === 'curl-generator') {
      const lines = [`curl -X ${method} "${url}"`, `  -H "Content-Type: application/json"`];
      if (!['GET', 'HEAD'].includes(method) && body) lines.push(`  -d '${body.replace(/'/g, "'\\''")}'`);
      return { text: lines.join(' \\\n'), format: 'code' };
    }
    const opts: string[] = [`  method: ${JSON.stringify(method)}`, `  headers: { "Content-Type": "application/json" }`];
    if (!['GET', 'HEAD'].includes(method) && body) opts.push(`  body: JSON.stringify(${body})`);
    return { text: `const response = await fetch(${JSON.stringify(url)}, {\n${opts.join(',\n')}\n});\nconst data = await response.json();`, format: 'code' };
  }

  if (slug === 'http-status') {
    const CODES: [string, string, string][] = [
      ['200', 'OK', 'Standard success response'],
      ['201', 'Created', 'Resource created successfully'],
      ['204', 'No Content', 'Success with empty response body'],
      ['301', 'Moved Permanently', 'Permanent URL redirect'],
      ['302', 'Found', 'Temporary URL redirect'],
      ['304', 'Not Modified', 'Cached copy is still valid'],
      ['400', 'Bad Request', 'Malformed syntax or invalid parameters'],
      ['401', 'Unauthorized', 'Authentication required or failed'],
      ['403', 'Forbidden', 'Authenticated but lacks permission'],
      ['404', 'Not Found', 'Requested resource does not exist'],
      ['409', 'Conflict', 'State conflict (e.g. duplicate resource)'],
      ['422', 'Unprocessable Entity', 'Validation error on well-formed payload'],
      ['429', 'Too Many Requests', 'Rate limit exceeded'],
      ['500', 'Internal Server Error', 'Unhandled server-side failure'],
      ['502', 'Bad Gateway', 'Invalid response from upstream server'],
      ['503', 'Service Unavailable', 'Server overloaded or under maintenance'],
      ['504', 'Gateway Timeout', 'Upstream server did not respond in time'],
    ];
    const q = input.trim().toLowerCase();
    const filtered = q ? CODES.filter(([c, t, d]) => `${c} ${t} ${d}`.toLowerCase().includes(q)) : CODES;
    return { meta: `${filtered.length} matching ${filtered.length === 1 ? 'status code' : 'status codes'}`, rows: [['Code', 'Status', 'Meaning'], ...filtered] };
  }

  if (slug === 'mime-lookup') {
    const MIMES: [string, string][] = [
      ['.pdf', 'application/pdf'], ['.png', 'image/png'], ['.jpg / .jpeg', 'image/jpeg'],
      ['.webp', 'image/webp'], ['.avif', 'image/avif'], ['.svg', 'image/svg+xml'],
      ['.json', 'application/json'], ['.csv', 'text/csv'], ['.html', 'text/html'],
      ['.css', 'text/css'], ['.js / .mjs', 'text/javascript'], ['.wasm', 'application/wasm'],
      ['.zip', 'application/zip'], ['.mp3', 'audio/mpeg'], ['.wav', 'audio/wav'], ['.mp4', 'video/mp4'],
    ];
    const q = input.trim().toLowerCase();
    const filtered = q ? MIMES.filter(([ext, mime]) => `${ext} ${mime}`.toLowerCase().includes(q)) : MIMES;
    return { meta: `${filtered.length} ${filtered.length === 1 ? 'MIME type' : 'MIME types'}`, rows: [['Extension', 'MIME Type'], ...filtered] };
  }

  if (slug === 'gitignore-generator') {
    const stack = String(values.stack || 'node');
    const TEMPLATES: Record<string, string> = {
      node: 'node_modules/\ndist/\n.astro/\n.env\n.env.*\n*.log\n.DS_Store\n',
      python: '__pycache__/\n*.py[cod]\n.venv/\nvenv/\ndist/\n.env\n.pytest_cache/\n',
      go: 'bin/\n*.exe\n*.test\n*.out\nvendor/\n.env\n',
      rust: 'target/\nCargo.lock\n**/*.rs.bk\n.env\n',
      java: '*.class\n*.log\n*.jar\n*.war\n*.ear\ntarget/\n.gradle/\n',
      macos: '.DS_Store\n._*\n.Spotlight-V100\n.Trashes\n',
    };
    return { meta: `.gitignore template (${stack})`, text: TEMPLATES[stack] ?? TEMPLATES.node, format: 'code' };
  }

  if (slug === 'conventional-commit') {
    const type = String(values.type || 'feat');
    const scope = String(values.scope || '').trim();
    const subject = String(values.subject || '').trim();
    if (!subject) throw new Error('Enter a commit subject.');
    const breaking = Boolean(values.breaking);
    const header = `${type}${scope ? `(${scope})` : ''}${breaking ? '!' : ''}: ${subject}`;
    return { text: header, format: 'code' };
  }

  if (slug === 'sql-minifier' || slug === 'css-minifier' || slug === 'html-minifier') {
    const min = slug === 'css-minifier'
      ? input.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/\s*([{}:;,])\s*/g, '$1').trim()
      : slug === 'html-minifier'
        ? input.replace(/<!--[\s\S]*?-->/g, '').replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ').trim()
        : input.replace(/--[^\n]*/g, '').replace(/\s+/g, ' ').trim();
    return { meta: `Minified ${input.length} → ${min.length} chars.`, text: min, format: 'code' };
  }

  throw new Error(`Unknown dev-suite tool: ${slug}`);
};
