// Probe for slug gif-frames (GIF Frames).
// Builds deterministic GIF89a files with a minimal hand encoder, decodes them with a
// verbatim replica of decodeGifFrames() from src/tools/suite/images-extras.ts (lines 164-289,
// TS types stripped), applies the gif-frames processor loop (lines 328-345: first 24 frames,
// canvas PNG per frame, stem-frame-NN.png naming), and verifies exact pixels with sharp.
// Also cross-checks full-frame decoding against sharp's animated GIF pages (sharp coalesces).
// Fixtures written to tests/fixtures/examples/gif-frames/ (test assets only, never served).
import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const FIX_DIR = fileURLToPath(new URL('../../tests/fixtures/examples/gif-frames/', import.meta.url));
await mkdir(FIX_DIR, { recursive: true });

// ---------- minimal GIF89a encoder (4-colour global palette, clear-code-per-pixel LZW) ----------
const PALETTE = [
  [0, 0, 0],        // 0 black
  [224, 49, 49],    // 1 red
  [26, 152, 80],    // 2 green
  [34, 81, 255],    // 3 blue
];

function lzwLiteralStream(indices) {
  // minCodeSize 2 -> clear=4, eoi=5, codes are 3 bits. Emit clear before every pixel so the
  // decoder's dictionary/code-size growth never engages; each code is read right after a reset.
  const bits = [];
  const push = (code) => { for (let i = 0; i < 3; i++) bits.push((code >> i) & 1); };
  for (const idx of indices) { push(4); push(idx); }
  push(5);
  const bytes = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8 && i + j < bits.length; j++) b |= bits[i + j] << j;
    bytes.push(b);
  }
  return bytes;
}

function subBlocks(bytes) {
  const out = [];
  for (let i = 0; i < bytes.length; i += 255) {
    const chunk = bytes.slice(i, i + 255);
    out.push(chunk.length, ...chunk);
  }
  out.push(0);
  return out;
}

function encodeGif({ width, height, frames }) {
  // frames: { indices: Uint8Array (fw*fh), left, top, fw, fh, disposal, transparentIndex(-1 off), delayCs, interlaced, rowOrder? }
  const out = [];
  const push16 = (v) => out.push(v & 0xff, (v >> 8) & 0xff);
  out.push(...new TextEncoder().encode('GIF89a'));
  push16(width); push16(height);
  out.push(0xf1, 0, 0); // GCT flag, 8-bit colour res, GCT size 4; bg 0; aspect 0
  for (const [r, g, b] of PALETTE) out.push(r, g, b);
  for (const f of frames) {
    const packed = ((f.disposal & 7) << 2) | (f.transparentIndex >= 0 ? 1 : 0);
    out.push(0x21, 0xf9, 4, packed, f.delayCs & 0xff, (f.delayCs >> 8) & 0xff, f.transparentIndex >= 0 ? f.transparentIndex : 0, 0);
    out.push(0x2c);
    push16(f.left); push16(f.top); push16(f.fw); push16(f.fh);
    out.push(f.interlaced ? 0x40 : 0x00);
    out.push(2); // LZW minimum code size
    out.push(...subBlocks(lzwLiteralStream(f.indices)));
  }
  out.push(0x3b);
  return Buffer.from(out);
}

const full = (width, height, fn, extra = {}) => {
  const indices = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) indices[y * width + x] = fn(x, y);
  return { indices, left: 0, top: 0, fw: width, fh: height, disposal: 1, transparentIndex: -1, delayCs: 10, interlaced: false, ...extra };
};

