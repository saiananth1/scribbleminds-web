import type { WorkbenchSuiteProcessor } from '../types';

const WORD_LIST = [
  'amber', 'anchor', 'apple', 'atlas', 'aurora', 'badge', 'bamboo', 'beacon', 'birch', 'blossom',
  'breeze', 'bridge', 'canyon', 'cedar', 'cinder', 'cloud', 'cobalt', 'comet', 'copper', 'coral',
  'crisp', 'crown', 'crystal', 'dawn', 'delta', 'drift', 'echo', 'ember', 'emerald', 'falcon',
  'fern', 'flint', 'forest', 'frost', 'galaxy', 'garden', 'glacier', 'granite', 'harbor', 'hazel',
  'horizon', 'indigo', 'island', 'ivory', 'jasper', 'juniper', 'kelp', 'kestrel', 'lagoon', 'lantern',
  'larch', 'laurel', 'linen', 'lotus', 'lunar', 'maple', 'marble', 'meadow', 'mercury', 'mist',
  'mosaic', 'nectar', 'north', 'oak', 'oasis', 'obsidian', 'ocean', 'olive', 'onyx', 'opal',
  'orbit', 'orchid', 'osprey', 'pebble', 'pepper', 'petal', 'pine', 'planet', 'plume', 'polar',
  'prism', 'quartz', 'quill', 'raven', 'redwood', 'reef', 'ridge', 'ripple', 'river', 'robin',
  'saffron', 'sage', 'sand', 'sapphire', 'sequoia', 'shadow', 'shell', 'sierra', 'silver', 'slate',
  'solar', 'spark', 'spruce', 'star', 'stone', 'storm', 'stream', 'summit', 'sun', 'terra',
  'thistle', 'thunder', 'tide', 'timber', 'topaz', 'trail', 'tulip', 'valley', 'velvet', 'verge',
  'violet', 'voyage', 'walnut', 'wave', 'willow', 'wind', 'winter', 'wren', 'zenith', 'zephyr',
];

function randomInt(max: number): number {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / max) * max;
  let value: number;
  do {
    crypto.getRandomValues(buf);
    value = buf[0];
  } while (value >= limit);
  return value % max;
}

function toBase64(bytes: Uint8Array, urlSafe = false): string {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  const b64 = btoa(binary);
  return urlSafe ? b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : b64;
}

