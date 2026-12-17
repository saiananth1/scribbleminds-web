import type { WorkbenchOutput } from '../types';

function b64EncodeBytes(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(bin);
}

function toWords(input: string): string[] {
  return input.trim().replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[\s_\-./]+/).filter(Boolean);
}

function ipToInt(ip: string): number {
  const parts = ip.trim().split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) throw new Error(`Invalid IPv4 address: ${ip}`);
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
}

function intToIp(n: number): string {
  return `${(n >>> 24) & 255}.${(n >>> 16) & 255}.${(n >>> 8) & 255}.${n & 255}`;
}

function parseCidr(cidr: string): { ip: number; prefix: number } {
  const m = /^\s*(\d{1,3}(?:\.\d{1,3}){3})(?:\/(\d{1,2}))?\s*$/.exec(cidr);
  if (!m) throw new Error(`Invalid CIDR: ${cidr}`);
  return { ip: ipToInt(m[1]), prefix: m[2] === undefined ? 32 : Number(m[2]) };
}

function pem(label: string, der: ArrayBuffer): string {
  const b64 = b64EncodeBytes(new Uint8Array(der));
  const lines = b64.match(/.{1,64}/g) ?? [];
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----`;
}

const HTTP_HEADERS: [string, string][] = [
  ['Accept', 'Media types the client can process (e.g. application/json).'],
  ['Accept-Language', 'Preferred languages, e.g. en-US,en;q=0.9.'],
  ['Authorization', 'Credentials, usually “Bearer <token>” or Basic base64.'],
  ['Cache-Control', 'Directives such as no-cache, max-age=3600.'],
  ['Content-Language', 'Language of the response body.'],
  ['Content-Length', 'Size of the request/response body in bytes.'],
  ['Content-Type', 'Media type of the body, e.g. application/json; charset=utf-8.'],
  ['Cookie', 'Name/value pairs sent to the server.'],
  ['ETag', 'Opaque version identifier for a resource.'],
  ['Host', 'Target host (required in HTTP/1.1).'],
  ['If-Modified-Since', 'Send only if modified after this date.'],
  ['If-None-Match', 'Send only if the ETag differs.'],
  ['Origin', 'Origin of the request (CORS).'],
  ['Referer', 'URL of the page that triggered the request.'],
  ['User-Agent', 'Identifies the client software.'],
  ['X-Request-Id', 'Correlation id for tracing a request end-to-end.'],
];

const GIT_COMMANDS: [string, string][] = [
  ['git status', 'Show working tree status.'],
  ['git add -p', 'Stage hunks interactively.'],
  ['git commit -m "..."', 'Record staged changes with a message.'],
  ['git commit --amend --no-edit', 'Fold staged changes into the last commit.'],
  ['git switch -c feat/name', 'Create and switch to a new branch.'],
  ['git checkout/restore <file>', 'Discard local changes to a file (restore).'],
  ['git stash push -m "..."', 'Shelve uncommitted work.'],
  ['git stash pop', 'Restore the most recent stash.'],
  ['git log --oneline -20', 'Compact history view.'],
  ['git diff HEAD~1', 'Changes in the last commit.'],
  ['git blame <file>', 'Who changed each line last.'],
  ['git rebase -i HEAD~3', 'Interactive rebase of the last 3 commits.'],
  ['git cherry-pick <sha>', 'Apply another commit here.'],
  ['git revert <sha>', 'Undo a commit with a new inverse commit.'],
  ['git reset --soft HEAD~1', 'Undo last commit, keep changes staged.'],
  ['git tag -a v1.0.0 -m "..."', 'Annotated release tag.'],
  ['git remote -v', 'List remotes.'],
  ['git fetch --all --prune', 'Update remote refs, prune stale branches.'],
  ['git worktree list', 'List linked worktrees.'],
  ['git clean -nd', 'Dry-run: list untracked files that would be removed.'],
];

const REGEX_LIBRARY: [string, string, string][] = [
  ['Email', '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}', 'Standard email addresses.'],
  ['URL', 'https?://[^\\s/$.?#].[^\\s]*', 'http/https URLs (loose).'],
  ['IPv4', '\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b', 'Dotted-quad IPv4.'],
  ['Date (ISO)', '\\b\\d{4}-\\d{2}-\\d{2}\\b', 'YYYY-MM-DD.'],
  ['UUID', '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}', 'UUID any version.'],
  ['Hex color', '#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\\b', 'CSS hex colors.'],
  ['Phone (loose)', '\\+?\\d[\\d\\s().-]{6,}\\d', 'Phone-like digit runs.'],
  ['Slug', '^[a-z0-9]+(?:-[a-z0-9]+)*$', 'URL slug whole string.'],
  ['Strong password lookahead', '(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^\\w\\s]).{12,}', '12+ chars with mixed classes.'],
  ['SemVer', '\\b(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(?:-([0-9A-Za-z.-]+))?(?:\\+([0-9A-Za-z.-]+))?\\b', 'Semantic versions.'],
];

export async function processDevExtras(
  slug: string,
  values: Record<string, unknown>,
  files: readonly File[],
): Promise<WorkbenchOutput | null> {
  const input = String(values.input || '');
  const num = (k: string, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };

  if (slug === 'browser-info') {
    const nav = navigator as Navigator & { userAgentData?: { brands?: { brand: string; version: string }[]; platform?: string; mobile?: boolean } };
    return {
      meta: `Current browser information · user agent: ${nav.userAgent}`,
      rows: [
        ['Property', 'Value'],
        ['User agent', nav.userAgent],
        ['Platform', nav.platform || nav.userAgentData?.platform || '—'],
        ['Language', nav.language || '—'],
        ['Languages', (nav.languages ?? []).join(', ') || '—'],
        ['Online', nav.onLine ? 'yes' : 'no'],
        ['Cores', String(nav.hardwareConcurrency ?? '—')],
        ['Device memory', `${(nav as Navigator & { deviceMemory?: number }).deviceMemory ?? '—'} GB (approx.)`],
        ['Viewport', `${window.innerWidth} × ${window.innerHeight}`],
        ['Screen', `${window.screen.width} × ${window.screen.height}`],
        ['Device pixel ratio', String(window.devicePixelRatio)],
        ['Cookies enabled', nav.cookieEnabled ? 'yes' : 'no'],
        ['Touch points', String(nav.maxTouchPoints)],
        ['WebGL', (() => { try { return document.createElement('canvas').getContext('webgl') ? 'supported' : 'unavailable'; } catch { return 'unavailable'; } })()],
        ['WebGPU', 'gpu' in navigator ? 'supported' : 'unavailable'],
        ['Clipboard', 'clipboard' in navigator ? 'supported' : 'unavailable'],
        ['Camera/mic (getUserMedia)', 'mediaDevices' in navigator ? 'supported' : 'unavailable'],
      ],
    };
  }

  if (slug === 'viewport-calculator') {
    const w = Math.round(num('width', window.innerWidth || 1280));
    const h = Math.round(num('height', window.innerHeight || 800));
    const dpr = Math.max(1, num('dpr', window.devicePixelRatio || 1));
    const landscape = w >= h;
    const breakpoint = w >= 1536 ? '2xl (≥1536px)' : w >= 1280 ? 'xl (≥1280px)' : w >= 1024 ? 'lg (≥1024px)' : w >= 768 ? 'md (≥768px)' : w >= 640 ? 'sm (≥640px)' : 'base (<640px)';
    return {
      meta: `${w} × ${h} CSS px · ${landscape ? 'landscape' : 'portrait'}`,
      rows: [
        ['Metric', 'Value'],
        ['CSS viewport', `${w} × ${h} px`],
        ['Physical pixels', `${Math.round(w * dpr)} × ${Math.round(h * dpr)} px`],
        ['Device pixel ratio', String(dpr)],
        ['Aspect ratio', `${w}:${h} (gcd-reduced)`],
        ['Orientation', landscape ? 'landscape' : 'portrait'],
        ['Tailwind-style breakpoint', breakpoint],
        ['Safe area note', 'Test 320px mobile first, then 768px and 1280px breakpoints.'],
      ],
    };
  }

  if (slug === 'user-agent') {
    const pasted = input.trim();
    const ua = pasted || navigator.userAgent;
    const os = /Windows NT ([^;]+)/.exec(ua)?.[1]
      ? `Windows NT ${/Windows NT ([^;]+)/.exec(ua)![1]}`
      : /Android ([\d.]+)/.exec(ua)?.[1] ? `Android ${/Android ([\d.]+)/.exec(ua)![1]}`
      : /iPhone OS ([\d_]+)/.exec(ua)?.[1] ? `iOS ${/iPhone OS ([\d_]+)/.exec(ua)![1].replace(/_/g, '.')}`
      : /Mac OS X ([\d_]+)/.exec(ua)?.[1] ? `macOS ${/Mac OS X ([\d_]+)/.exec(ua)![1].replace(/_/g, '.')}`
      : /Linux/.test(ua) ? 'Linux' : 'Unknown';
    const browser = /Edg\/([\d.]+)/.exec(ua)?.[1] ? `Microsoft Edge ${/Edg\/([\d.]+)/.exec(ua)![1]}`
      : /OPR\/([\d.]+)/.exec(ua)?.[1] ? `Opera ${/OPR\/([\d.]+)/.exec(ua)![1]}`
      : /Chrome\/([\d.]+)/.exec(ua)?.[1] ? `Chrome ${/Chrome\/([\d.]+)/.exec(ua)![1]}`
      : /Firefox\/([\d.]+)/.exec(ua)?.[1] ? `Firefox ${/Firefox\/([\d.]+)/.exec(ua)![1]}`
      : /Version\/([\d.]+).*Safari/.exec(ua)?.[1] ? `Safari ${/Version\/([\d.]+).*Safari/.exec(ua)![1]}` : 'Unknown';
    const device = /iPad/.test(ua) ? 'Tablet (iPad)' : /Android/.test(ua) && !/Mobile/.test(ua) ? 'Tablet (Android)' : /Mobile|iPhone/.test(ua) ? 'Mobile' : 'Desktop';
    return {
      meta: `${browser} on ${os} (${device}) · ${pasted ? 'parsed pasted user agent' : 'showing current browser user agent (paste a UA to inspect another)'}`,
      rows: [['Property', 'Value'], ['Source', pasted ? 'Pasted user agent' : 'Current browser fallback'], ['Browser', browser], ['Operating system', os], ['Device class', device], ['Raw user agent', ua]],
    };
  }

  if (slug === 'secret-generator') {
    const rawBytes = num('bytes', 32);
    if (!Number.isInteger(rawBytes) || rawBytes < 8 || rawBytes > 256) throw new Error('Choose a whole number of bytes from 8 to 256.');
    const bytes = rawBytes;
    const count = Math.max(1, Math.min(25, Math.round(num('count', 5))));
    const encoding = String(values.encoding || 'hex');
    const out: string[] = [];
    for (let i = 0; i < count; i += 1) {
      const buf = crypto.getRandomValues(new Uint8Array(bytes));
      out.push(encoding === 'base64' ? b64EncodeBytes(buf) : encoding === 'base64url' ? b64EncodeBytes(buf).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join(''));
    }
    return { meta: `${count} ${count === 1 ? 'secret' : 'secrets'}, ${bytes} bytes each (${encoding}).`, text: out.join('\n') };
  }

  if (slug === 'key-pair-generator') {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const jwkPub = await crypto.subtle.exportKey('jwk', kp.publicKey);
    const jwkPriv = await crypto.subtle.exportKey('jwk', kp.privateKey);
    const spki = await crypto.subtle.exportKey('spki', kp.publicKey).catch(() => null);
    const privateText = JSON.stringify(jwkPriv, null, 2);
    return { meta: 'ECDSA P-256 key pair generated. Public key shown; private key is a separate download.', text: `Public key (JWK):\n${JSON.stringify(jwkPub, null, 2)}${spki ? `\n\nPublic key (PEM):\n${pem('PUBLIC KEY', spki)}` : ''}`, format: 'code', downloads: [{ filename: 'ecdsa-p256-private.jwk', blob: new Blob([privateText], { type: 'application/json' }) }] };
  }

  if (slug === 'rsa-key-generator') {
    const bits = Math.round(num('bits', 2048));
    if (![2048, 3072, 4096].includes(bits)) throw new Error('RSA key size must be 2048, 3072, or 4096 bits.');
    const kp = await crypto.subtle.generateKey(
      { name: 'RSA-OAEP', modulusLength: bits, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true,
      ['encrypt', 'decrypt'],
    );
    const spki = await crypto.subtle.exportKey('spki', kp.publicKey);
    const pkcs8 = await crypto.subtle.exportKey('pkcs8', kp.privateKey);
    const publicPem = pem('PUBLIC KEY', spki);
    const privatePem = pem('PRIVATE KEY', pkcs8);
    return { meta: `RSA-${bits} key pair generated. Public key shown; private key is a separate download.`, text: publicPem, format: 'code', downloads: [{ filename: `rsa-${bits}-private.pem`, blob: new Blob([privatePem], { type: 'application/x-pem-file' }) }] };
  }

  if (slug === 'ssh-key-generator') {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const raw = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
    const encoders: Uint8Array[] = [];
    const pushStr = (data: Uint8Array) => {
      const len = new Uint8Array(4);
      new DataView(len.buffer).setUint32(0, data.length);
      encoders.push(len, data);
    };
    pushStr(new TextEncoder().encode('ecdsa-sha2-nistp256'));
    pushStr(new TextEncoder().encode('nistp256'));
    pushStr(raw);
    const totalLen = encoders.reduce((s, a) => s + a.length, 0);
    const blob = new Uint8Array(totalLen);
    let off = 0;
    for (const part of encoders) { blob.set(part, off); off += part.length; }
    const comment = String(values.comment || 'scribbleminds-browser').replace(/\s+/g, '-');
    const clean = `ecdsa-sha2-nistp256 ${b64EncodeBytes(blob)} ${comment}`;
    return { meta: 'OpenSSH ECDSA P-256 public key. Private JWK is provided as a separate download.', text: clean, format: 'code', downloads: [{ filename: 'openssh-ecdsa-p256-private.jwk', blob: new Blob([JSON.stringify(await crypto.subtle.exportKey('jwk', kp.privateKey), null, 2)], { type: 'application/json' }) }] };
  }

  if (slug === 'javascript-playground') {
    const code = input;
    const logs: string[] = [];
    const workerSource = `
      const fmtVal = (v) => {
        if (typeof v === 'string') return v;
        try { return JSON.stringify(v, null, 2) ?? String(v); } catch { return String(v); }
      };
      const logs = [];
      const fakeConsole = {
        log: (...args) => logs.push(args.map(fmtVal).join(' ')),
        info: (...args) => logs.push(args.map(fmtVal).join(' ')),
        warn: (...args) => logs.push('warn: ' + args.map(fmtVal).join(' ')),
        error: (...args) => logs.push('error: ' + args.map(fmtVal).join(' ')),
        table: (v) => logs.push(fmtVal(v)),
      };
      self.onmessage = async (ev) => {
        try {
          const fn = new Function('console', 'return (async () => {\\n' + ev.data + '\\n})();');
          const result = await fn(fakeConsole);
          if (result !== undefined) logs.push('=> ' + fmtVal(result));
          self.postMessage({ ok: true, logs });
        } catch (err) {
          self.postMessage({ ok: false, error: err && err.message ? err.message : String(err) });
        }
      };
    `;
    const blobUrl = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
    try {
      const workerLogs = await new Promise<string[]>((resolve, reject) => {
        const worker = new Worker(blobUrl);
        let settled = false;
        const finish = (fn: () => void) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          worker.terminate();
          URL.revokeObjectURL(blobUrl);
          fn();
        };
        const timer = setTimeout(() => {
          finish(() => reject(new Error('Timed out after 3 seconds.')));
        }, 3000);
        worker.onmessage = (ev: MessageEvent<{ ok: boolean; logs?: string[]; error?: string }>) => {
          if (ev.data?.ok) finish(() => resolve(ev.data.logs ?? []));
          else finish(() => reject(new Error(ev.data?.error || 'Execution failed.')));
        };
        worker.onerror = (ev) => {
          finish(() => reject(new Error(ev.message || 'Syntax or runtime error.')));
        };
        worker.postMessage(code);
      });
      logs.push(...workerLogs);
    } catch (err) {
      throw new Error(`JavaScript execution failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    return { meta: 'JavaScript executed in an isolated worker (sync + top-level await supported).', text: logs.join('\n') || '(No output — use console.log(...).)', format: 'code' };
  }

  if (slug === 'code-to-image') {
    const code = input || '// Paste code to render';
    const width = 1200;
    const lines = code.split('\n').slice(0, 60);
    const lineH = 28;
    const height = Math.max(160, lines.length * lineH + 72);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#111c30';
    ctx.fillRect(0, 0, width, 36);
    ctx.fillStyle = '#f87171'; ctx.beginPath(); ctx.arc(24, 18, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(44, 18, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#34d399'; ctx.beginPath(); ctx.arc(64, 18, 6, 0, Math.PI * 2); ctx.fill();
    ctx.font = '400 17px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textBaseline = 'top';
    lines.forEach((line, i) => {
      const y = 52 + i * lineH;
      ctx.fillStyle = '#64748b';
      ctx.fillText(String(i + 1).padStart(3, ' '), 12, y);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(line.slice(0, 95), 56, y);
    });
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed.'))), 'image/png'));
    return { meta: `Rendered ${lines.length} ${lines.length === 1 ? 'line' : 'lines'} to a ${width}×${height} PNG.`, downloads: [{ filename: 'code.png', blob, previewKind: 'img' }] };
  }

  if (slug === 'octal-converter') {
    const mode = String(values.mode || 'encode');
    if (mode === 'decode') {
      const bytes = input.trim().split(/\s+/).filter(Boolean).map((tok) => {
        const n = parseInt(tok, 8);
        if (!Number.isFinite(n) || n < 0 || n > 255) throw new Error(`Invalid octal byte: ${tok}`);
        return n;
      });
      return { text: new TextDecoder().decode(new Uint8Array(bytes)) };
    }
    return { text: Array.from(new TextEncoder().encode(input), (b) => b.toString(8).padStart(3, '0')).join(' ') };
  }

  if (slug === 'code-point-converter') {
    const mode = String(values.mode || 'encode');
    if (mode === 'decode') {
      const cps = input.match(/U\+[0-9A-Fa-f]{4,6}/g) ?? [];
      return { text: cps.map((tok) => String.fromCodePoint(parseInt(tok.slice(2), 16))).join('') };
    }
    return { text: [...input].map((c) => `U+${(c.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`).join(' ') };
  }

  if (slug === 'unicode-inspector') {
    const rows: string[][] = [['Char', 'Code point', 'UTF-8 bytes', 'UTF-16 units', 'Class']];
    for (const ch of input.slice(0, 500)) {
      const cp = ch.codePointAt(0) ?? 0;
      const utf8 = new TextEncoder().encode(ch).length;
      const cls = /\s/.test(ch) ? 'whitespace' : /\p{L}/u.test(ch) ? 'letter' : /\p{N}/u.test(ch) ? 'number' : /\p{P}/u.test(ch) ? 'punctuation' : /\p{S}/u.test(ch) ? 'symbol' : 'other';
      rows.push([ch === ' ' ? '␣' : ch, `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`, String(utf8), String(ch.length), cls]);
    }
    const count = rows.length - 1;
    return { meta: `${count} ${count === 1 ? 'character' : 'characters'} inspected.`, rows };
  }

  if (slug === 'whitespace-visualizer') {
    const out = input.replace(/ /g, '␣').replace(/\t/g, '⇥').replace(/\n/g, '⏎\n').replace(/\r/g, '␍');
    return { meta: 'Spaces shown as ␣, tabs as ⇥, line breaks as ⏎.', text: out };
  }

  if (slug === 'sentence-case' || slug === 'dot-case' || slug === 'path-case') {
    if (slug === 'sentence-case') {
      const out = input.toLowerCase().replace(/(^\s*\w|[.!?]\s*\w)/g, (m) => m.toUpperCase());
      return { text: out };
    }
    const words = toWords(input).map((w) => w.toLowerCase());
    return { text: words.join(slug === 'dot-case' ? '.' : '/') };
  }

  if (slug === 'url-cleaner' || slug === 'utm-cleaner') {
    const rawUrl = input.trim();
    try {
      const url = new URL(rawUrl);
      const removed: string[] = [];
      for (const key of [...url.searchParams.keys()]) {
        if (/^utm_/i.test(key) || ['fbclid', 'gclid', 'dclid', 'msclkid', 'mc_cid', 'mc_eid', 'igshid', 'ref_src'].includes(key.toLowerCase())) {
          removed.push(key);
          url.searchParams.delete(key);
        }
      }
      return { meta: removed.length ? `Removed ${removed.length} tracking ${removed.length === 1 ? 'parameter' : 'parameters'}: ${[...new Set(removed)].join(', ')}.` : 'No tracking parameters found.', text: url.toString() };
    } catch {
      throw new Error('Enter a valid absolute URL (including https://).');
    }
  }

  if (slug === 'utm-builder') {
    const base = String(values.url || '').trim();
    if (!base) throw new Error('Enter the base URL.');
    let url: URL;
    try { url = new URL(base); } catch { throw new Error('Enter a valid absolute URL including https://, then try again.'); }
    const set = (k: string, v: unknown) => { const s = String(v ?? '').trim(); if (s) url.searchParams.set(k, s); };
    set('utm_source', values.source);
    set('utm_medium', values.medium);
    set('utm_campaign', values.campaign);
    set('utm_term', values.term);
    set('utm_content', values.content);
    return { meta: 'Campaign URL built.', text: url.toString() };
  }

  if (slug === 'query-string-parser') {
    const raw = input.trim();
    const qs = raw.includes('?') ? raw.slice(raw.indexOf('?') + 1).split('#')[0] : raw.replace(/^\?/, '');
    const params = new URLSearchParams(qs);
    const rows: string[][] = [['Parameter', 'Value']];
    let count = 0;
    for (const [k, v] of params.entries()) { rows.push([k, v]); count += 1; }
    return { meta: `${count} ${count === 1 ? 'parameter' : 'parameters'}.`, rows, text: rows.slice(1).map(([k, v]) => `${k}=${v}`).join('\n') };
  }

  if (slug === 'query-string-builder') {
    const pairs = input.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((line) => {
      const eq = line.indexOf('=');
      return eq >= 0 ? [line.slice(0, eq).trim(), line.slice(eq + 1).trim()] as [string, string] : [line, ''] as [string, string];
    });
    const params = new URLSearchParams(pairs);
    return { meta: `${pairs.length} ${pairs.length === 1 ? 'pair' : 'pairs'} encoded.`, text: params.toString() };
  }

  if (slug === 'regex-library') {
    const q = input.toLowerCase();
    const filtered = REGEX_LIBRARY.filter(([name, , desc]) => !q || `${name} ${desc}`.toLowerCase().includes(q));
    return {
      meta: `${filtered.length} ${filtered.length === 1 ? 'pattern' : 'patterns'}.`,
      rows: [['Name', 'Pattern', 'Use'], ...filtered.map(([n, p, d]) => [n, p, d])],
      text: filtered.map(([n, p, d]) => `${n}: ${p} — ${d}`).join('\n'),
    };
  }

  if (slug === 'regex-escape') {
    return { text: input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') };
  }

  if (slug === 'regex-splitter') {
    const pattern = String(values.pattern || '');
    if (!pattern) throw new Error('Enter a pattern to split on.');
    const rx = new RegExp(pattern, String(values.flags || 'g').includes('g') ? String(values.flags || 'g') : `${values.flags || ''}g`);
    const parts = input.split(rx);
    return { meta: `Split into ${parts.length} ${parts.length === 1 ? 'part' : 'parts'}.`, text: parts.join('\n---\n') };
  }

  if (slug === 'regex-match-extractor') {
    const pattern = String(values.pattern || '');
    if (!pattern) throw new Error('Enter a pattern.');
    const flags = String(values.flags || 'g');
    const rx = new RegExp(pattern, flags.includes('g') ? flags : `${flags}g`);
    const matches = [...input.matchAll(rx)];
    const group = Math.max(0, Math.round(num('group', 0)));
    const out = matches.map((m) => m[group] ?? m[0]);
    return { meta: `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}${group ? ` (group ${group})` : ''}.`, text: out.join('\n') || '(No matches)', status: matches.length ? 'done' : 'empty' };
  }

  if (slug === 'http-headers-reference') {
    const q = input.toLowerCase();
    const filtered = HTTP_HEADERS.filter(([n, d]) => !q || `${n} ${d}`.toLowerCase().includes(q));
    return { meta: `${filtered.length} ${filtered.length === 1 ? 'header' : 'headers'}.`, rows: [['Header', 'Purpose'], ...filtered], text: filtered.map(([n, d]) => `${n}: ${d}`).join('\n') || 'No headers match. Clear the search to see all headers.', status: filtered.length ? 'done' : 'empty' };
  }

  if (slug === 'git-commands') {
    const q = input.toLowerCase();
    const filtered = GIT_COMMANDS.filter(([c, d]) => !q || `${c} ${d}`.toLowerCase().includes(q));
    return {
      meta: `${filtered.length} ${filtered.length === 1 ? 'command' : 'commands'}. Undo recipes: git restore <file> discards edits · git revert <sha> safely undoes a commit · git reset --soft HEAD~1 undoes the last commit but keeps changes staged.`,
      rows: [['Command', 'What it does'], ...filtered],
      text: filtered.map(([c, d]) => `${c}  — ${d}`).join('\n') || 'No commands match. Clear the search or try a term such as status, branch, or commit.',
      status: filtered.length ? 'done' : 'empty',
    };
  }

  if (slug === 'ascii-table') {
    const rows: string[][] = [['Char', 'Dec', 'Hex', 'Oct', 'Binary', 'Name']];
    const q = input.trim().toLowerCase();
    for (let i = 0; i < 128; i += 1) {
      const ch = String.fromCharCode(i);
      const name = i === 32 ? 'SPACE' : i < 32 || i === 127 ? 'CONTROL' : /\p{L}/u.test(ch) ? 'letter' : /\p{N}/u.test(ch) ? 'digit' : 'punctuation/symbol';
      const hex = `0x${i.toString(16).padStart(2, '0')}`;
      if (q && !`${ch} ${i} ${i.toString(16)} ${hex} ${i.toString(8)} 0${i.toString(8)} ${i.toString(2).padStart(8, '0')} ${name}`.toLowerCase().includes(q)) continue;
      rows.push([i < 32 || i === 127 ? '␣' : ch, String(i), `0x${i.toString(16).toUpperCase().padStart(2, '0')}`, `0${i.toString(8)}`, i.toString(2).padStart(8, '0'), name]);
    }
    const count = rows.length - 1;
    return { meta: count ? `${count} ASCII ${count === 1 ? 'character' : 'characters'}.` : 'No ASCII rows match. Try a character, decimal, hex (for example 0x41), octal, binary, or name such as SPACE.', rows, status: count ? 'done' : 'empty' };
  }

  if (slug === 'git-branch-name') {
    const type = String(values.type || 'feat');
    const ticket = String(values.ticket || '').trim().replace(/[^a-zA-Z0-9-]/g, '-').replace(/^-+|-+$/g, '');
    const desc = toWords(String(values.description || input)).map((w) => w.toLowerCase()).join('-').replace(/[^a-z0-9-]/g, '').slice(0, 50).replace(/-+$/g, '');
    const name = [type, ticket, desc].filter(Boolean).join('/');
    return { meta: 'Branch name generated.', text: name || `${type}/unnamed-change` };
  }

  if (slug === 'semver-calculator') {
    const parse = (raw: string) => {
      const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/.exec(raw.trim());
      if (!m) throw new Error(`Invalid version: ${raw}`);
      return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), pre: m[4] ?? '', build: m[5] ?? '' };
    };
    if (!input.trim()) throw new Error('Enter a semantic version such as 1.2.3 before calculating a bump.');
    const v = parse(input);
    const bump = String(values.bump || 'patch');
    const next = bump === 'major' ? [v.major + 1, 0, 0] : bump === 'minor' ? [v.major, v.minor + 1, 0] : [v.major, v.minor, v.patch + 1];
    const otherRaw = String(values.compare || '').trim();
    let cmpText = 'Enter a version in “compare” to test ordering.';
    if (otherRaw) {
      const o = parse(otherRaw);
      const cmp = Math.sign(v.major - o.major) || Math.sign(v.minor - o.minor) || Math.sign(v.patch - o.patch) || (v.pre === o.pre ? 0 : v.pre && !o.pre ? -1 : !v.pre && o.pre ? 1 : v.pre.localeCompare(o.pre));
      cmpText = `${input.trim()} is ${cmp === 0 ? 'equal to' : cmp < 0 ? 'less than' : 'greater than'} ${otherRaw}.`;
    }
    const range = String(values.range || '').trim();
    let rangeText = '';
    if (range) {
      const target = parse(range.replace(/^[^\d]*/, ''));
      const sat = (op: string) => {
        const c = Math.sign(v.major - target.major) || Math.sign(v.minor - target.minor) || Math.sign(v.patch - target.patch);
        return op === '>=' ? c >= 0 : op === '>' ? c > 0 : op === '<=' ? c <= 0 : op === '<' ? c < 0 : c === 0;
      };
      const m = /^([><]=?|=)?\s*(.+)$/.exec(range);
      rangeText = m ? `Satisfies “${range}”: ${sat(m[1] || '=') ? 'yes' : 'no'}.` : '';
    }
    return {
      meta: `Next ${bump}: ${next.join('.')} · ${cmpText}`,
      text: [`major=${v.major} minor=${v.minor} patch=${v.patch} prerelease=${v.pre || '(none)'} build=${v.build || '(none)'}`, `bump (${bump}) -> ${next.join('.')}`, cmpText, rangeText].filter(Boolean).join('\n'),
    };
  }

  if (slug === 'github-url-parser') {
    const raw = input.trim();
    let parsedUrl: URL;
    try { parsedUrl = new URL(raw); } catch { throw new Error('Enter a valid github.com repository URL.'); }
    if (parsedUrl.hostname.toLowerCase() !== 'github.com') throw new Error('URL must use github.com.');
    const m = /^\/([^/]+)\/([^/]+?)(?:\.git)?(?:\/(.*))?$/.exec(parsedUrl.pathname);
    if (!m) throw new Error('Enter a github.com repository, blob, or tree URL.');
    const [, owner, repo, rest = ''] = m;
    const parts = rest.split('/').filter(Boolean);
    const routeKinds: Record<string, string> = { issues: 'issues', pull: 'pull request', releases: 'releases', actions: 'actions', projects: 'projects', wiki: 'wiki', security: 'security', settings: 'settings', discussions: 'discussions', pulse: 'activity' };
    const routeKind = parts.length ? routeKinds[parts[0]] : undefined;
    if (parts.length && !['blob', 'tree', 'commit'].includes(parts[0]) && !routeKind) throw new Error(`Unsupported GitHub path "/${parts[0]}". Use a repository, blob, tree, commit, issues, pull, releases, or actions URL.`);
    const kind = parts[0] === 'blob' ? 'file (blob)' : parts[0] === 'tree' ? 'tree' : parts[0] === 'commit' ? 'commit' : routeKind || 'repository root';
    const branch = parts[1] ?? '';
    const path = parts.slice(2).join('/');
    const isRefRoute = ['blob', 'tree', 'commit'].includes(parts[0]);
    if (isRefRoute && !branch) throw new Error(`Add a ${parts[0] === 'commit' ? 'commit ref' : 'branch'} after /${parts[0]}/.`);
    const routePath = isRefRoute ? path : '';
    const rows: string[][] = [
      ['Field', 'Value'],
      ['Owner', owner],
      ['Repository', repo],
      ['Kind', kind],
      ['Branch/ref', isRefRoute ? branch : '—'],
      ['Path', routePath || '—'],
      ['Query', parsedUrl.search || '—'],
      ['Fragment', parsedUrl.hash || '—'],
      ['Clone (HTTPS)', `https://github.com/${owner}/${repo}.git`],
      ['Clone (SSH)', `git@github.com:${owner}/${repo}.git`],
      ...(parts[0] === 'tree' && branch ? [['ZIP archive', `https://github.com/${owner}/${repo}/archive/refs/heads/${branch}.zip`] as string[]] : []),
    ];
    if (parts[0] === 'blob' && branch && routePath) rows.push(['Raw file', `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${routePath}`]);
    return { meta: `${owner}/${repo} — ${kind}.`, rows, text: rows.slice(1).map(([k, v]) => `${k}: ${v}`).join('\n') };
  }

  if (slug === 'sql-insert-generator') {
    const table = String(values.table || 'records').replace(/[^A-Za-z0-9_]/g, '') || 'records';
    const mode = String(values.mode || 'json');
    let records: Record<string, unknown>[] = [];
    if (mode === 'json') {
      const parsed: unknown = JSON.parse(input);
      records = (Array.isArray(parsed) ? parsed : [parsed]) as Record<string, unknown>[];
    } else {
      const linesArr = input.split(/\r?\n/).filter((l) => l.trim());
      const headers = linesArr[0].split('|').map((s) => s.trim());
      records = linesArr.slice(1).map((line) => Object.fromEntries(headers.map((h, i) => [h, line.split('|')[i]?.trim() ?? ''])));
    }
    if (!records.length) throw new Error('No records to convert.');
    const cols = Object.keys(records[0]);
    const chunk = Math.max(1, Math.round(num('chunk', 100)));
    const statements: string[] = [];
    for (let i = 0; i < records.length; i += chunk) {
      const batch = records.slice(i, i + chunk);
      const valuesSql = batch.map((r) => `(${cols.map((c) => {
        const v = r[c];
        if (v === null || v === undefined) return 'NULL';
        if (typeof v === 'number') return String(v);
        if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
        return `'${String(v).replace(/'/g, "''")}'`;
      }).join(', ')})`).join(',\n  ');
      statements.push(`INSERT INTO ${table} (${cols.join(', ')}) VALUES\n  ${valuesSql};`);
    }
    return { meta: `${records.length} ${records.length === 1 ? 'record' : 'records'} -> ${statements.length} INSERT ${statements.length === 1 ? 'statement' : 'statements'}.`, text: statements.join('\n\n'), format: 'code' };
  }

  if (slug === 'sql-in-clause') {
    const items = input.split(/[\r\n,]+/).map((s) => s.trim().replace(/^'|'$/g, '')).filter(Boolean);
    const quoted = values.quote !== false;
    const body = items.map((item) => (quoted && Number.isNaN(Number(item)) ? `'${item.replace(/'/g, "''")}'` : item)).join(', ');
    return { meta: `${items.length} ${items.length === 1 ? 'value' : 'values'}.`, text: `IN (${body})`, format: 'code' };
  }

  if (slug === 'mock-json') {
    const count = Math.max(1, Math.min(200, Math.round(num('count', 5))));
    const out = Array.from({ length: count }, (_, i) => ({
      id: i + 1,
      name: `User ${i + 1}`,
      email: `user${i + 1}@example.com`,
      active: i % 3 !== 2,
      score: Math.round(50 + ((i * 37) % 50)),
      created_at: new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10),
    }));
    const text = JSON.stringify(out, null, 2);
    return { meta: `Generated ${count} mock ${count === 1 ? 'record' : 'records'}.`, text, format: 'json' };
  }

  if (slug === 'curl-converter') {
    const target = String(values.target || 'fetch');
    const tokens = input.match(/"([^"]*)"|'([^']*)'|\S+/g)?.map((t) => t.replace(/^['"]|['"]$/g, '')) ?? [];
    let url = '';
    let method = 'GET';
    const headers: [string, string][] = [];
    let data = '';
    for (let i = 0; i < tokens.length; i += 1) {
      const t = tokens[i];
      if (t === '-X' || t === '--request') method = (tokens[++i] ?? method).toUpperCase();
      else if (t === '-H' || t === '--header') {
        const h = tokens[++i] ?? '';
        const c = h.indexOf(':');
        if (c > 0 && /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(h.slice(0, c).trim())) headers.push([h.slice(0, c).trim(), h.slice(c + 1).trim()]);
        else throw new Error(`Malformed cURL header: "${h}". Use -H "Name: value".`);
      } else if (['-d', '--data', '--data-raw', '--data-binary'].includes(t)) { data = tokens[++i] ?? ''; if (method === 'GET') method = 'POST'; }
      else if (!t.startsWith('-') && /^https?:\/\//.test(t)) url = t;
      else if (t.startsWith('http')) url = t;
    }
    try { const u = new URL(url); if (!['http:', 'https:'].includes(u.protocol)) throw new Error(); } catch { throw new Error('Include a valid absolute http:// or https:// URL in the cURL command.'); }
    const headerObj = headers.length ? `{\n${headers.map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n  }` : '{}';
    let text = '';
    if (target === 'fetch') {
      text = `fetch(${JSON.stringify(url)}, {\n  method: ${JSON.stringify(method)},\n  headers: ${headerObj}${data ? `,\n  body: ${JSON.stringify(data)}` : ''}\n});`;
    } else if (target === 'axios') {
      let axiosData = '';
      if (data) {
        try { axiosData = JSON.stringify(JSON.parse(data), null, 2); } catch { axiosData = JSON.stringify(data); }
      }
      text = `await axios({\n  url: ${JSON.stringify(url)},\n  method: ${JSON.stringify(method.toLowerCase())},\n  headers: ${headerObj}${axiosData ? `,\n  data: ${axiosData}` : ''}\n});`;
    } else if (target === 'python') {
      text = `import requests\n\nresp = requests.request(${JSON.stringify(method)}, ${JSON.stringify(url)}, headers={${headers.map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ')}}${data ? `, data=${JSON.stringify(data)}` : ''})\nprint(resp.status_code)`;
    } else if (target === 'go') {
      text = `req, _ := http.NewRequest(${JSON.stringify(method)}, ${JSON.stringify(url)}, ${data ? `strings.NewReader(${JSON.stringify(data)})` : 'nil'})\n${headers.map(([k, v]) => `req.Header.Set(${JSON.stringify(k)}, ${JSON.stringify(v)})`).join('\n')}\nresp, err := http.DefaultClient.Do(req)`;
    } else {
      text = `curl -X ${method} ${JSON.stringify(url)}${headers.map(([k, v]) => ` \\\n  -H ${JSON.stringify(`${k}: ${v}`)}`).join('')}${data ? ` \\\n  -d ${JSON.stringify(data)}` : ''}`;
    }
    return { meta: `Converted cURL to ${target} (${method} ${url || '(no URL found)'}).`, text, format: 'code' };
  }

  if (slug === 'axios-generator' || slug === 'httpie-generator') {
    const url = String(values.url || input).trim();
    const method = String(values.method || 'GET').toUpperCase();
    const body = String(values.body || '');
    const headersRaw = String(values.headers || '');
    try { const u = new URL(url); if (!['http:', 'https:'].includes(u.protocol)) throw new Error(); } catch { throw new Error('Enter a valid absolute http:// or https:// request URL.'); }
    const headerEntries = headersRaw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((line) => {
      const c = line.indexOf(':');
      if (c <= 0 || !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(line.slice(0, c).trim())) throw new Error(`Malformed header: "${line}". Use "Name: value".`);
      return [line.slice(0, c).trim(), line.slice(c + 1).trim()] as [string, string];
    });
    if (slug === 'httpie-generator') {
      const quote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
      const headerArgs = headerEntries.map(([k, v]) => ` ${quote(`${k}:${v}`)}`).join('');
      const cmd = `http ${method} ${quote(url)}${headerArgs}`;
      const text = body.length > 0 && body.trim().length > 0 ? `printf '%s' ${quote(body)} | ${cmd}` : cmd;
      return { meta: 'HTTPie command generated.', text, format: 'code' };
    }
    const headerPairs = headerEntries.map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n    ');
    let dataExpr = '';
    if (body.trim()) {
      try { dataExpr = JSON.stringify(JSON.parse(body.trim()), null, 2); }
      catch { dataExpr = JSON.stringify(body.trim()); }
    }
    return {
      meta: 'Axios snippet generated.',
      text: `import axios from 'axios';\n\nconst response = await axios({\n  url: ${JSON.stringify(url)},\n  method: ${JSON.stringify(method.toLowerCase())}${headerPairs ? `,\n  headers: {\n    ${headerPairs}\n  }` : ''}${dataExpr ? `,\n  data: ${dataExpr}` : ''}\n});\nconsole.log(response.data);`,
      format: 'code',
    };
  }

  if (slug === 'cidr-splitter') {
    const { ip, prefix } = parseCidr(input.trim());
    const newPrefix = Math.max(prefix, Math.min(32, Math.round(num('newPrefix', prefix + 2))));
    const count = 2 ** (newPrefix - prefix);
    if (count > 64) throw new Error(`That would create ${count} subnets — choose a larger new prefix (max 64 shown).`);
    const size = 2 ** (32 - newPrefix);
    const rows: string[][] = [['Subnet', 'Network', 'Broadcast', 'Hosts (usable)']];
    for (let i = 0; i < count; i += 1) {
      const net = ip + i * size;
      rows.push([`${intToIp(net)}/${newPrefix}`, intToIp(net), intToIp(net + size - 1), size >= 2 ? String(size - 2) : '0']);
    }
    return { meta: `Split /${prefix} into ${count} × /${newPrefix} ${count === 1 ? 'subnet' : 'subnets'}.`, rows, text: rows.slice(1).map((r) => r.join('  ')).join('\n') };
  }

  if (slug === 'ip-range-to-cidr') {
    let start = ipToInt(String(values.start || '').trim());
    let end = ipToInt(String(values.end || '').trim());
    if (!Number.isFinite(start) || !Number.isFinite(end)) throw new Error('Enter both start and end IPv4 addresses.');
    if (end < start) [start, end] = [end, start];
    const out: string[] = [];
    while (start <= end) {
      let maxSize = 1;
      while (start % (maxSize * 2) === 0 && start + maxSize * 2 - 1 <= end && maxSize < 2 ** 31) maxSize *= 2;
      let prefix = 32 - Math.log2(maxSize);
      out.push(`${intToIp(start)}/${prefix}`);
      start += maxSize;
    }
    return { meta: `${out.length} CIDR ${out.length === 1 ? 'block' : 'blocks'} cover the range.`, text: out.join('\n') };
  }

  if (slug === 'ipv6-calculator') {
    const rawAddr = input.trim().split('/')[0];
    const prefix = input.includes('/') ? Number(input.split('/')[1]) : 128;
    const groups = rawAddr.toLowerCase();
    let full: number[];
    if (groups.includes('::')) {
      const [left, right] = groups.split('::');
      const leftParts = left ? left.split(':') : [];
      const rightParts = right ? right.split(':') : [];
      const missing = 8 - leftParts.length - rightParts.length;
      if (missing < 0) throw new Error('Invalid IPv6 address.');
      full = [...leftParts, ...Array(missing).fill('0'), ...rightParts].map((g) => parseInt(g || '0', 16));
    } else {
      const parts = groups.split(':');
      if (parts.length !== 8) throw new Error('Enter a valid IPv6 address or CIDR (e.g. 2001:db8::1/64).');
      full = parts.map((g) => parseInt(g, 16));
    }
    if (full.some((n) => !Number.isFinite(n) || n < 0 || n > 0xffff)) throw new Error('Invalid IPv6 group.');
    const expanded = full.map((g) => g.toString(16).padStart(4, '0')).join(':');
    // compress longest zero run (>=2 groups)
    let bestStart = -1;
    let bestLen = 0;
    let curStart = -1;
    let curLen = 0;
    const ext = [...full, -1];
    for (let i = 0; i < ext.length; i += 1) {
      if (ext[i] === 0) { if (curStart < 0) { curStart = i; curLen = 1; } else curLen += 1; }
      else { if (curLen > bestLen) { bestStart = curStart; bestLen = curLen; } curStart = -1; curLen = 0; }
    }
    let compressed = expanded;
    if (bestLen >= 2 && bestStart >= 0) {
      const left = full.slice(0, bestStart).map((g) => g.toString(16)).join(':');
      const right = full.slice(bestStart + bestLen).map((g) => g.toString(16)).join(':');
      compressed = `${left}::${right}`.replace(/:{3,}/g, '::');
      if (compressed === ':') compressed = '::';
    }
    const p = Math.max(0, Math.min(128, Number.isFinite(prefix) ? prefix : 128));
    const hostBits = 128 - p;
    const networkGroups = full.map((g, i) => {
      const bitsLeft = p - i * 16;
      if (bitsLeft >= 16) return g;
      if (bitsLeft <= 0) return 0;
      const mask = (0xffff << (16 - bitsLeft)) & 0xffff;
      return g & mask;
    });
    const network = networkGroups.map((g) => g.toString(16)).join(':');
    return {
      meta: `${compressed}/${p} · ${hostBits >= 53 ? `${(2n ** BigInt(hostBits)).toString()} addresses` : `${2 ** hostBits} addresses`}`,
      rows: [
        ['Property', 'Value'],
        ['Expanded', expanded],
        ['Compressed', compressed],
        ['Prefix length', `/${p}`],
        ['Network address', `${network}/${p}`],
        ['Host bits', String(hostBits)],
        ['Total addresses', hostBits >= 53 ? (2n ** BigInt(hostBits)).toString() : String(2 ** hostBits)],
        ['Groups', full.join(' · ')],
      ],
    };
  }

  if (slug === 'hex-viewer') {
    let bytes: Uint8Array;
    if (files.length) bytes = new Uint8Array(await files[0].arrayBuffer());
    else bytes = new TextEncoder().encode(input);
    const limit = Math.min(bytes.length, 4096);
    const outLines: string[] = [];
    for (let i = 0; i < limit; i += 16) {
      const chunk = bytes.subarray(i, i + 16);
      const hex = [...chunk].map((b) => b.toString(16).padStart(2, '0')).join(' ');
      const ascii = [...chunk].map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '·')).join('');
      outLines.push(`${i.toString(16).padStart(8, '0')}  ${hex.padEnd(47, ' ')}  ${ascii}`);
    }
    return {
      meta: `${bytes.length.toLocaleString()} ${bytes.length === 1 ? 'byte' : 'bytes'}${bytes.length > limit ? ` (first ${limit} shown)` : ''}.`,
      text: outLines.join('\n') || '(empty input)',
      format: 'code',
    };
  }

  if (slug === 'grid-calculator') {
    const container = num('container', 1200);
    const cols = Math.round(num('columns', 12));
    const gap = num('gap', 24);
    if (cols <= 0 || container <= 0 || gap < 0 || (cols - 1) * gap >= container) throw new Error('Use columns > 0, width > 0, gap ≥ 0, and total column gaps smaller than the container width.');
    const colW = (container - gap * (cols - 1)) / cols;
    const css = `.grid {\n  display: grid;\n  grid-template-columns: repeat(${cols}, 1fr);\n  gap: ${gap}px;\n  max-width: ${container}px;\n}\n/* fluid columns; at ${container}px, each column is ${colW.toFixed(2)}px */`;
    return {
      meta: `Column width ${colW.toFixed(2)}px at ${container}px container.`,
      rows: [['Metric', 'Value'], ['Container', `${container}px`], ['Columns', String(cols)], ['Gap', `${gap}px`], ['Column width', `${colW.toFixed(2)}px`]],
      text: css,
      format: 'code',
    };
  }

  if (slug === 'golden-ratio') {
    const value = Math.max(0.0001, num('value', 100));
    const phi = (1 + Math.sqrt(5)) / 2;
    const larger = value / phi;
    const smaller = value - larger;
    return {
      meta: `φ ≈ ${phi.toFixed(6)} — larger ${larger.toFixed(4)}, smaller ${smaller.toFixed(4)}.`,
      rows: [['Part', 'Value'], ['Whole', value.toFixed(4)], ['Larger part', larger.toFixed(4)], ['Smaller part', smaller.toFixed(4)], ['Ratio larger:smaller', phi.toFixed(4)], ['Ratio whole:larger', phi.toFixed(4)]],
    };
  }

  if (slug === 'html-formatter') {
    return { text: formatMarkup(input), format: 'code', meta: 'Formatted HTML (2-space indent).' };
  }

  if (slug === 'css-formatter') {
    const out = input
      .replace(/\{\s*/g, ' {\n  ')
      .replace(/;\s*/g, ';\n  ')
      .replace(/:\s+/g, ': ')
      .replace(/\s*\}\s*/g, '\n}\n')
      .replace(/\n{3,}/g, '\n\n')
      .split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n')
      .replace(/;\n}/g, ';\n}')
      .trim();
    return { text: out, format: 'code', meta: 'Formatted CSS (one declaration per line).' };
  }

  if (slug === 'xml-formatter' || slug === 'xml-validator') {
    const tokens = input.replace(/>\s+</g, '><').match(/<[^>]+>|[^<]+/g) ?? [];
    const stack: { tag: string; line: number }[] = [];
    let lineNo = 1;
    let error = '';
    for (const tok of tokens) {
      lineNo += (tok.match(/\n/g) ?? []).length;
      if (!error && tok.startsWith('<')) {
        const close = /^<\s*\/\s*([\w:.-]+)/.exec(tok);
        const open = /^<\s*([\w:.-]+)/.exec(tok);
        const selfClosing = /\/\s*>$/.test(tok) || /^<\?|^<!/.test(tok);
        if (close) {
          const top = stack.pop();
          if (!top || top.tag !== close[1]) error = `Mismatched closing tag </${close[1]}> at about line ${lineNo} (open: ${top ? '<' + top.tag + '>' : 'none'}).`;
        } else if (open && !selfClosing) {
          stack.push({ tag: open[1], line: lineNo });
        }
      }
    }
    if (!error && stack.length) error = `Unclosed tag <${stack[stack.length - 1].tag}> opened at about line ${stack[stack.length - 1].line}.`;
    if (slug === 'xml-validator') {
      return { meta: error ? 'XML is not well-formed.' : 'XML looks well-formed (tag balance checked).', text: error || 'No mismatched or unclosed tags found.' };
    }
    if (error) return { meta: 'Formatted best-effort — source has tag errors.', text: formatMarkup(input), format: 'code' };
    return { meta: 'Formatted XML (2-space indent).', text: formatMarkup(input), format: 'code' };
  }

  if (slug === 'yaml-formatter') {
    let squareDepth = 0;
    let braceDepth = 0;
    let quote: 'single' | 'double' | null = null;
    let escaped = false;
    for (let i = 0; i < input.length; i += 1) {
      const char = input[i];
      const prev = i > 0 ? input[i - 1] : '\n';
      if (quote === 'double') {
        if (escaped) escaped = false;
        else if (char === '\\') escaped = true;
        else if (char === '"') quote = null;
        continue;
      }
      if (quote === 'single') {
        if (char === "'" && input[i + 1] === "'") i += 1;
        else if (char === "'") quote = null;
        continue;
      }
      if (char === '#' && (prev === '\n' || prev === '\r' || prev === ' ' || prev === '\t')) {
        const nl = input.indexOf('\n', i);
        if (nl === -1) break;
        i = nl;
        continue;
      }
      const canStartQuote = i === 0 || /[\s:,\-\[\{]/.test(prev);
      if (char === '"' && canStartQuote) quote = 'double';
      else if (char === "'" && canStartQuote) quote = 'single';
      else if (char === '[') squareDepth += 1;
      else if (char === ']') squareDepth -= 1;
      else if (char === '{') braceDepth += 1;
      else if (char === '}') braceDepth -= 1;
      if (squareDepth < 0 || braceDepth < 0) throw new Error('YAML syntax appears incomplete (for example, an unclosed flow collection). Check brackets, braces, and block scalars, then try again. This formatter supports a YAML subset.');
    }
    if (squareDepth || braceDepth || /(^|:\s*)[|>][+-]?\s*(?:#.*)?$/.test(input)) throw new Error('YAML syntax appears incomplete (for example, an unclosed flow collection). Check brackets, braces, and block scalars, then try again. This formatter supports a YAML subset.');
    const mode = String(values.mode || 'format');
    if (mode === 'to-json') {
      const parsed = parseSimpleYaml(input);
      return { meta: 'Converted YAML subset to JSON.', text: JSON.stringify(parsed, null, 2), format: 'json' };
    }
    const problems: string[] = [];
    if (/\t/.test(input)) problems.push('Tabs are not allowed for YAML indentation — replaced with spaces.');
    const formatted = input
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((line) => line.replace(/\t/g, '  ').replace(/\s+$/g, '').replace(/^(\s*-\s*)(ives)$/i, '$1$3'))
      .map((line) => {
        const m = /^(\s*[^:\s][^:]*):\s*(\S.*)$/.exec(line);
        return m ? `${m[1]}: ${m[2].trim()}` : line;
      })
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    // very light structural check
    const lines = formatted.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#'));
    let prevIndent = -1;
    for (const line of lines) {
      const indent = line.match(/^\s*/)?.[0].length ?? 0;
      if (!/^\s*(-\s+)?[^:\s]+:(\s|$)|^\s*-\s+\S/.test(line) && indent === 0 && !line.includes(':')) problems.push(`Line has no “key:” separator: “${line.slice(0, 40)}”.`);
      if (prevIndent >= 0 && indent > prevIndent + 2 && /^\s*[^-\s]/.test(line)) problems.push('Indentation jumps by more than 2 spaces.');
      prevIndent = indent;
    }
    return { meta: problems.length ? `Formatted with warnings: ${problems.slice(0, 3).join(' ')}` : 'YAML formatted (2-space indents).', text: formatted, status: problems.length ? 'warning' : 'done' };
  }

  return null;
}

function formatMarkup(src: string): string {
  const voidTags = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
  const tokens = src.replace(/>\s+</g, '><').match(/<[^>]+>|[^<]+/g) ?? [];
  const out: string[] = [];
  let depth = 0;
  for (const tok of tokens) {
    const t = tok.trim();
    if (!t) continue;
    if (t.startsWith('</')) {
      depth = Math.max(0, depth - 1);
      out.push('  '.repeat(depth) + t);
    } else if (/^<[\w]/.test(t)) {
      const tag = /^<\s*([\w-]+)/.exec(t)?.[1].toLowerCase() ?? '';
      out.push('  '.repeat(depth) + t);
      if (!voidTags.has(tag) && !/\/\s*>$/.test(t)) depth += 1;
    } else if (t.startsWith('<!--') || t.startsWith('<!') || t.startsWith('<?')) {
      out.push('  '.repeat(depth) + t);
    } else {
      out.push('  '.repeat(depth) + t);
    }
  }
  return out.join('\n');
}

function parseSimpleYaml(text: string): unknown {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('#'));
  let pos = 0;
  const parseScalar = (raw: string): unknown => {
    const s = raw.trim();
    if (s === 'true') return true;
    if (s === 'false') return false;
    if (s === 'null' || s === '~') return null;
    if (/^-?\d+$/.test(s)) return Number(s);
    if (/^-?\d+\.\d+$/.test(s)) return Number(s);
    if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) return s.slice(1, -1);
    return s;
  };
  const parseBlock = (indent: number): unknown => {
    const result: Record<string, unknown> = {};
    const arr: unknown[] = [];
    let isList: boolean | null = null;
    while (pos < lines.length) {
      const line = lines[pos];
      const curIndent = line.match(/^\s*/)?.[0].length ?? 0;
      if (curIndent < indent) break;
      const trimmed = line.trim();
      if (trimmed.startsWith('- ')) {
        if (isList === false) break;
        isList = true;
        arr.push(parseScalar(trimmed.slice(2)));
        pos += 1;
        continue;
      }
      const m = /^([^:]+):\s*(.*)$/.exec(trimmed);
      if (!m) { pos += 1; continue; }
      if (isList === true) break;
      isList = false;
      const key = m[1].trim();
      const rest = m[2].trim();
      pos += 1;
      if (rest) {
        result[key] = parseScalar(rest);
      } else {
        const nextIndent = pos < lines.length ? (lines[pos].match(/^\s*/)?.[0].length ?? 0) : indent;
        result[key] = nextIndent > indent ? parseBlock(nextIndent) : null;
      }
    }
    return isList ? arr : result;
  };
  return parseBlock(0);
}