// ---------- verbatim replica of decodeGifFrames() from images-extras.ts ----------
function decodeGifFrames(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (o) => view.getUint16(o, true);
  if (bytes.length < 13 || new TextDecoder().decode(bytes.subarray(0, 6)).slice(0, 3) !== 'GIF') throw new Error('Choose a GIF file.');
  const width = u16(6);
  const height = u16(8);
  const packed = bytes[10];
  let pos = 13;
  let gct = null;
  if (packed & 0x80) {
    const n = 3 * 2 ** ((packed & 0x07) + 1);
    gct = bytes.subarray(pos, pos + n);
    pos += n;
  }
  const frames = [];
  const skipSubBlocks = () => {
    while (pos < bytes.length) {
      const size = bytes[pos];
      pos += 1;
      if (size === 0) break;
      pos += size;
    }
  };
  const readSubBlocks = () => {
    const chunks = [];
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
    const clearCode = 1 << minCodeSize;
    const eoiCode = clearCode + 1;
    let codeSize = minCodeSize + 1;
    let nextCode = eoiCode + 1;
    let dict = [];
    const reset = () => {
      dict = Array.from({ length: clearCode }, (_, i) => new Uint8Array([i]));
      dict.push(new Uint8Array(), new Uint8Array());
      codeSize = minCodeSize + 1;
      nextCode = eoiCode + 1;
    };
    reset();
    const pixels = new Uint8Array(width * height);
    let pixelCount = 0;
    let bitPos = 0;
    const readCode = () => {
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
    let prev = null;
    for (;;) {
      const code = readCode();
      if (code === eoiCode) break;
      if (code === clearCode) { reset(); prev = null; continue; }
      let entry;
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

// ---------- processor loop replica (gif-frames branch) ----------
const stemOf = (name) => name.replace(/\.[^.]+$/, '') || 'image';
function processorPlan(bytes, filename) {
  const { width, height, frames } = decodeGifFrames(bytes);
  const downloads = [];
  for (let i = 0; i < Math.min(frames.length, 24); i += 1) {
    downloads.push({ filename: `${stemOf(filename)}-frame-${String(i + 1).padStart(2, '0')}.png`, frame: frames[i] });
  }
  return { width, height, totalFrames: frames.length, downloads, meta: `Extracted ${downloads.length} of ${frames.length} frame(s) at ${width}×${height} as PNGs.` };
}

async function framePngBytes(width, height, rgba) {
  return sharp(Buffer.from(rgba), { raw: { width, height, channels: 4 } }).png().toBuffer();
}
async function pixelOf(png, x, y) {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * 4;
  return [...data.subarray(o, o + 4)];
}
const px = (rgba, w, x, y) => [...rgba.subarray((y * w + x) * 4, (y * w + x) * 4 + 4)];

// ---------- fixtures ----------
const threeFrame = encodeGif({
  width: 64, height: 32,
  frames: [
    full(64, 32, (x) => (x < 32 ? 1 : 0)),
    full(64, 32, (_x, y) => (y < 16 ? 2 : 0)),
    full(64, 32, (x, y) => (x >= 32 && y >= 16 ? 3 : 0)),
  ],
});
// Partial-frame case: frame 1 full red with disposal 2; frame 2 is a 32x16 green patch at
// (32,16) with disposal 2 and transparency flag (index 0). A compositing reader displays
// frame 2 as transparent canvas + green bottom-right quadrant (disposal 2 of frame 1 clears
// the full red rect to background first). The replicated decoder ignores offset/disposal/
// transparency entirely.
const partialFrame = encodeGif({
  width: 64, height: 32,
  frames: [
    full(64, 32, () => 1, { disposal: 2 }),
    { indices: new Uint8Array(32 * 16).fill(2), left: 32, top: 16, fw: 32, fh: 16, disposal: 2, transparentIndex: 0, delayCs: 10, interlaced: false },
  ],
});
const staticGif = encodeGif({
  width: 48, height: 24,
  frames: [full(48, 24, (x) => (x < 24 ? 3 : 0))],
});
// 26 tiny frames for the 24-export cap (probe only).
const manyFrames = encodeGif({
  width: 16, height: 8,
  frames: Array.from({ length: 26 }, (_, i) => full(16, 8, () => i % 4)),
});
// Transparency-only case (probe only): GCE transparent index 0, left half uses index 0.
const transparentGif = encodeGif({
  width: 16, height: 8,
  frames: [full(16, 8, (x) => (x < 8 ? 0 : 1), { transparentIndex: 0 })],
});
// Interlaced case (probe only): 16x16, row r is solid colour (r % 4); stored in GIF four-pass
// order (rows 0,8,1,9,...) with interlace bit set. Decoder reads sequentially -> scrambled.
{
  var interlacedGif;
  const W = 16, H = 16;
  const rowsPass = [];
  for (let start = 0, step = 8; start < 4; start++, step /= 2) {
    for (let y = start; y < H; y += step) rowsPass.push(y);
  }
  const indices = new Uint8Array(W * H);
  rowsPass.forEach((y, rowIdx) => { for (let x = 0; x < W; x++) indices[rowIdx * W + x] = y % 4; });
  interlacedGif = encodeGif({ width: W, height: H, frames: [{ indices, left: 0, top: 0, fw: W, fh: H, disposal: 1, transparentIndex: -1, delayCs: 10, interlaced: true }] });
}

await writeFile(new URL('three-frame.gif', `file://${FIX_DIR}`), threeFrame);
await writeFile(new URL('partial-frame.gif', `file://${FIX_DIR}`), partialFrame);
await writeFile(new URL('static.gif', `file://${FIX_DIR}`), staticGif);

const report = {};
for (const [name, bytes, file] of [
  ['three-frame.gif', threeFrame, 'three-frame.gif'],
  ['partial-frame.gif', partialFrame, 'partial-frame.gif'],
  ['static.gif', staticGif, 'static.gif'],
]) {
  const plan = processorPlan(bytes, file);
  const pngs = [];
  for (const d of plan.downloads) pngs.push(await framePngBytes(plan.width, plan.height, d.frame));
  report[name] = {
    gifBytes: bytes.length,
    meta: plan.meta,
    downloads: plan.downloads.map((d, i) => ({ filename: d.filename, pngBytes: pngs[i].length })),
  };
}

const three = processorPlan(threeFrame, 'three-frame.gif');
report['three-frame pixels'] = {
  f1: { at_8_16: px(three.downloads[0].frame, 64, 8, 16), at_48_16: px(three.downloads[0].frame, 64, 48, 16) },
  f2: { at_8_8: px(three.downloads[1].frame, 64, 8, 8), at_8_24: px(three.downloads[1].frame, 64, 8, 24), at_48_8: px(three.downloads[1].frame, 64, 48, 8) },
  f3: { at_48_24: px(three.downloads[2].frame, 64, 48, 24), at_8_8: px(three.downloads[2].frame, 64, 8, 8), at_48_8: px(three.downloads[2].frame, 64, 48, 8) },
};
// PNG round-trip check for frame 1 (sharp encode of the same RGBA the canvas would putImageData).
report['three-frame f1 png roundtrip'] = {
  meta: await sharp(await framePngBytes(64, 32, three.downloads[0].frame)).metadata().then((m) => ({ format: m.format, width: m.width, height: m.height })),
  at_8_16: await pixelOf(await framePngBytes(64, 32, three.downloads[0].frame), 8, 16),
  at_48_16: await pixelOf(await framePngBytes(64, 32, three.downloads[0].frame), 48, 16),
};

const partial = processorPlan(partialFrame, 'partial-frame.gif');
report['partial-frame code output'] = {
  meta: partial.meta,
  f2_at_0_0: px(partial.downloads[1].frame, 64, 0, 0),
  f2_at_63_7: px(partial.downloads[1].frame, 64, 63, 7),
  f2_at_0_8: px(partial.downloads[1].frame, 64, 0, 8),
  f2_at_48_24: px(partial.downloads[1].frame, 64, 48, 24),
  greenPixelCount: partial.downloads[1].frame.filter((_, i) => i % 4 === 1).length && (() => { let n = 0; const f = partial.downloads[1].frame; for (let i = 0; i < f.length; i += 4) if (f[i] === 26 && f[i + 1] === 152) n++; return n; })(),
};
report['partial-frame sharp (coalesced pages)'] = await (async () => {
  const { data, info } = await sharp(partialFrame, { animated: true }).raw().toBuffer({ resolveWithObject: true });
  const pageH = info.height / info.pages;
  const at = (page, x, y) => { const o = ((page * pageH + y) * info.width + x) * info.channels; return [...data.subarray(o, o + info.channels)]; };
  return { pages: info.pages, pageHeight: pageH, page2_at_48_24: at(1, 48, 24), page2_at_0_0: at(1, 0, 0), page2_at_8_16: at(1, 8, 16) };
})();

const statik = processorPlan(staticGif, 'static.gif');
report['static.gif'] = { meta: statik.meta, at_8_12: px(statik.downloads[0].frame, 48, 8, 12), at_40_12: px(statik.downloads[0].frame, 48, 40, 12) };

const many = processorPlan(manyFrames, 'anim.gif');
report['26 frames'] = { meta: many.meta, exported: many.downloads.length, first: many.downloads[0].filename, last: many.downloads.at(-1).filename };

const transp = processorPlan(transparentGif, 't.gif');
report['transparent-index frame (code output)'] = { at_2_4: px(transp.downloads[0].frame, 16, 2, 4), at_12_4: px(transp.downloads[0].frame, 16, 12, 4) };

const inter = processorPlan(interlacedGif, 'i.gif');
report['interlaced frame (code output rows 0..3, x=0)'] = [0, 1, 2, 3].map((y) => px(inter.downloads[0].frame, 16, 0, y));

// Error cases verbatim from the replicated decoder.
const errors = {};
for (const [label, bytes] of [
  ['bad bytes', Buffer.from('not a gif')],
  ['empty frames (header+trailer)', encodeGif({ width: 8, height: 8, frames: [] })],
]) {
  try { decodeGifFrames(bytes); errors[label] = '(no error)'; } catch (e) { errors[label] = e.message; }
}
report.errors = errors;

console.log(JSON.stringify(report, null, 2));
