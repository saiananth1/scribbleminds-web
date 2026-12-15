import { createZipArchive } from '../zip';
import type { WorkbenchOutput } from '../types';
import { fileSize } from '../../i18n';
import { deltaPercent } from '../result-summary';

const MAX_PIXELS = 40_000_000;
const MAX_FILES = 20;

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  if (width * height > MAX_PIXELS) throw new Error('Image exceeds the 40-megapixel browser canvas limit.');
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable.');
  return [canvas, ctx];
}

/** Scale the whole line about its anchor, including any outline, without distorting glyphs. */
function drawFittedLine(ctx: CanvasRenderingContext2D, text: string, x: number, y: number,
  top: number, bottom: number, outline = false) {
  const metrics = ctx.measureText(text);
  const pad = Math.min(4, ctx.canvas.width * 0.04, x / 2, (ctx.canvas.width - x) / 2);
  const stroke = outline ? ctx.lineWidth / 2 : 0;
  const scale = Math.min(1,
    (x - pad) / Math.max(1, metrics.actualBoundingBoxLeft + stroke),
    (ctx.canvas.width - x - pad) / Math.max(1, metrics.actualBoundingBoxRight + stroke),
    (y - top) / Math.max(1, metrics.actualBoundingBoxAscent + stroke),
    (bottom - y) / Math.max(1, metrics.actualBoundingBoxDescent + stroke));
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  if (outline) {
    ctx.lineJoin = 'round';
    ctx.strokeText(text, 0, 0);
  }
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function toBlob(canvas: HTMLCanvasElement, mime = 'image/png', quality = 0.92): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not encode image.'))), mime, quality);
  });
}

function mimeFor(format: string): string {
  return format === 'jpg' || format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
}

function extFor(format: string): string {
  return format === 'jpeg' ? 'jpg' : format;
}

async function loadBitmaps(files: readonly File[]): Promise<ImageBitmap[]> {
  return Promise.all(files.slice(0, MAX_FILES).map((f) => createImageBitmap(f)));
}

function closeAll(bitmaps: ImageBitmap[]) {
  bitmaps.forEach((b) => b.close());
}

async function singleOutput(
  file: File,
  produce: (canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, bitmap: ImageBitmap) => void | Promise<void>,
  filename: string,
  mime = 'image/png',
  quality = 0.92,
): Promise<WorkbenchOutput> {
  const bitmap = await createImageBitmap(file);
  try {
    const [canvas, ctx] = makeCanvas(bitmap.width, bitmap.height);
    await produce(canvas, ctx, bitmap);
    const blob = await toBlob(canvas, mime, quality);
    return { meta: `${filename} (${canvas.width} × ${canvas.height}).`, downloads: [{ filename, blob, previewKind: 'img' }] };
  } finally {
    bitmap.close();
  }
}

type PixelFn = (data: Uint8ClampedArray, width: number, height: number) => void;

async function pixelOutput(file: File, fn: PixelFn, filename: string): Promise<WorkbenchOutput> {
  const bitmap = await createImageBitmap(file);
  try {
    const [canvas, ctx] = makeCanvas(bitmap.width, bitmap.height);
    ctx.drawImage(bitmap, 0, 0);
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    fn(img.data, canvas.width, canvas.height);
    ctx.putImageData(img, 0, 0);
    const blob = await toBlob(canvas);
    return { meta: `${filename} (${canvas.width} × ${canvas.height}).`, downloads: [{ filename, blob, previewKind: 'img' }] };
  } finally {
    bitmap.close();
  }
}

function applyMatrix(data: Uint8ClampedArray, m: number[]) {
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    data[i] = m[0] * r + m[1] * g + m[2] * b;
    data[i + 1] = m[3] * r + m[4] * g + m[5] * b;
    data[i + 2] = m[6] * r + m[7] * g + m[8] * b;
  }
}

function convolve(data: Uint8ClampedArray, width: number, height: number, kernel: number[], divisor = 1, offset = 0) {
  const src = new Uint8ClampedArray(data);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let ky = -1; ky <= 1; ky += 1) {
        for (let kx = -1; kx <= 1; kx += 1) {
          const px = Math.min(width - 1, Math.max(0, x + kx));
          const py = Math.min(height - 1, Math.max(0, y + ky));
          const idx = (py * width + px) * 4;
          const kw = kernel[(ky + 1) * 3 + (kx + 1)];
          r += src[idx] * kw;
          g += src[idx + 1] * kw;
          b += src[idx + 2] * kw;
        }
      }
      const o = (y * width + x) * 4;
      data[o] = r / divisor + offset;
      data[o + 1] = g / divisor + offset;
      data[o + 2] = b / divisor + offset;
    }
  }
}

const CB_MATRICES: Record<string, number[]> = {
  protanopia: [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758],
  deuteranopia: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7],
  tritanopia: [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525],
  achromatopsia: [0.299, 0.587, 0.114, 0.299, 0.587, 0.114, 0.299, 0.587, 0.114],
};

function rotatedSize(w: number, h: number, degrees: number): [number, number] {
  const normalized = ((degrees % 360) + 360) % 360;
  return normalized === 90 || normalized === 270 ? [h, w] : [w, h];
}

function hexToRgb(hex: string): [number, number, number] {
  const s = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{6}$/i.test(s)) return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  return [5, 28, 44];
}

function buildIco(entries: { size: number; png: Uint8Array }[]): Uint8Array<ArrayBuffer> {
  const header = new Uint8Array(6 + entries.length * 16);
  const view = new DataView(header.buffer);
  view.setUint16(0, 0, true);
  view.setUint16(2, 1, true);
  view.setUint16(4, entries.length, true);
  let offset = header.length;
  const parts: Uint8Array[] = [header];
  entries.forEach((entry, i) => {
    const base = 6 + i * 16;
    header[base] = entry.size >= 256 ? 0 : entry.size;
    header[base + 1] = entry.size >= 256 ? 0 : entry.size;
    header[base + 2] = 0;
    header[base + 3] = 0;
    view.setUint16(base + 4, 1, true);
    view.setUint16(base + 6, 32, true);
    view.setUint32(base + 8, entry.png.length, true);
    view.setUint32(base + 12, offset, true);
    parts.push(entry.png);
    offset += entry.png.length;
  });
  const out = new Uint8Array(offset);
  let cursor = 0;
  for (const part of parts) { out.set(part, cursor); cursor += part.length; }
  return out;
}

async function pngBytesFor(draw: (ctx: CanvasRenderingContext2D, size: number) => void, size: number): Promise<Uint8Array<ArrayBuffer>> {
  const [canvas, ctx] = makeCanvas(size, size);
  draw(ctx, size);
  const blob = await toBlob(canvas, 'image/png');
  return new Uint8Array(await blob.arrayBuffer());
}