function fromBase64(input: string): Uint8Array {
  const normalized = input.trim().replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function deriveAesKey(passphrase: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 120_000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

function extractJpegExifSummary(bytes: Uint8Array): string[] {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return ['Not a JPEG file — scanning basic container metadata only.'];
  }
  const markers: string[] = [];
  let offset = 2;
  while (offset + 4 < bytes.length) {
    if (bytes[offset] !== 0xff) break;
    const marker = bytes[offset + 1];
    if (marker === 0xda || marker === 0xd9) break;
    const len = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (len < 2 || offset + 2 + len > bytes.length) break;
    const segment = bytes.subarray(offset + 4, offset + 2 + len);
    if (marker === 0xe1) {
      const head = String.fromCharCode(...segment.slice(0, 6));
      if (head.startsWith('Exif')) {
        markers.push(`APP1 EXIF segment (${len} bytes) — may contain camera model, timestamps, or GPS tags.`);
      } else {
        const preview = new TextDecoder().decode(segment.slice(0, 48)).replace(/[^\x20-\x7e]/g, ' ');
        markers.push(`APP1 XMP/Extended segment (${len} bytes): ${preview.trim()}`);
      }
    } else if (marker === 0xe2) {
      markers.push(`APP2 ICC Profile / Extended (${len} bytes)`);
    } else if (marker === 0xed) {
      markers.push(`APP13 IPTC / Photoshop metadata (${len} bytes)`);
    } else if (marker === 0xfe) {
      const comment = new TextDecoder().decode(segment).replace(/[^\x20-\x7e]/g, ' ').trim();
      markers.push(`COM JPEG Comment: ${comment || '(binary)'}`);
    }
    offset += 2 + len;
  }
  return markers.length ? markers : ['No EXIF, IPTC, XMP, or comment metadata segments found in this JPEG.'];
}

export const processSecuritySuite: WorkbenchSuiteProcessor = async (slug, values, files) => {
  if (slug === 'password-generator') {
    const length = Math.max(8, Math.min(128, Number(values.length) || 20));
    const count = Math.max(1, Math.min(25, Number(values.count) || 5));
    const includeSymbols = values.symbols !== false;
    const lower = 'abcdefghijkmnopqrstuvwxyz';
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const digits = '23456789';
    const symbols = '!@#$%^&*()-_=+[]{}:;,.?';
    const pools = includeSymbols ? [lower, upper, digits, symbols] : [lower, upper, digits];
    const all = pools.join('');

    const out: string[] = [];
    for (let i = 0; i < count; i += 1) {
      const chars = pools.map((p) => p[randomInt(p.length)]);
      while (chars.length < length) chars.push(all[randomInt(all.length)]);
      for (let j = chars.length - 1; j > 0; j -= 1) {
        const k = randomInt(j + 1);
        [chars[j], chars[k]] = [chars[k], chars[j]];
      }
      out.push(chars.join(''));
    }
    return {
      meta: `Generated ${count} cryptographic password(s) (${length} chars each).`,
      text: out.join('\n'),
    };
  }

  if (slug === 'passphrase-generator') {
    const wordsCount = Math.max(4, Math.min(16, Number(values.words) || 6));
    const count = Math.max(1, Math.min(20, Number(values.count) || 5));
    const sep = String(values.separator || '-');
    const list: string[] = [];
    for (let i = 0; i < count; i += 1) {
      const words = Array.from({ length: wordsCount }, () => WORD_LIST[randomInt(WORD_LIST.length)]);
      list.push(words.join(sep));
    }
    return {
      meta: `Generated ${count} Diceware-style passphrase(s) (${wordsCount} words each).`,
      text: list.join('\n'),
    };
  }

  if (slug === 'pin-generator') {
    const digitsCount = Math.max(4, Math.min(16, Number(values.digits) || 6));
    const count = Math.max(1, Math.min(30, Number(values.count) || 5));
    const pins = Array.from({ length: count }, () =>
      Array.from({ length: digitsCount }, () => String(randomInt(10))).join(''),
    );
    return { meta: `Generated ${count} random ${digitsCount}-digit PIN(s).`, text: pins.join('\n') };
  }

  if (slug === 'random-keys') {
    const bytesLen = Math.max(8, Math.min(256, Number(values.bytes) || 32));
    const count = Math.max(1, Math.min(25, Number(values.count) || 5));
    const encoding = String(values.encoding || 'hex');
    const lines: string[] = [];
    for (let i = 0; i < count; i += 1) {
      const buf = new Uint8Array(bytesLen);
      crypto.getRandomValues(buf);
      if (encoding === 'base64') lines.push(toBase64(buf, false));
      else if (encoding === 'base64url') lines.push(toBase64(buf, true));
      else lines.push(Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join(''));
    }
    return { meta: `${count} × ${bytesLen}-byte key(s) (${encoding}).`, text: lines.join('\n') };
  }

  if (slug === 'sha256-hash') {
    const alg = String(values.algorithm || 'SHA-256') as 'SHA-256' | 'SHA-512' | 'SHA-1';
    const file = files[0];
    const input = String(values.input || '');
    if (!file && !input) throw new Error('Choose a file or enter text to hash.');
    const data = file ? await file.arrayBuffer() : new TextEncoder().encode(input).buffer;
    const digest = await crypto.subtle.digest(alg, data);
    const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
    const b64 = toBase64(new Uint8Array(digest), false);
    return {
      meta: `${alg} · ${file ? file.name : `${input.length} chars`}`,
      text: `${alg} (hex):    ${hex}\n${alg} (Base64): ${b64}`,
    };
  }

  if (slug === 'encrypt-text') {
    const input = String(values.input || '');
    const passphrase = String(values.passphrase || '');
    if (!input) throw new Error('Enter text to encrypt.');
    if (passphrase.length < 4) throw new Error('Use a passphrase of at least 4 characters.');
    const salt = new Uint8Array(new ArrayBuffer(16));
    const iv = new Uint8Array(new ArrayBuffer(12));
    crypto.getRandomValues(salt);
    crypto.getRandomValues(iv);
    const key = await deriveAesKey(passphrase, salt);
    const cipher = new Uint8Array(
      await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(input)),
    );
    const packed = new Uint8Array(salt.length + iv.length + cipher.length);
    packed.set(salt, 0);
    packed.set(iv, 16);
    packed.set(cipher, 28);
    return {
      meta: 'Encrypted locally with AES-256-GCM + PBKDF2 (120,000 SHA-256 iterations).',
      text: `sm1:${toBase64(packed, true)}`,
    };
  }

  if (slug === 'decrypt-text') {
    const raw = String(values.input || '').trim();
    const passphrase = String(values.passphrase || '');
    if (!raw) throw new Error('Paste encrypted ciphertext to decrypt.');
    if (!passphrase) throw new Error('Enter the decryption passphrase.');
    const payload = raw.startsWith('sm1:') ? raw.slice(4) : raw;
    let packed: Uint8Array;
    try {
      packed = fromBase64(payload);
    } catch {
      throw new Error('Invalid ciphertext format.');
    }
    if (packed.length < 29) throw new Error('Ciphertext is too short or corrupted.');
    const salt = new Uint8Array(packed.slice(0, 16));
    const iv = new Uint8Array(packed.slice(16, 28));
    const cipher = new Uint8Array(packed.slice(28));
    try {
      const key = await deriveAesKey(passphrase, salt);
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
      return {
        meta: 'Decrypted successfully in your browser.',
        text: new TextDecoder().decode(plain),
      };
    } catch {
      throw new Error('Decryption failed. Verify your passphrase and ciphertext.');
    }
  }

  if (slug === 'exif-inspector') {
    const file = files[0];
    if (!file) throw new Error('Choose an image file to inspect metadata.');
    const bytes = new Uint8Array(await file.slice(0, 512 * 1024).arrayBuffer());
    const bitmap = await createImageBitmap(file).catch(() => null);
    const dims = bitmap ? `${bitmap.width} × ${bitmap.height} px` : 'Unavailable';
    bitmap?.close();
    const findings = extractJpegExifSummary(bytes);
    return {
      meta: `${file.name} · ${dims}`,
      text: [
        `File: ${file.name}`,
        `Type: ${file.type || 'Unknown'}`,
        `Size: ${file.size.toLocaleString()} bytes`,
        `Dimensions: ${dims}`,
        '',
        'Metadata segments:',
        ...findings.map((line) => `- ${line}`),
      ].join('\n'),
    };
  }

  if (slug === 'remove-image-metadata') {
    const file = files[0];
    if (!file) throw new Error('Choose an image file to strip EXIF and GPS metadata.');
    const bitmap = await createImageBitmap(file);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context is unavailable.');
      const format = String(values.format || 'auto');
      const targetMime = format === 'jpeg'
        ? 'image/jpeg'
        : format === 'webp'
          ? 'image/webp'
          : format === 'png'
            ? 'image/png'
            : file.type === 'image/jpeg' || file.type === 'image/webp'
              ? file.type
              : 'image/png';
      if (targetMime === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      ctx.drawImage(bitmap, 0, 0);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, targetMime, 0.92));
      if (!blob) throw new Error('Could not encode cleaned image.');
      const ext = targetMime === 'image/jpeg' ? 'jpg' : targetMime === 'image/webp' ? 'webp' : 'png';
      const stem = file.name.replace(/\.[^.]+$/, '') || 'image';
      return {
        meta: `Stripped metadata via clean pixel re-encode (${canvas.width} × ${canvas.height} px).`,
        downloads: [{ filename: `${stem}-clean.${ext}`, blob, previewKind: 'img' }],
      };
    } finally {
      bitmap.close();
    }
  }

  throw new Error(`Unknown security-suite tool: ${slug}`);
};
