import { processImagesExtras } from './images-extras';
import { createZipArchive } from '../zip';
import type { WorkbenchOutput, WorkbenchSuiteProcessor } from '../types';

const MAX_PIXELS = 40_000_000;

function toBlob(canvas: HTMLCanvasElement, mime = 'image/png', quality = 0.92): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not encode image.'))), mime, quality);
  });
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  if (width * height > MAX_PIXELS) throw new Error('Image dimensions exceed the 40-megapixel browser canvas limit.');
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable.');
  return [canvas, ctx];
}

export function encodeGif89a(frames: Uint8ClampedArray[], width: number, height: number, delayCs = 50): Uint8Array<ArrayBuffer> {
  const bytes: number[] = [];
  const str = (s: string) => { for (let i = 0; i < s.length; i += 1) bytes.push(s.charCodeAt(i)); };
  const u16 = (v: number) => bytes.push(v & 0xff, (v >> 8) & 0xff);

  str('GIF89a');
  u16(width);
  u16(height);
  bytes.push(0xf7, 0, 0); // 256 global colors

  // 216 web-safe RGB palette + 40 grayscale ramp entries = 256 colors
  for (let r = 0; r < 6; r += 1) {
    for (let g = 0; g < 6; g += 1) {
      for (let b = 0; b < 6; b += 1) bytes.push(r * 51, g * 51, b * 51);
    }
  }
  for (let i = 0; i < 40; i += 1) {
    const v = Math.round((i / 39) * 255);
    bytes.push(v, v, v);
  }

  // Netscape 2.0 infinite loop extension
  bytes.push(0x21, 0xff, 11);
  str('NETSCAPE2.0');
  bytes.push(3, 1, 0, 0, 0);

  const quantize = (r: number, g: number, b: number) =>
    Math.round((r / 255) * 5) * 36 + Math.round((g / 255) * 5) * 6 + Math.round((b / 255) * 5);

  const encodeLzw = (indices: Uint8Array) => {
    const minCode = 8;
    const clearCode = 1 << minCode;
    const endCode = clearCode + 1;
    let codeSize = minCode + 1;
    let nextCode = endCode + 1;
    let dict = new Map<string, number>();
    const resetDict = () => {
      dict = new Map();
      codeSize = minCode + 1;
      nextCode = endCode + 1;
    };

    const out: number[] = [];
    let bitBuf = 0;
    let bitCount = 0;
    const writeBits = (code: number, size: number) => {
      bitBuf |= code << bitCount;
      bitCount += size;
      while (bitCount >= 8) {
        out.push(bitBuf & 0xff);
        bitBuf >>= 8;
        bitCount -= 8;
      }
    };

    writeBits(clearCode, codeSize);
    let prefix = String(indices[0] ?? 0);
    for (let i = 1; i < indices.length; i += 1) {
      const k = String(indices[i]);
      const combined = `${prefix},${k}`;
      if (dict.has(combined)) {
        prefix = combined;
      } else {
        writeBits(prefix.includes(',') ? dict.get(prefix)! : Number(prefix), codeSize);
        if (nextCode < 4096) {
          dict.set(combined, nextCode);
          nextCode += 1;
          if (nextCode > 1 << codeSize && codeSize < 12) codeSize += 1;
        } else {
          writeBits(clearCode, codeSize);
          resetDict();
        }
        prefix = k;
      }
    }
    writeBits(prefix.includes(',') ? dict.get(prefix)! : Number(prefix), codeSize);
    writeBits(endCode, codeSize);
    if (bitCount > 0) out.push(bitBuf & 0xff);
    return out;
  };

  for (const rgba of frames) {
    bytes.push(0x21, 0xf9, 4, 0);
    u16(delayCs);
    bytes.push(0, 0);
    bytes.push(0x2c);
    u16(0); u16(0); u16(width); u16(height);
    bytes.push(0, 8);

    const indices = new Uint8Array(width * height);
    for (let p = 0; p < indices.length; p += 1) {
      indices[p] = quantize(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2]);
    }
    const lzw = encodeLzw(indices);
    for (let i = 0; i < lzw.length; i += 255) {
      const chunk = lzw.slice(i, i + 255);
      bytes.push(chunk.length, ...chunk);
    }
    bytes.push(0);
  }
  bytes.push(0x3b);
  return new Uint8Array(bytes);
}

function parseHexRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [34, 81, 255];
  return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)];
}

export const processImagesWorkbenchSuite: WorkbenchSuiteProcessor = async (slug, values, files): Promise<WorkbenchOutput> => {
  const extra = await processImagesExtras(slug, values, files);
  if (extra) return extra;
  const num = (k: string, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };

  if (slug === 'placeholder-image') {
    const width = Math.max(16, Math.min(4096, Math.round(num('width', 800))));
    const height = Math.max(16, Math.min(4096, Math.round(num('height', 450))));
    const bg = String(values.background || '#e4e9f2');
    const fg = String(values.foreground || '#051c2c');
    const label = String(values.label || `${width} × ${height}`);
    const [canvas, ctx] = makeCanvas(width, height);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = fg;
    ctx.globalAlpha = 0.2;
    ctx.lineWidth = 4;
    ctx.strokeRect(12, 12, width - 24, height - 24);
    ctx.globalAlpha = 1;
    ctx.fillStyle = fg;
    ctx.font = `600 ${Math.max(16, Math.min(72, Math.round(Math.min(width, height) * 0.12)))}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, width / 2, height / 2);
    const blob = await toBlob(canvas, 'image/png');
    return {
      meta: `Generated ${width} × ${height} PNG placeholder.`,
      downloads: [{ filename: `placeholder-${width}x${height}.png`, blob, previewKind: 'img' }],
    };
  }

  if (slug === 'noise-texture-generator') {
    const size = Math.max(64, Math.min(2048, Math.round(num('size', 400))));
    const intensity = Math.max(4, Math.min(128, Math.round(num('intensity', 32))));
    const baseHex = String(values.baseColor || '#f7f7f7');
    const [br, bg, bb] = parseHexRgb(baseHex);
    const [canvas, ctx] = makeCanvas(size, size);
    const img = ctx.createImageData(size, size);
    for (let i = 0; i < img.data.length; i += 4) {
      const delta = Math.round((Math.random() - 0.5) * 2 * intensity);
      img.data[i] = Math.max(0, Math.min(255, br + delta));
      img.data[i + 1] = Math.max(0, Math.min(255, bg + delta));
      img.data[i + 2] = Math.max(0, Math.min(255, bb + delta));
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const blob = await toBlob(canvas, 'image/png');
    return {
      meta: `Generated ${size} × ${size} seamless film-grain noise PNG.`,
      downloads: [{ filename: `noise-${size}px.png`, blob, previewKind: 'img' }],
    };
  }

  if (slug === 'gif-maker') {
    if (!files.length) throw new Error('Choose 2 or more images to animate into a GIF.');
    const width = Math.max(64, Math.min(640, Math.round(num('width', 360))));
    const delayCs = Math.max(5, Math.min(300, Math.round(num('delayMs', 400) / 10)));
    const bitmaps = await Promise.all(files.slice(0, 24).map((f) => createImageBitmap(f)));
    try {
      const ratio = bitmaps[0].height / Math.max(1, bitmaps[0].width);
      const height = Math.max(32, Math.min(640, Math.round(width * ratio)));
      const [, ctx] = makeCanvas(width, height);
      const frames: Uint8ClampedArray[] = [];
      for (const bmp of bitmaps) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(bmp, 0, 0, width, height);
        frames.push(ctx.getImageData(0, 0, width, height).data);
      }
      const gif = encodeGif89a(frames, width, height, delayCs);
      const blob = new Blob([gif], { type: 'image/gif' });
      return {
        meta: `Encoded ${frames.length}-frame GIF89a (${width} × ${height}, ${(blob.size / 1024).toFixed(1)} KB).`,
        downloads: [{ filename: 'animated.gif', blob, previewKind: 'img' }],
      };
    } finally {
      bitmaps.forEach((b) => b.close());
    }
  }

  if (slug === 'image-combine') {
    if (files.length < 2) throw new Error('Choose 2 or more images to join together.');
    const direction = String(values.direction || 'vertical');
    const gap = Math.max(0, Math.min(120, Math.round(num('gap', 0))));
    const bitmaps = await Promise.all(files.slice(0, 12).map((f) => createImageBitmap(f)));
    try {
      const w = direction === 'horizontal'
        ? bitmaps.reduce((s, b) => s + b.width, 0) + gap * (bitmaps.length - 1)
        : Math.max(...bitmaps.map((b) => b.width));
      const h = direction === 'horizontal'
        ? Math.max(...bitmaps.map((b) => b.height))
        : bitmaps.reduce((s, b) => s + b.height, 0) + gap * (bitmaps.length - 1);
      const [canvas, ctx] = makeCanvas(w, h);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      let cursor = 0;
      for (const bmp of bitmaps) {
        if (direction === 'horizontal') {
          ctx.drawImage(bmp, cursor, 0);
          cursor += bmp.width + gap;
        } else {
          ctx.drawImage(bmp, 0, cursor);
          cursor += bmp.height + gap;
        }
      }
      const blob = await toBlob(canvas, 'image/png');
      return {
        meta: `Joined ${bitmaps.length} images (${w} × ${h} px).`,
        downloads: [{ filename: 'combined.png', blob, previewKind: 'img' }],
      };
    } finally {
      bitmaps.forEach((b) => b.close());
    }
  }

  const file = files[0];
  if (!file) throw new Error('Choose an image file first.');

  if (slug === 'image-to-base64') {
    const buf = new Uint8Array(await file.arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 32768) {
      bin += String.fromCharCode(...buf.subarray(i, i + 32768));
    }
    const mime = file.type || 'image/png';
    const dataUri = `data:${mime};base64,${btoa(bin)}`;
    return {
      meta: `${file.name} → ${dataUri.length.toLocaleString()} chars`,
      text: `${dataUri}\n\n<!-- HTML -->\n<img src="${dataUri}" alt="${file.name}" />`,
    };
  }

  const bitmap = await createImageBitmap(file);
  try {
    const stem = file.name.replace(/\.[^.]+$/, '') || 'image';

    if (slug === 'image-pixelate') {
      const block = Math.max(2, Math.min(80, Math.round(num('blockSize', 14))));
      const [canvas, ctx] = makeCanvas(bitmap.width, bitmap.height);
      const sw = Math.max(1, Math.round(bitmap.width / block));
      const sh = Math.max(1, Math.round(bitmap.height / block));
      const [small, sctx] = makeCanvas(sw, sh);
      sctx.drawImage(bitmap, 0, 0, sw, sh);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(small, 0, 0, sw, sh, 0, 0, bitmap.width, bitmap.height);
      const blob = await toBlob(canvas, 'image/png');
      return {
        meta: `Pixelated with ${block}px mosaic blocks.`,
        downloads: [{ filename: `${stem}-pixelated.png`, blob, previewKind: 'img' }],
      };
    }

    if (slug === 'grayscale-image' || slug === 'sepia-filter' || slug === 'invert-image' || slug === 'blur-image') {
      const [canvas, ctx] = makeCanvas(bitmap.width, bitmap.height);
      const radius = Math.max(1, Math.min(40, Math.round(num('radius', 8))));
      ctx.filter = slug === 'grayscale-image'
        ? 'grayscale(100%)'
        : slug === 'sepia-filter'
          ? 'sepia(100%)'
          : slug === 'invert-image'
            ? 'invert(100%)'
            : `blur(${radius}px)`;
      ctx.drawImage(bitmap, 0, 0);
      const blob = await toBlob(canvas, 'image/png');
      return {
        meta: `Applied ${slug.replace('-image', '').replace('-filter', '')} filter.`,
        downloads: [{ filename: `${stem}-${slug}.png`, blob, previewKind: 'img' }],
      };
    }

    if (slug === 'duotone-generator' || slug === 'posterize-image' || slug === 'threshold-image') {
      const [canvas, ctx] = makeCanvas(bitmap.width, bitmap.height);
      ctx.drawImage(bitmap, 0, 0);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = img.data;
      if (slug === 'duotone-generator') {
        const [r1, g1, b1] = parseHexRgb(String(values.darkColor || '#051c2c'));
        const [r2, g2, b2] = parseHexRgb(String(values.lightColor || '#00a9f4'));
        for (let i = 0; i < d.length; i += 4) {
          const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
          d[i] = Math.round(r1 + (r2 - r1) * lum);
          d[i + 1] = Math.round(g1 + (g2 - g1) * lum);
          d[i + 2] = Math.round(b1 + (b2 - b1) * lum);
        }
      } else if (slug === 'posterize-image') {
        const levels = Math.max(2, Math.min(16, Math.round(num('levels', 4))));
        const step = 255 / (levels - 1);
        for (let i = 0; i < d.length; i += 4) {
          d[i] = Math.round(Math.round(d[i] / step) * step);
          d[i + 1] = Math.round(Math.round(d[i + 1] / step) * step);
          d[i + 2] = Math.round(Math.round(d[i + 2] / step) * step);
        }
      } else {
        const cutoff = Math.max(0, Math.min(255, Math.round(num('threshold', 128))));
        for (let i = 0; i < d.length; i += 4) {
          const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] >= cutoff ? 255 : 0;
          d[i] = v; d[i + 1] = v; d[i + 2] = v;
        }
      }
      ctx.putImageData(img, 0, 0);
      const blob = await toBlob(canvas, 'image/png');
      return {
        meta: `Processed ${canvas.width} × ${canvas.height} image.`,
        downloads: [{ filename: `${stem}-${slug}.png`, blob, previewKind: 'img' }],
      };
    }

    if (slug === 'vignette-effect') {
      const strength = Math.max(0.1, Math.min(1, num('strength', 0.65)));
      const [canvas, ctx] = makeCanvas(bitmap.width, bitmap.height);
      ctx.drawImage(bitmap, 0, 0);
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      const r = Math.hypot(cx, cy);
      const grad = ctx.createRadialGradient(cx, cy, r * 0.3, cx, cy, r);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, `rgba(0,0,0,${strength})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const blob = await toBlob(canvas, 'image/png');
      return {
        meta: `Applied radial vignette (${Math.round(strength * 100)}% strength).`,
        downloads: [{ filename: `${stem}-vignette.png`, blob, previewKind: 'img' }],
      };
    }

    if (slug === 'rounded-corners' || slug === 'circle-crop') {
      const side = slug === 'circle-crop' ? Math.min(bitmap.width, bitmap.height) : bitmap.width;
      const h = slug === 'circle-crop' ? side : bitmap.height;
      const [canvas, ctx] = makeCanvas(side, h);
      const radius = slug === 'circle-crop' ? side / 2 : Math.max(0, Math.min(Math.min(side, h) / 2, Math.round(num('radius', 32))));
      ctx.beginPath();
      ctx.roundRect(0, 0, side, h, radius);
      ctx.clip();
      const sx = slug === 'circle-crop' ? (bitmap.width - side) / 2 : 0;
      const sy = slug === 'circle-crop' ? (bitmap.height - side) / 2 : 0;
      ctx.drawImage(bitmap, sx, sy, side, h, 0, 0, side, h);
      const blob = await toBlob(canvas, 'image/png');
      return {
        meta: `Exported transparent PNG (${side} × ${h} px).`,
        downloads: [{ filename: `${stem}-${slug}.png`, blob, previewKind: 'img' }],
      };
    }

    if (slug === 'image-border') {
      const size = Math.max(2, Math.min(200, Math.round(num('borderWidth', 24))));
      const color = String(values.color || '#ffffff');
      const [canvas, ctx] = makeCanvas(bitmap.width + size * 2, bitmap.height + size * 2);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, size, size);
      const blob = await toBlob(canvas, 'image/png');
      return {
        meta: `Added ${size}px border (${canvas.width} × ${canvas.height} px).`,
        downloads: [{ filename: `${stem}-bordered.png`, blob, previewKind: 'img' }],
      };
    }

    if (slug === 'image-split') {
      const rows = Math.max(1, Math.min(6, Math.round(num('rows', 2))));
      const cols = Math.max(1, Math.min(6, Math.round(num('cols', 2))));
      const tileW = Math.floor(bitmap.width / cols);
      const tileH = Math.floor(bitmap.height / rows);
      if (tileW < 1 || tileH < 1) throw new Error('Image is too small for the requested grid.');
      const zipEntries: { filename: string; data: Uint8Array<ArrayBuffer> }[] = [];
      let previewBlob: Blob | null = null;
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const [tile, tctx] = makeCanvas(tileW, tileH);
          tctx.drawImage(bitmap, c * tileW, r * tileH, tileW, tileH, 0, 0, tileW, tileH);
          const blob = await toBlob(tile, 'image/png');
          if (!previewBlob) previewBlob = blob;
          zipEntries.push({
            filename: `tile-r${r + 1}-c${c + 1}.png`,
            data: new Uint8Array(await blob.arrayBuffer()),
          });
        }
      }
      const zipBlob = createZipArchive(zipEntries);
      return {
        meta: `Sliced into ${rows * cols} tiles (${tileW} × ${tileH} px each).`,
        downloads: [
          { filename: `${stem}-tiles.zip`, blob: zipBlob },
          ...(previewBlob ? [{ filename: 'tile-r1-c1.png', blob: previewBlob, previewKind: 'img' as const }] : []),
        ],
      };
    }

    if (slug === 'color-extractor') {
      const [, ctx] = makeCanvas(64, 64);
      ctx.drawImage(bitmap, 0, 0, 64, 64);
      const data = ctx.getImageData(0, 0, 64, 64).data;
      const buckets = new Map<string, number>();
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue;
        const r = Math.min(255, Math.round(data[i] / 32) * 32);
        const g = Math.min(255, Math.round(data[i + 1] / 32) * 32);
        const b = Math.min(255, Math.round(data[i + 2] / 32) * 32);
        const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
        buckets.set(hex, (buckets.get(hex) ?? 0) + 1);
      }
      const top = [...buckets.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
      const total = top.reduce((s, [, c]) => s + c, 0) || 1;
      return {
        meta: `Top ${top.length} quantized colors from ${file.name}`,
        swatchStyle: {
          background: `linear-gradient(90deg, ${top.map(([hex], i) => `${hex} ${Math.round((i / top.length) * 100)}%, ${hex} ${Math.round(((i + 1) / top.length) * 100)}%`).join(', ')})`,
          height: '56px',
        },
        rows: [['HEX', 'Share'], ...top.map(([hex, count]) => [hex, `${((count / total) * 100).toFixed(1)}%`])],
        text: top.map(([hex]) => hex).join('\n'),
      };
    }

    if (slug === 'image-to-ascii') {
      const cols = Math.max(24, Math.min(140, Math.round(num('width', 72))));
      const rows = Math.max(10, Math.round((bitmap.height / bitmap.width) * cols * 0.5));
      const [, ctx] = makeCanvas(cols, rows);
      ctx.drawImage(bitmap, 0, 0, cols, rows);
      const d = ctx.getImageData(0, 0, cols, rows).data;
      const ramp = '@%#*+=-:. ';
      const lines: string[] = [];
      for (let y = 0; y < rows; y += 1) {
        let line = '';
        for (let x = 0; x < cols; x += 1) {
          const i = (y * cols + x) * 4;
          const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
          line += ramp[Math.min(ramp.length - 1, Math.floor(lum * (ramp.length - 1)))];
        }
        lines.push(line);
      }
      return { meta: `${cols} × ${rows} ASCII character grid`, text: lines.join('\n'), format: 'code' };
    }

    if (slug === 'browser-mockup' || slug === 'phone-mockup') {
      const pad = slug === 'browser-mockup' ? 48 : 36;
      const topBar = slug === 'browser-mockup' ? 42 : 48;
      const bottomBar = slug === 'browser-mockup' ? 0 : 48;
      const w = bitmap.width + pad * 2;
      const h = bitmap.height + pad * 2 + topBar + bottomBar;
      const [canvas, ctx] = makeCanvas(w, h);
      ctx.fillStyle = String(values.background || '#f1f3fd');
      ctx.fillRect(0, 0, w, h);

      const frameX = pad;
      const frameY = pad;
      const frameW = bitmap.width;
      const frameH = bitmap.height + topBar + bottomBar;
      ctx.fillStyle = '#051c2c';
      ctx.beginPath();
      ctx.roundRect(frameX - 6, frameY - 6, frameW + 12, frameH + 12, slug === 'phone-mockup' ? 32 : 10);
      ctx.fill();

      ctx.fillStyle = '#1b2b3a';
      ctx.fillRect(frameX, frameY, frameW, topBar);
      if (slug === 'browser-mockup') {
        ['#ff5f56', '#ffbd2e', '#27c93f'].forEach((c, idx) => {
          ctx.fillStyle = c;
          ctx.beginPath();
          ctx.arc(frameX + 20 + idx * 18, frameY + topBar / 2, 6, 0, Math.PI * 2);
          ctx.fill();
        });
      } else {
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.roundRect(frameX + frameW / 2 - 36, frameY + 18, 72, 10, 5);
        ctx.fill();
      }
      ctx.drawImage(bitmap, frameX, frameY + topBar);
      const blob = await toBlob(canvas, 'image/png');
      return {
        meta: `Framed screenshot inside ${slug === 'phone-mockup' ? 'phone' : 'browser'} mockup.`,
        downloads: [{ filename: `${stem}-${slug}.png`, blob, previewKind: 'img' }],
      };
    }

    if (slug === 'meme-generator') {
      const topText = String(values.topText || '').toUpperCase();
      const bottomText = String(values.bottomText || '').toUpperCase();
      const [canvas, ctx] = makeCanvas(bitmap.width, bitmap.height);
      ctx.drawImage(bitmap, 0, 0);
      const fontSize = Math.max(20, Math.round(bitmap.width * 0.085));
      ctx.font = `900 ${fontSize}px Impact, "Arial Black", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = Math.max(3, Math.round(fontSize * 0.12));
      ctx.strokeStyle = '#000000';
      ctx.fillStyle = '#ffffff';
      if (topText) {
        ctx.textBaseline = 'top';
        ctx.strokeText(topText, canvas.width / 2, 16, canvas.width - 32);
        ctx.fillText(topText, canvas.width / 2, 16, canvas.width - 32);
      }
      if (bottomText) {
        ctx.textBaseline = 'bottom';
        ctx.strokeText(bottomText, canvas.width / 2, canvas.height - 16, canvas.width - 32);
        ctx.fillText(bottomText, canvas.width / 2, canvas.height - 16, canvas.width - 32);
      }
      const blob = await toBlob(canvas, 'image/png');
      return {
        meta: 'Rendered meme caption overlay.',
        downloads: [{ filename: `${stem}-meme.png`, blob, previewKind: 'img' }],
      };
    }

    throw new Error(`Unknown images workbench tool: ${slug}`);
  } finally {
    bitmap.close();
  }
};