/** Minimal GIF parser + LZW decoder returning full frames as RGBA pixel data. */
function decodeGifFrames(bytes: Uint8Array): { width: number; height: number; frames: Uint8ClampedArray[] } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (o: number) => view.getUint16(o, true);
  if (bytes.length < 13 || new TextDecoder().decode(bytes.subarray(0, 6)).slice(0, 3) !== 'GIF') throw new Error('Choose a GIF file.');
  const width = u16(6);
  const height = u16(8);
  const packed = bytes[10];
  let pos = 13;
  let gct: Uint8Array | null = null;
  if (packed & 0x80) {
    const n = 3 * 2 ** ((packed & 0x07) + 1);
    gct = bytes.subarray(pos, pos + n);
    pos += n;
  }
  const frames: Uint8ClampedArray[] = [];
  const skipSubBlocks = () => {
    while (pos < bytes.length) {
      const size = bytes[pos];
      pos += 1;
      if (size === 0) break;
      pos += size;
    }
  };
  const readSubBlocks = (): Uint8Array => {
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (pos < bytes.length) {
      const size = bytes[pos];
      pos += 1;
      if (size === 0) break;
      chunks.push(bytes.subarray(pos, pos + size));
      total += size;
      pos += size;
    }
    const out = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) { out.set(c, off); off += c.length; }
    return out;
  };
  while (pos < bytes.length) {
    const introducer = bytes[pos];
    pos += 1;
    if (introducer === 0x3b) break;
    if (introducer === 0x21) {
      pos += 1; // label
      skipSubBlocks();
      continue;
    }
    if (introducer !== 0x2c) throw new Error(`Unexpected GIF block 0x${introducer.toString(16)}.`);
    const iPacked = bytes[pos + 8];
    pos += 9;
    let palette = gct;
    if (iPacked & 0x80) {
      const n = 3 * 2 ** ((iPacked & 0x07) + 1);
      palette = bytes.subarray(pos, pos + n);
      pos += n;
    }
    if (!palette) throw new Error('GIF has no color table.');
    const minCodeSize = bytes[pos];
    pos += 1;
    const compressed = readSubBlocks();
    // LZW decode
    const clearCode = 1 << minCodeSize;
    const eoiCode = clearCode + 1;
    let codeSize = minCodeSize + 1;
    let nextCode = eoiCode + 1;
    let dict: Uint8Array[] = [];
    const reset = () => {
      dict = Array.from({ length: clearCode }, (_, i) => new Uint8Array([i]));
      dict.push(new Uint8Array(), new Uint8Array()); // clear + EOI slots
      codeSize = minCodeSize + 1;
      nextCode = eoiCode + 1;
    };
    reset();
    const pixels = new Uint8Array(width * height);
    let pixelCount = 0;
    let bitPos = 0;
    const readCode = (): number => {
      let value = 0;
      for (let i = 0; i < codeSize; i += 1) {
        const byteIdx = bitPos >>> 3;
        if (byteIdx >= compressed.length) return eoiCode;
        const bit = (compressed[byteIdx] >>> (bitPos & 7)) & 1;
        value |= bit << i;
        bitPos += 1;
      }
      return value;
    };
    let prev: Uint8Array | null = null;
    for (;;) {
      const code = readCode();
      if (code === eoiCode) break;
      if (code === clearCode) { reset(); prev = null; continue; }
      let entry: Uint8Array;
      if (code < dict.length && dict[code]?.length) entry = dict[code];
      else if (code === nextCode && prev) {
        entry = new Uint8Array(prev.length + 1);
        entry.set(prev);
        entry[prev.length] = prev[0];
      } else throw new Error('Corrupt GIF image data.');
      for (const p of entry) {
        if (pixelCount < pixels.length) pixels[pixelCount++] = p;
      }
      if (prev) {
        const combined = new Uint8Array(prev.length + 1);
        combined.set(prev);
        combined[prev.length] = entry[0];
        dict[nextCode] = combined;
        nextCode += 1;
        if (nextCode === (1 << codeSize) + 1 && codeSize < 12) codeSize += 1;
      }
      prev = entry;
    }
    const rgba = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < pixels.length; i += 1) {
      const p = pixels[i] * 3;
      rgba[i * 4] = palette[p] ?? 0;
      rgba[i * 4 + 1] = palette[p + 1] ?? 0;
      rgba[i * 4 + 2] = palette[p + 2] ?? 0;
      rgba[i * 4 + 3] = 255;
    }
    frames.push(rgba);
  }
  if (!frames.length) throw new Error('No GIF frames found.');
  return { width, height, frames };
}

export async function processImagesExtras(
  slug: string,
  values: Record<string, unknown>,
  files: readonly File[],
): Promise<WorkbenchOutput | null> {
  const num = (k: string, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const file = files[0];
  const stemOf = (f: File) => f.name.replace(/\.[^.]+$/, '') || 'image';

  if (slug === 'css-pattern-generator') {
    const fg = String(values.foreground || '#2251ff');
    const bg = String(values.background || '#ffffff');
    const size = Math.max(6, Math.round(num('size', 24)));
    const kind = String(values.pattern || 'stripes');
    let css = '';
    if (kind === 'checkerboard') {
      css = `background: repeating-conic-gradient(${fg} 0% 25%, ${bg} 0% 50%) 0 0 / ${size * 2}px ${size * 2}px;`;
    } else if (kind === 'dots') {
      css = `background-image: radial-gradient(circle, ${fg} ${Math.max(1, size / 6)}px, transparent ${Math.max(2, size / 4)}px);\nbackground-size: ${size}px ${size}px;\nbackground-color: ${bg};`;
    } else if (kind === 'grid') {
      css = `background-image: linear-gradient(${fg} 1px, transparent 1px), linear-gradient(90deg, ${fg} 1px, transparent 1px);\nbackground-size: ${size}px ${size}px;\nbackground-color: ${bg};`;
    } else {
      css = `background: repeating-linear-gradient(45deg, ${fg} 0 ${Math.max(2, size / 3)}px, ${bg} ${Math.max(2, size / 3)}px ${size}px);`;
    }
    return {
      meta: `CSS ${kind} pattern.`,
      swatchStyle: kind === 'dots' || kind === 'grid'
        ? { backgroundColor: bg, backgroundImage: kind === 'dots' ? `radial-gradient(circle, ${fg} ${Math.max(1, size / 6)}px, transparent ${Math.max(2, size / 4)}px)` : `linear-gradient(${fg} 1px, transparent 1px), linear-gradient(90deg, ${fg} 1px, transparent 1px)`, backgroundSize: `${size}px ${size}px`, height: '96px' }
        : { background: css.replace('background: ', '').replace(/;$/, ''), height: '96px' },
      text: `.pattern {\n  ${css}\n}`,
      format: 'code',
    };
  }

  if (slug === 'gif-frames') {
    if (!file) throw new Error('Choose a GIF file first.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { width, height, frames } = decodeGifFrames(bytes);
    const downloads: { filename: string; blob: Blob; previewKind: 'img' }[] = [];
    for (let i = 0; i < Math.min(frames.length, 24); i += 1) {
      const [canvas, ctx] = makeCanvas(width, height);
      const img = ctx.createImageData(width, height);
      img.data.set(frames[i]);
      ctx.putImageData(img, 0, 0);
      const blob = await toBlob(canvas, 'image/png');
      downloads.push({ filename: `${stemOf(file)}-frame-${String(i + 1).padStart(2, '0')}.png`, blob, previewKind: 'img' });
    }
    return {
      meta: `Extracted ${downloads.length} of ${frames.length} frame(s) at ${width}×${height} as PNGs.`,
      downloads,
    };
  }

  if (slug === 'image-palette') {
    if (!file) throw new Error('Choose an image file for palette extraction first.');
    const bitmap = await createImageBitmap(file);
    try {
      const [canvas, ctx] = makeCanvas(bitmap.width, bitmap.height);
      ctx.drawImage(bitmap, 0, 0);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const buckets = new Map<string, { count: number; r: number; g: number; b: number }>();
      const step = 4;
      for (let i = 0; i < img.data.length; i += step * 4) {
        if (img.data[i + 3] < 128) continue;
        const r = img.data[i];
        const g = img.data[i + 1];
        const b = img.data[i + 2];
        const key = `${r >> 5},${g >> 5},${b >> 5}`;
        const cur = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
        cur.count += 1;
        cur.r += r;
        cur.g += g;
        cur.b += b;
        buckets.set(key, cur);
      }
      const top = [...buckets.values()].sort((a, b) => b.count - a.count).slice(0, 8)
        .map((c) => [c.r / c.count, c.g / c.count, c.b / c.count] as [number, number, number]);
      const hexes = top.map(([r, g, b]) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`);
      return {
        meta: `Dominant palette (${top.length} colors).`,
        swatchStyle: { background: `linear-gradient(90deg, ${hexes.join(', ')})`, height: '64px' },
        rows: [['Color', 'HEX', 'RGB'], ...hexes.map((h, i) => [String(i + 1), h, top[i].map((v) => Math.round(v)).join(', ')])],
        text: hexes.map((h, i) => `--palette-${i + 1}: ${h};`).join('\n'),
        format: 'code',
      };
    } finally { bitmap.close(); }
  }

  if (slug === 'background-generator' || slug === 'mesh-gradient-generator' || slug === 'pattern-generator') {
    const width = Math.max(64, Math.min(3840, Math.round(num('width', 1920))));
    const height = Math.max(64, Math.min(3840, Math.round(num('height', 1080))));
    const c1 = String(values.color || '#2251ff');
    const c2 = String(values.color2 || '#00a9f4');
    const [canvas, ctx] = makeCanvas(width, height);
    if (slug === 'mesh-gradient-generator') {
      ctx.fillStyle = c2;
      ctx.fillRect(0, 0, width, height);
      const seed = Math.round(num('seed', 3));
      let s = seed * 2654435761 >>> 0;
      const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      const colors = [c1, c2, '#f59e0b', '#10b981', '#8b5cf6', '#ef4444', c1];
      for (let i = 0; i < 7; i += 1) {
        const x = rand() * width;
        const y = rand() * height;
        const r = Math.max(width, height) * (0.25 + rand() * 0.35);
        const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, colors[i % colors.length]);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }
    } else if (slug === 'pattern-generator') {
      const kind = String(values.pattern || 'dots');
      const scale = Math.max(8, Math.round(num('scale', 36)));
      ctx.fillStyle = String(values.background || '#ffffff');
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = c1;
      ctx.strokeStyle = c1;
      if (kind === 'dots') {
        for (let y = scale / 2; y < height; y += scale) for (let x = scale / 2; x < width; x += scale) { ctx.beginPath(); ctx.arc(x, y, Math.max(2, scale / 6), 0, Math.PI * 2); ctx.fill(); }
      } else if (kind === 'grid') {
        ctx.lineWidth = Math.max(1, scale / 18);
        for (let x = 0; x <= width; x += scale) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke(); }
        for (let y = 0; y <= height; y += scale) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke(); }
      } else if (kind === 'checks') {
        for (let y = 0; y < height / scale; y += 1) for (let x = 0; x < width / scale; x += 1) if ((x + y) % 2 === 0) ctx.fillRect(x * scale, y * scale, scale, scale);
      } else if (kind === 'waves') {
        ctx.lineWidth = Math.max(2, scale / 8);
        for (let row = 0; row * scale < height + scale; row += 1) {
          ctx.beginPath();
          for (let x = 0; x <= width; x += 8) ctx.lineTo(x, row * scale + Math.sin((x / scale) * Math.PI) * scale * 0.3);
          ctx.stroke();
        }
      } else {
        ctx.lineWidth = Math.max(2, scale / 5);
        for (let x = -height; x < width; x += scale) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + height, height); ctx.stroke(); }
      }
    } else {
      const kind = String(values.style || 'linear');
      if (kind === 'noise') {
        const [r, g, b] = hexToRgb(c1);
        const img = ctx.createImageData(width, height);
        for (let i = 0; i < img.data.length; i += 4) {
          const n = Math.random() * 64 - 32;
          img.data[i] = Math.max(0, Math.min(255, r + n));
          img.data[i + 1] = Math.max(0, Math.min(255, g + n));
          img.data[i + 2] = Math.max(0, Math.min(255, b + n));
          img.data[i + 3] = 255;
        }
        ctx.putImageData(img, 0, 0);
      } else if (kind === 'radial') {
        const grad = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, Math.max(width, height) * 0.7);
        grad.addColorStop(0, c1);
        grad.addColorStop(1, c2);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      } else {
        const angle = Math.round(num('angle', 135));
        const grad = ctx.createLinearGradient(0, 0, width * Math.cos((angle * Math.PI) / 180), height * Math.sin((angle * Math.PI) / 180));
        grad.addColorStop(0, c1);
        grad.addColorStop(1, c2);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }
    }
    const blob = await toBlob(canvas, 'image/png');
    return {
      meta: `Generated ${width} × ${height} background.`,
      downloads: [{ filename: `background-${width}x${height}.png`, blob, previewKind: 'img' }],
    };
  }

  if (slug === 'text-favicon') {
    const text = String(values.text || 'S').trim().slice(0, 2) || 'S';
    const bg = String(values.background || '#2251ff');
    const fg = String(values.foreground || '#ffffff');
    const draw = (ctx: CanvasRenderingContext2D, size: number) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = fg;
      ctx.font = `700 ${Math.round(size * (text.length > 1 ? 0.5 : 0.62))}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, size / 2, size / 2 + size * 0.03);
    };
    const entries = await Promise.all([16, 32, 48].map(async (size) => ({ size, png: await pngBytesFor(draw, size) })));
    const ico = buildIco(entries);
    const png64 = await pngBytesFor(draw, 64);
    return {
      meta: `Favicon for “${text}” (multi-size .ico + 64px PNG).`,
      downloads: [
        { filename: 'favicon.ico', blob: new Blob([ico], { type: 'image/x-icon' }), previewKind: 'img' },
        { filename: 'favicon-64.png', blob: new Blob([png64], { type: 'image/png' }), previewKind: 'img' },
      ],
    };
  }

  if (slug === 'image-to-ico') {
    if (!file) throw new Error('Choose an image to convert to .ico first.');
    const bitmap = await createImageBitmap(file);
    try {
      const sizes = [16, 32, 48, 256];
      const entries: { size: number; png: Uint8Array }[] = [];
      for (const size of sizes) {
        const [canvas, ctx] = makeCanvas(size, size);
        const scale = Math.min(size / bitmap.width, size / bitmap.height);
        ctx.drawImage(bitmap, (size - bitmap.width * scale) / 2, (size - bitmap.height * scale) / 2, bitmap.width * scale, bitmap.height * scale);
        const blob = await toBlob(canvas, 'image/png');
        entries.push({ size, png: new Uint8Array(await blob.arrayBuffer()) });
      }
      const ico = buildIco(entries);
      return {
        meta: `Built multi-size .ico (16, 32, 48, 256) from ${file.name}.`,
        downloads: [{ filename: `${stemOf(file)}.ico`, blob: new Blob([ico], { type: 'image/x-icon' }), previewKind: 'img' }],
      };
    } finally { bitmap.close(); }
  }

  if (slug === 'app-icon-generator') {
    if (!file) throw new Error('Choose a square logo image first.');
    const bitmap = await createImageBitmap(file);
    try {
      const sizes = [1024, 512, 192, 180, 167, 152, 144, 128, 120, 96, 72, 48];
      const entries: { filename: string; data: Uint8Array<ArrayBuffer> }[] = [];
      for (const size of sizes) {
        const [canvas, ctx] = makeCanvas(size, size);
        const scale = Math.max(size / bitmap.width, size / bitmap.height);
        const w = bitmap.width * scale;
        const h = bitmap.height * scale;
        ctx.drawImage(bitmap, (size - w) / 2, (size - h) / 2, w, h);
        const blob = await toBlob(canvas, 'image/png');
        entries.push({ filename: `icon-${size}.png`, data: new Uint8Array(await blob.arrayBuffer()) });
      }
      return {
        meta: `Generated ${sizes.length} app-icon sizes as ZIP.`,
        downloads: [{ filename: 'app-icons.zip', blob: createZipArchive(entries), previewKind: 'img' }],
      };
    } finally { bitmap.close(); }
  }

  if (slug === 'contact-sheet') {
    if (files.length < 2) throw new Error('Choose two or more images for a contact sheet.');
    const bitmaps = await loadBitmaps(files);
    try {
      const cellW = Math.max(120, Math.min(600, Math.round(num('cellWidth', 320))));
      const labelH = 28;
      const cols = Math.max(1, Math.min(6, Math.round(num('columns', Math.ceil(Math.sqrt(bitmaps.length))))));
      const rowsCount = Math.ceil(bitmaps.length / cols);
      const cellH = cellW + labelH;
      const [canvas, ctx] = makeCanvas(cols * cellW + 20, rowsCount * cellH + 20);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      bitmaps.forEach((bitmap, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const x = 10 + col * cellW;
        const y = 10 + row * cellH;
        const scale = Math.min(cellW / bitmap.width, cellW / bitmap.height);
        const w = bitmap.width * scale;
        const h = bitmap.height * scale;
        ctx.drawImage(bitmap, x + (cellW - w) / 2, y + (cellW - h) / 2, w, h);
        ctx.fillStyle = '#334155';
        ctx.font = '400 15px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(files[i].name.slice(0, 40), x + cellW / 2, y + cellW + 20);
      });
      const blob = await toBlob(canvas, 'image/png');
      return {
        meta: `Contact sheet of ${bitmaps.length} images (${cols} columns).`,
        downloads: [{ filename: 'contact-sheet.png', blob, previewKind: 'img' }],
      };
    } finally { closeAll(bitmaps); }
  }

  if (slug === 'image-dimensions') {
    if (!files.length) throw new Error('Choose at least one image first.');
    const bitmaps = await loadBitmaps(files);
    try {
      const rows: string[][] = [['File', 'Width', 'Height', 'Megapixels', 'Aspect ratio']];
      bitmaps.forEach((b, i) => {
        const gcd = (a: number, b2: number): number => (b2 ? gcd(b2, a % b2) : a);
        const g = gcd(b.width, b.height);
        rows.push([files[i].name, `${b.width} px`, `${b.height} px`, `${((b.width * b.height) / 1_000_000).toFixed(2)} MP`, `${b.width / g}:${b.height / g}`]);
      });
      return { meta: `${files.length} image(s) measured.`, rows };
    } finally { closeAll(bitmaps); }
  }

  if (slug === 'image-compare') {
    if (files.length < 2) throw new Error('Choose two images to compare (first two are used).');
    const bitmaps = await loadBitmaps(files.slice(0, 2));
    try {
      const [a, b] = bitmaps;
      const height = Math.max(a.height, b.height);
      const [canvas, ctx] = makeCanvas(a.width + b.width + 8, height);
      ctx.fillStyle = '#051c2c';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(a, 0, 0);
      ctx.drawImage(b, a.width + 8, 0);
      // Difference sample on a 128px-wide downscale.
      const sample = 128;
      const [, xa] = makeCanvas(sample, sample);
      const [, xb] = makeCanvas(sample, sample);
      xa.drawImage(a, 0, 0, sample, sample);
      xb.drawImage(b, 0, 0, sample, sample);
      const da = xa.getImageData(0, 0, sample, sample).data;
      const db = xb.getImageData(0, 0, sample, sample).data;
      let sum = 0;
      for (let i = 0; i < da.length; i += 4) sum += (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2])) / 3;
      const meanDiff = sum / (sample * sample);
      const blob = await toBlob(canvas);
      return {
        meta: `Side-by-side comparison · average per-channel difference ${meanDiff.toFixed(1)} / 255 (${((meanDiff / 255) * 100).toFixed(1)}%).`,
        downloads: [{ filename: 'image-compare.png', blob, previewKind: 'img' }],
      };
    } finally { closeAll(bitmaps); }
  }

  if (slug === 'screenshot-stitch-vertical' || slug === 'screenshot-stitch-horizontal') {
    if (files.length < 2) throw new Error('Choose two or more screenshots to stitch.');
    const bitmaps = await loadBitmaps(files);
    try {
      const horizontal = slug.endsWith('horizontal');
      const w = horizontal ? bitmaps.reduce((s, b) => s + b.width, 0) : Math.max(...bitmaps.map((b) => b.width));
      const h = horizontal ? Math.max(...bitmaps.map((b) => b.height)) : bitmaps.reduce((s, b) => s + b.height, 0);
      const [canvas, ctx] = makeCanvas(w, h);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      let cursor = 0;
      for (const b of bitmaps) {
        ctx.drawImage(b, horizontal ? cursor : 0, horizontal ? 0 : cursor);
        cursor += horizontal ? b.width : b.height;
      }
      const blob = await toBlob(canvas);
      return {
        meta: `Stitched ${bitmaps.length} images ${horizontal ? 'side by side' : 'vertically'} (${w} × ${h}).`,
        downloads: [{ filename: `stitched-${horizontal ? 'horizontal' : 'vertical'}.png`, blob, previewKind: 'img' }],
      };
    } finally { closeAll(bitmaps); }
  }

  if (slug === 'sprite-sheet-generator') {
    if (files.length < 2) throw new Error('Choose two or more images to pack into a sprite sheet.');
    const bitmaps = await loadBitmaps(files);
    try {
      const cols = Math.max(1, Math.min(10, Math.round(num('columns', Math.ceil(Math.sqrt(bitmaps.length))))));
      const cellW = Math.max(...bitmaps.map((b) => b.width));
      const cellH = Math.max(...bitmaps.map((b) => b.height));
      const rowsCount = Math.ceil(bitmaps.length / cols);
      const [canvas, ctx] = makeCanvas(cols * cellW, rowsCount * cellH);
      const frames: { filename: string; x: number; y: number; width: number; height: number }[] = [];
      bitmaps.forEach((b, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        ctx.drawImage(b, col * cellW, row * cellH);
        frames.push({ filename: files[i].name, x: col * cellW, y: row * cellH, width: b.width, height: b.height });
      });
      const blob = await toBlob(canvas, 'image/png');
      const css = frames.map((f, i) => `.sprite-${i} { width: ${cellW}px; height: ${cellH}px; background-position: -${f.x}px -${f.y}px; }`).join('\n');
      const json = JSON.stringify({ frames, meta: { width: canvas.width, height: canvas.height, cellWidth: cellW, cellHeight: cellH } }, null, 2);
      return {
        meta: `Sprite sheet ${canvas.width}×${canvas.height} with ${frames.length} frames.`,
        text: css,
        format: 'code',
        downloads: [
          { filename: 'sprite-sheet.png', blob, previewKind: 'img' },
          { filename: 'sprite-sheet.css', blob: new Blob([css], { type: 'text/css' }) },
          { filename: 'sprite-sheet.json', blob: new Blob([json], { type: 'application/json' }) },
        ],
      };
    } finally { closeAll(bitmaps); }
  }

  if (slug === 'macos-window-frame' || slug === 'windows-window-frame' || slug === 'laptop-mockup') {
    if (!file) throw new Error('Choose a screenshot or image first.');
    const bitmap = await createImageBitmap(file);
    try {
      const title = String(values.title || '');
      const pad = 28;
      const barH = slug === 'laptop-mockup' ? 18 : 44;
      const extraW = slug === 'laptop-mockup' ? 64 : pad * 2;
      const extraH = slug === 'laptop-mockup' ? 92 : pad * 2 + barH;
      const [canvas, ctx] = makeCanvas(bitmap.width + extraW, bitmap.height + extraH);
      ctx.fillStyle = 'rgba(0,0,0,0)';
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (slug === 'laptop-mockup') {
        const screenX = 32;
        const screenY = 10;
        ctx.fillStyle = '#1f2937';
        ctx.beginPath();
        ctx.roundRect(screenX - 10, screenY - 8, bitmap.width + 20, bitmap.height + barH + 8, 18);
        ctx.fill();
        ctx.drawImage(bitmap, screenX, screenY + 8);
        ctx.fillStyle = '#374151';
        ctx.beginPath();
        ctx.roundRect(screenX - 44, screenY + bitmap.height + barH + 4, bitmap.width + 88, 26, [6, 6, 18, 18]);
        ctx.fill();
      } else {
        const mac = slug === 'macos-window-frame';
        ctx.fillStyle = mac ? '#ececf1' : '#f3f4f6';
        ctx.beginPath();
        ctx.roundRect(0, 0, canvas.width, canvas.height, 14);
        ctx.fill();
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(0, 0, canvas.width, canvas.height, 14);
        ctx.clip();
        ctx.fillStyle = mac ? '#e6e6eb' : '#d4d4d8';
        ctx.fillRect(0, 0, canvas.width, barH + pad * 0);
        ctx.drawImage(bitmap, pad, pad + barH);
        ctx.restore();
        ctx.strokeStyle = 'rgba(15,23,42,0.18)';
        ctx.strokeRect(0.5, 0.5, canvas.width - 1, canvas.height - 1);
        if (mac) {
          ['#ff5f57', '#febc2e', '#28c840'].forEach((color, i) => {
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(pad + 14 + i * 26, pad + barH / 2 + 8, 7, 0, Math.PI * 2);
            ctx.fill();
          });
        } else {
          ctx.fillStyle = '#18181b';
          ctx.font = '400 20px sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText('—  □  ✕', canvas.width - pad, pad + barH / 2 + 16);
        }
        ctx.fillStyle = '#27272a';
        ctx.font = '500 17px sans-serif';
        ctx.textAlign = 'center';
        if (title) ctx.fillText(title, canvas.width / 2, pad + barH / 2 + 18);
      }
      const blob = await toBlob(canvas);
      return {
        meta: `${slug === 'laptop-mockup' ? 'Laptop mockup' : slug === 'macos-window-frame' ? 'macOS window frame' : 'Windows window frame'} rendered.`,
        downloads: [{ filename: `${stemOf(file)}-${slug}.png`, blob, previewKind: 'img' }],
      };
    } finally { bitmap.close(); }
  }

  // Batch / format tools.
  if (['image-convert', 'batch-convert', 'batch-compress', 'batch-images', 'image-optimizer'].includes(slug)) {
    if (!files.length) throw new Error('Choose at least one image first.');
    const format = slug === 'image-optimizer' ? 'webp' : String(values.format || 'png');
    const quality = Math.max(1, Math.min(100, Math.round(num('quality', slug === 'image-optimizer' ? 72 : 85)))) / 100;
    const mime = mimeFor(format);
    const mode = String(values.mode || '');
    const targetWidth = Math.round(num('width', 0));
    const downloads: { filename: string; blob: Blob; previewKind: 'img' }[] = [];
    const zipEntries: { filename: string; data: Uint8Array<ArrayBuffer> }[] = [];
    const showSavings = slug === 'batch-compress' || slug === 'image-optimizer';
    const rows: string[][] | undefined = showSavings ? [['File', 'Original', 'Compressed', 'Saved']] : undefined;
    let totalIn = 0;
    let totalOut = 0;
    const bitmaps = await loadBitmaps(files);
    try {
      for (let i = 0; i < files.length; i += 1) {
        const bitmap = bitmaps[i];
        let w = bitmap.width;
        let h = bitmap.height;
        if (slug === 'batch-images' && mode === 'resize' && targetWidth > 0) {
          w = targetWidth;
          h = Math.round((targetWidth * bitmap.height) / bitmap.width);
        }
        const [canvas, ctx] = makeCanvas(w, h);
        ctx.drawImage(bitmap, 0, 0, w, h);
        const blob = await toBlob(canvas, mime, quality);
        const filename = `${stemOf(files[i])}.${extFor(format)}`;
        totalIn += files[i].size;
        totalOut += blob.size;
        rows?.push([filename, fileSize(files[i].size, 'en'), fileSize(blob.size, 'en'), deltaPercent(files[i].size, blob.size)]);
        if (files.length === 1 && slug !== 'batch-images' && slug !== 'batch-convert' && slug !== 'batch-compress') downloads.push({ filename, blob, previewKind: 'img' });
        else if (files.length === 1) downloads.push({ filename, blob, previewKind: 'img' });
        else zipEntries.push({ filename, data: new Uint8Array(await blob.arrayBuffer()) });
      }
      const baseMeta = slug === 'image-optimizer'
        ? `Optimized ${files.length} image(s) to WebP at ${Math.round(quality * 100)}% quality.`
        : `Converted ${files.length} image(s) to ${format.toUpperCase()}.`;
      const metaWithZip = zipEntries.length ? `${baseMeta} Delivered as ZIP.` : baseMeta;
      const meta = showSavings
        ? `${metaWithZip} · ${fileSize(totalIn, 'en')} → ${fileSize(totalOut, 'en')} (${deltaPercent(totalIn, totalOut)})`
        : metaWithZip;
      if (zipEntries.length) return { meta, ...(rows ? { rows } : {}), downloads: [{ filename: 'converted-images.zip', blob: createZipArchive(zipEntries), previewKind: 'img' }] };
      return { meta, ...(rows ? { rows } : {}), downloads };
    } finally { closeAll(bitmaps); }
  }

  if (slug === 'batch-rotate' || slug === 'image-transform') {
    if (!files.length) throw new Error('Choose at least one image first.');
    const degrees = [0, 90, 180, 270].includes(Math.round(num('degrees', 0))) ? Math.round(num('degrees', 0)) : 0;
    const flip = String(values.flip || 'none');
    const ratio = String(values.cropRatio || 'none');
    const frame = Math.max(0, Math.min(120, Math.round(num('frame', 0))));
    const frameColor = String(values.frameColor || '#ffffff');
    const ratioValue: Record<string, number> = { '1:1': 1, '4:5': 4 / 5, '16:9': 16 / 9, '4:3': 4 / 3, '3:2': 3 / 2 };
    const downloads: { filename: string; blob: Blob; previewKind: 'img' }[] = [];
    const zipEntries: { filename: string; data: Uint8Array<ArrayBuffer> }[] = [];
    const bitmaps = await loadBitmaps(files);
    try {
      for (let i = 0; i < files.length; i += 1) {
        const bitmap = bitmaps[i];
        const [rw, rh] = rotatedSize(bitmap.width, bitmap.height, degrees);
        let cropW = rw;
        let cropH = rh;
        if (ratioValue[ratio]) {
          const target = ratioValue[ratio];
          if (rw / rh > target) cropW = Math.round(rh * target);
          else cropH = Math.round(rw / target);
        }
        // Draw rotated/flipped onto a temp canvas at rotated size, center-crop, then frame.
        const [rotated, rctx] = makeCanvas(rw, rh);
        rctx.save();
        rctx.translate(rw / 2, rh / 2);
        rctx.rotate((degrees * Math.PI) / 180);
        if (flip === 'horizontal') rctx.scale(-1, 1);
        if (flip === 'vertical') rctx.scale(1, -1);
        rctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
        rctx.restore();
        const [canvas, ctx] = makeCanvas(cropW + frame * 2, cropH + frame * 2);
        ctx.fillStyle = frameColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(rotated, (rw - cropW) / 2, (rh - cropH) / 2, cropW, cropH, frame, frame, cropW, cropH);
        const finalCanvas = canvas;
        const blob = await toBlob(finalCanvas);
        const filename = `${stemOf(files[i])}-transformed.png`;
        if (files.length === 1) downloads.push({ filename, blob, previewKind: 'img' });
        else zipEntries.push({ filename, data: new Uint8Array(await blob.arrayBuffer()) });
      }
      if (zipEntries.length) return { meta: `Transformed ${files.length} image(s). Delivered as ZIP.`, downloads: [{ filename: 'transformed-images.zip', blob: createZipArchive(zipEntries), previewKind: 'img' }] };
      return { meta: `Transformed image (${degrees}°, flip ${flip}${ratio !== 'none' ? `, crop ${ratio}` : ''}${frame ? `, ${frame}px frame` : ''}).`, downloads };
    } finally { closeAll(bitmaps); }
  }

  if (slug === 'batch-crop') {
    if (!files.length) throw new Error('Choose at least one image first.');
    const ratioName = String(values.ratio || '1:1');
    const ratios: Record<string, number> = { '1:1': 1, '4:5': 0.8, '16:9': 16 / 9, '4:3': 4 / 3, '3:2': 1.5, '9:16': 9 / 16 };
    const target = ratios[ratioName] ?? 1;
    const bitmaps = await loadBitmaps(files);
    const downloads: { filename: string; blob: Blob; previewKind: 'img' }[] = [];
    const zipEntries: { filename: string; data: Uint8Array<ArrayBuffer> }[] = [];
    try {
      for (let i = 0; i < files.length; i += 1) {
        const bitmap = bitmaps[i];
        let cw = bitmap.width;
        let ch = bitmap.height;
        if (bitmap.width / bitmap.height > target) cw = Math.round(bitmap.height * target);
        else ch = Math.round(bitmap.width / target);
        const [canvas, ctx] = makeCanvas(cw, ch);
        ctx.drawImage(bitmap, (cw - bitmap.width) / 2, (ch - bitmap.height) / 2);
        const blob = await toBlob(canvas);
        const filename = `${stemOf(files[i])}-crop-${ratioName.replace(':', 'x')}.png`;
        if (files.length === 1) downloads.push({ filename, blob, previewKind: 'img' });
        else zipEntries.push({ filename, data: new Uint8Array(await blob.arrayBuffer()) });
      }
      if (zipEntries.length) return { meta: `Center-cropped ${files.length} image(s) to ${ratioName}. Delivered as ZIP.`, downloads: [{ filename: 'cropped-images.zip', blob: createZipArchive(zipEntries), previewKind: 'img' }] };
      return { meta: `Center-cropped to ${ratioName}.`, downloads };
    } finally { closeAll(bitmaps); }
  }

  if (slug === 'image-filters') {
    if (!file) throw new Error('Choose an image first.');
    const preset = String(values.preset || 'noir');
    const filters: Record<string, string> = {
      noir: 'grayscale(1) contrast(1.25) brightness(0.92)',
      warm: 'sepia(0.45) saturate(1.25) hue-rotate(-12deg)',
      matte: 'contrast(0.9) brightness(1.06) saturate(0.82)',
      vivid: 'saturate(1.7) contrast(1.15)',
      fade: 'contrast(0.85) brightness(1.12) saturate(0.7) sepia(0.18)',
      cool: 'saturate(1.1) hue-rotate(18deg) brightness(1.03)',
      mono: 'grayscale(1) contrast(1.08)',
      chrome: 'saturate(0.35) contrast(1.2) brightness(1.04)',
    };
    return singleOutput(file, (_canvas, ctx, bitmap) => {
      ctx.filter = filters[preset] ?? filters.noir;
      ctx.drawImage(bitmap, 0, 0);
      ctx.filter = 'none';
    }, `${stemOf(file)}-${preset}.png`);
  }

  if (slug === 'colorize-image') {
    if (!file) throw new Error('Choose an image first.');
    const tint = String(values.color || '#2251ff');
    const strength = Math.max(0, Math.min(100, num('strength', 45))) / 100;
    return singleOutput(file, (canvas, ctx, bitmap) => {
      ctx.drawImage(bitmap, 0, 0);
      ctx.globalCompositeOperation = 'color';
      ctx.globalAlpha = strength;
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }, `${stemOf(file)}-colorized.png`);
  }

  if (slug === 'hue-shift') {
    if (!file) throw new Error('Choose an image first.');
    const deg = Math.round(num('degrees', 90));
    return singleOutput(file, (_canvas, ctx, bitmap) => {
      ctx.filter = `hue-rotate(${deg}deg)`;
      ctx.drawImage(bitmap, 0, 0);
      ctx.filter = 'none';
    }, `${stemOf(file)}-hue${deg}.png`);
  }

  if (slug === 'pixel-art-maker') {
    if (!file) throw new Error('Choose an image first.');
    const block = Math.max(2, Math.min(64, Math.round(num('blockSize', 12))));
    const bitmap = await createImageBitmap(file);
    try {
      const smallW = Math.max(1, Math.round(bitmap.width / block));
      const smallH = Math.max(1, Math.round(bitmap.height / block));
      const [small, sctx] = makeCanvas(smallW, smallH);
      sctx.drawImage(bitmap, 0, 0, smallW, smallH);
      const [canvas, ctx] = makeCanvas(smallW * block, smallH * block);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(small, 0, 0, canvas.width, canvas.height);
      const blob = await toBlob(canvas);
      return { meta: `Pixel-art render at ${block}px blocks (${canvas.width} × ${canvas.height}).`, downloads: [{ filename: `${stemOf(file)}-pixelart.png`, blob, previewKind: 'img' }] };
    } finally { bitmap.close(); }
  }

  if (slug === 'halftone-generator') {
    if (!file) throw new Error('Choose an image first.');
    const cell = Math.max(4, Math.min(40, Math.round(num('cellSize', 10))));
    const bitmap = await createImageBitmap(file);
    try {
      const [canvas, ctx] = makeCanvas(bitmap.width, bitmap.height);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const [, sctx] = makeCanvas(bitmap.width, bitmap.height);
      sctx.drawImage(bitmap, 0, 0);
      const data = sctx.getImageData(0, 0, canvas.width, canvas.height).data;
      ctx.fillStyle = '#051c2c';
      for (let y = cell / 2; y < canvas.height; y += cell) {
        for (let x = cell / 2; x < canvas.width; x += cell) {
          const idx = (Math.floor(y) * canvas.width + Math.floor(x)) * 4;
          const lum = (data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114) / 255;
          const radius = Math.max(0, (1 - lum) * (cell / 2) * 0.95);
          if (radius > 0.4) {
            ctx.beginPath();
            ctx.arc(x, y, radius, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      const blob = await toBlob(canvas);
      return { meta: `Halftone rendered with ${cell}px cells.`, downloads: [{ filename: `${stemOf(file)}-halftone.png`, blob, previewKind: 'img' }] };
    } finally { bitmap.close(); }
  }

  if (slug === 'image-color-blindness' || slug === 'color-blindness-simulator') {
    if (!file) throw new Error('Choose an image first.');
    const type = String(values.type || 'deuteranopia');
    const matrix = CB_MATRICES[type] ?? CB_MATRICES.deuteranopia;
    return pixelOutput(file, (data) => applyMatrix(data, matrix), `${stemOf(file)}-${type}.png`);
  }

  if (slug === 'emboss-image') {
    if (!file) throw new Error('Choose an image first.');
    return pixelOutput(file, (data, w, h) => convolve(data, w, h, [-2, -1, 0, -1, 1, 1, 0, 1, 2], 1, 128), `${stemOf(file)}-emboss.png`);
  }

  if (slug === 'edge-detection') {
    if (!file) throw new Error('Choose an image first.');
    return pixelOutput(file, (data, w, h) => {
      const gray = new Float32Array(w * h);
      for (let i = 0; i < w * h; i += 1) gray[i] = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
      const out = new Uint8ClampedArray(data);
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const at = (dx: number, dy: number) => gray[Math.min(h - 1, Math.max(0, y + dy)) * w + Math.min(w - 1, Math.max(0, x + dx))];
          const gx = -at(-1, -1) - 2 * at(-1, 0) - at(-1, 1) + at(1, -1) + 2 * at(1, 0) + at(1, 1);
          const gy = -at(-1, -1) - 2 * at(0, -1) - at(1, -1) + at(-1, 1) + 2 * at(0, 1) + at(1, 1);
          const mag = Math.min(255, Math.hypot(gx, gy));
          const o = (y * w + x) * 4;
          out[o] = mag;
          out[o + 1] = mag;
          out[o + 2] = mag;
          out[o + 3] = 255;
        }
      }
      data.set(out);
    }, `${stemOf(file)}-edges.png`);
  }

  if (slug === 'photo-to-sketch') {
    if (!file) throw new Error('Choose a photo first.');
    const bitmap = await createImageBitmap(file);
    try {
      const [canvas, ctx] = makeCanvas(bitmap.width, bitmap.height);
      const [, sctx] = makeCanvas(bitmap.width, bitmap.height);
      sctx.filter = 'grayscale(1) blur(2px) contrast(1.1)';
      sctx.drawImage(bitmap, 0, 0);
      ctx.filter = 'grayscale(1) contrast(1.05)';
      ctx.drawImage(bitmap, 0, 0);
      ctx.filter = 'none';
      const base = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const blurred = sctx.getImageData(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < base.data.length; i += 4) {
        const g = base.data[i];
        const b = blurred.data[i];
        const sketch = b >= 255 ? 255 : Math.round((255 * g) / Math.max(1, 255 - b) * (255 - b) / 255 + (g * b) / 255);
        const dodge = Math.min(255, Math.round((g * 255) / Math.max(1, 255 - (255 - b))));
        void sketch;
        const value = Math.min(255, dodge);
        base.data[i] = value;
        base.data[i + 1] = value;
        base.data[i + 2] = value;
      }
      ctx.putImageData(base, 0, 0);
      const blob = await toBlob(canvas);
      return { meta: 'Pencil-sketch render (grayscale color-dodge).', downloads: [{ filename: `${stemOf(file)}-sketch.png`, blob, previewKind: 'img' }] };
    } finally { bitmap.close(); }
  }

  if (slug === 'sharpen-image') {
    if (!file) throw new Error('Choose an image first.');
    const amount = Math.max(0, Math.min(3, num('amount', 1)));
    const center = 1 + 4 * amount;
    const kernel = [0, -amount, 0, -amount, center, -amount, 0, -amount, 0];
    return pixelOutput(file, (data, w, h) => convolve(data, w, h, kernel), `${stemOf(file)}-sharpened.png`);
  }

  if (slug === 'gamma-correction') {
    if (!file) throw new Error('Choose an image first.');
    const gamma = Math.max(0.1, Math.min(4, num('gamma', 1.4)));
    const lut = new Uint8ClampedArray(256);
    for (let i = 0; i < 256; i += 1) lut[i] = Math.round(255 * (i / 255) ** (1 / gamma));
    return pixelOutput(file, (data) => {
      for (let i = 0; i < data.length; i += 4) { data[i] = lut[data[i]]; data[i + 1] = lut[data[i + 1]]; data[i + 2] = lut[data[i + 2]]; }
    }, `${stemOf(file)}-gamma.png`);
  }

  if (slug === 'solarize-image') {
    if (!file) throw new Error('Choose an image first.');
    const threshold = Math.max(0, Math.min(255, Math.round(num('threshold', 128))));
    return pixelOutput(file, (data) => {
      for (let i = 0; i < data.length; i += 4) {
        for (let c = 0; c < 3; c += 1) if (data[i + c] >= threshold) data[i + c] = 255 - data[i + c];
      }
    }, `${stemOf(file)}-solarized.png`);
  }

  if (slug === 'film-grain') {
    if (!file) throw new Error('Choose an image first.');
    const amount = Math.max(2, Math.min(80, Math.round(num('amount', 18))));
    return pixelOutput(file, (data) => {
      for (let i = 0; i < data.length; i += 4) {
        const n = Math.random() * amount * 2 - amount;
        data[i] = Math.max(0, Math.min(255, data[i] + n));
        data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + n));
        data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + n));
      }
    }, `${stemOf(file)}-grain.png`);
  }

  if (slug === 'remove-white-background') {
    if (!file) throw new Error('Choose an image first.');
    const tolerance = Math.max(0, Math.min(120, Math.round(num('tolerance', 28))));
    return pixelOutput(file, (data) => {
      for (let i = 0; i < data.length; i += 4) {
        const whiteness = Math.min(data[i], data[i + 1], data[i + 2]);
        const excess = whiteness - (255 - tolerance);
        if (excess > 0) data[i + 3] = Math.max(0, Math.round(255 * (1 - excess / Math.max(1, tolerance))));
      }
    }, `${stemOf(file)}-transparent.png`);
  }

  if (slug === 'signature-extractor') {
    if (!file) throw new Error('Choose a photo of a signature on paper first.');
    const threshold = Math.max(0, Math.min(255, Math.round(num('threshold', 170))));
    return pixelOutput(file, (data) => {
      for (let i = 0; i < data.length; i += 4) {
        const lum = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
        const ink = Math.max(0, Math.min(1, (threshold - lum) / Math.max(1, threshold)));
        data[i + 3] = Math.round(255 * ink);
        if (ink >= 0.98) { data[i] = 0; data[i + 1] = 0; data[i + 2] = 0; }
      }
    }, `${stemOf(file)}-signature.png`);
  }

  if (slug === 'green-screen-remover') {
    if (!file) throw new Error('Choose a green/blue screen photo first.');
    const keyName = String(values.keyColor || 'green');
    const tolerance = Math.max(10, Math.min(200, Math.round(num('tolerance', 80))));
    const keyRgb: [number, number, number] = keyName === 'blue' ? [0, 60, 220] : keyName === 'magenta' ? [220, 0, 160] : [0, 200, 60];
    const custom = String(values.customColor || '').trim();
    const key: [number, number, number] = /^[0-9a-f]{6}$/i.test(custom.replace(/^#/, '')) ? hexToRgb(custom) : keyRgb;
    return pixelOutput(file, (data) => {
      for (let i = 0; i < data.length; i += 4) {
        const dist = Math.hypot(data[i] - key[0], data[i + 1] - key[1], data[i + 2] - key[2]);
        if (dist < tolerance) {
          data[i + 3] = Math.round(255 * Math.max(0, (dist - tolerance * 0.4) / Math.max(1, tolerance * 0.6)));
        }
      }
    }, `${stemOf(file)}-keyed.png`);
  }

  if (slug === 'add-caption') {
    if (!file) throw new Error('Choose an image first.');
    const caption = String(values.caption || '').trim();
    if (!caption) throw new Error('Enter a caption.');
    const position = String(values.position || 'bottom');
    const bitmap = await createImageBitmap(file);
    try {
      const barH = Math.round(bitmap.height * 0.14) + 24;
      const [canvas, ctx] = makeCanvas(bitmap.width, bitmap.height + barH);
      ctx.drawImage(bitmap, 0, position === 'top' ? barH : 0);
      ctx.fillStyle = '#111827';
      ctx.fillRect(0, position === 'top' ? 0 : bitmap.height, canvas.width, barH);
      ctx.fillStyle = '#ffffff';
      ctx.font = `500 ${Math.max(16, Math.round(barH * 0.36))}px Inter, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const barTop = position === 'top' ? 0 : bitmap.height;
      drawFittedLine(ctx, caption.slice(0, 90), canvas.width / 2, barTop + barH / 2, barTop, barTop + barH);
      const blob = await toBlob(canvas);
      return { meta: `Caption “${caption.slice(0, 40)}” added at the ${position}.`, downloads: [{ filename: `${stemOf(file)}-captioned.png`, blob, previewKind: 'img' }] };
    } finally { bitmap.close(); }
  }

  if (slug === 'add-text-to-image') {
    if (!file) throw new Error('Choose an image first.');
    const text = String(values.text || '').trim();
    if (!text) throw new Error('Enter text to place on the image.');
    const sizePct = Math.max(2, Math.min(30, num('size', 6)));
    const position = String(values.position || 'bottom-center');
    const color = String(values.color || '#ffffff');
    const outline = values.outline !== false;
    const bitmap = await createImageBitmap(file);
    try {
      const [canvas, ctx] = makeCanvas(bitmap.width, bitmap.height);
      ctx.drawImage(bitmap, 0, 0);
      const fontPx = Math.min(bitmap.height / 2, Math.max(12, Math.round((bitmap.height * sizePct) / 100)));
      const inset = Math.min(fontPx * 0.6, bitmap.width / 4);
      ctx.font = `700 ${fontPx}px Inter, sans-serif`;
      ctx.fillStyle = color;
      const positions: Record<string, [number, number, CanvasTextAlign]> = {
        'bottom-center': [bitmap.width / 2, bitmap.height - fontPx * 0.8, 'center'],
        'top-center': [bitmap.width / 2, fontPx * 1.1, 'center'],
        'bottom-left': [inset, bitmap.height - fontPx * 0.8, 'left'],
        'bottom-right': [bitmap.width - inset, bitmap.height - fontPx * 0.8, 'right'],
        center: [bitmap.width / 2, bitmap.height / 2, 'center'],
      };
      const [x, y, align] = positions[position] ?? positions['bottom-center'];
      ctx.textAlign = align;
      ctx.textBaseline = 'alphabetic';
      if (outline) {
        ctx.strokeStyle = 'rgba(0,0,0,0.65)';
        ctx.lineWidth = Math.max(2, fontPx / 12);
      }
      drawFittedLine(ctx, text, x, y, 0, bitmap.height, outline);
      const blob = await toBlob(canvas);
      return { meta: `Text placed (${position}).`, downloads: [{ filename: `${stemOf(file)}-text.png`, blob, previewKind: 'img' }] };
    } finally { bitmap.close(); }
  }

  if (slug === 'image-effects') {
    if (!file) throw new Error('Choose an image first.');
    const effect = String(values.effect || 'duotone');
    const colorA = String(values.color || '#2251ff');
    const colorB = String(values.color2 || '#f8fafc');
    if (effect === 'duotone') {
      const [r1, g1, b1] = hexToRgb(colorA);
      const [r2, g2, b2] = hexToRgb(colorB);
      return pixelOutput(file, (data) => {
        for (let i = 0; i < data.length; i += 4) {
          const lum = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255;
          data[i] = r2 + (r1 - r2) * lum;
          data[i + 1] = g2 + (g1 - g2) * lum;
          data[i + 2] = b2 + (b1 - b2) * lum;
        }
      }, `${stemOf(file)}-duotone.png`);
    }
    if (effect === 'posterize') {
      const levels = Math.max(2, Math.min(16, Math.round(num('levels', 4))));
      return pixelOutput(file, (data) => {
        for (let i = 0; i < data.length; i += 4) {
          for (let c = 0; c < 3; c += 1) data[i + c] = Math.round((Math.round((data[i + c] / 255) * (levels - 1)) / (levels - 1)) * 255);
        }
      }, `${stemOf(file)}-posterized.png`);
    }
    if (effect === 'threshold') {
      const threshold = Math.max(0, Math.min(255, Math.round(num('threshold', 128))));
      return pixelOutput(file, (data) => {
        for (let i = 0; i < data.length; i += 4) {
          const lum = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
          const v = lum >= threshold ? 255 : 0;
          data[i] = v; data[i + 1] = v; data[i + 2] = v;
        }
      }, `${stemOf(file)}-threshold.png`);
    }
    if (effect === 'emboss') return pixelOutput(file, (data, w, h) => convolve(data, w, h, [-2, -1, 0, -1, 1, 1, 0, 1, 2], 1, 128), `${stemOf(file)}-emboss.png`);
    if (effect === 'blur') {
      const amount = Math.max(1, Math.min(30, Math.round(num('amount', 6))));
      return singleOutput(file, (_canvas, ctx, bitmap) => { ctx.filter = `blur(${amount}px)`; ctx.drawImage(bitmap, 0, 0); ctx.filter = 'none'; }, `${stemOf(file)}-blurred.png`);
    }
    if (effect === 'vignette') {
      const strength = Math.max(0, Math.min(100, num('strength', 55))) / 100;
      return singleOutput(file, (canvas, ctx, bitmap) => {
        ctx.drawImage(bitmap, 0, 0);
        const grad = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, Math.min(canvas.width, canvas.height) * 0.35, canvas.width / 2, canvas.height / 2, Math.max(canvas.width, canvas.height) * 0.75);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, `rgba(0,0,0,${strength})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }, `${stemOf(file)}-vignette.png`);
    }
    if (effect === 'hue') {
      const deg = Math.round(num('degrees', 120));
      return singleOutput(file, (_canvas, ctx, bitmap) => { ctx.filter = `hue-rotate(${deg}deg)`; ctx.drawImage(bitmap, 0, 0); ctx.filter = 'none'; }, `${stemOf(file)}-hue.png`);
    }
    if (effect === 'grain') {
      const amount = Math.max(2, Math.min(80, Math.round(num('amount', 22))));
      return pixelOutput(file, (data) => {
        for (let i = 0; i < data.length; i += 4) {
          const n = Math.random() * amount * 2 - amount;
          data[i] = Math.max(0, Math.min(255, data[i] + n));
          data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + n));
          data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + n));
        }
      }, `${stemOf(file)}-grain.png`);
    }
    // sketch / edges fall back to dedicated single-purpose implementations below via delegation text
    return pixelOutput(file, (data, w, h) => {
      if (effect === 'solarize') {
        for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c += 1) if (data[i + c] >= 128) data[i + c] = 255 - data[i + c];
      } else if (effect === 'invert') {
        for (let i = 0; i < data.length; i += 4) { data[i] = 255 - data[i]; data[i + 1] = 255 - data[i + 1]; data[i + 2] = 255 - data[i + 2]; }
      } else {
        // grayscale default
        for (let i = 0; i < data.length; i += 4) {
          const lum = Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
          data[i] = lum; data[i + 1] = lum; data[i + 2] = lum;
        }
      }
      void w; void h;
    }, `${stemOf(file)}-${effect}.png`);
  }

  return null;
}
