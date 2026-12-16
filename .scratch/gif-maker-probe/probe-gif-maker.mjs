// Probe for gif-maker (images suite, src/tools/suite/images-workbench-suite.ts:189-214).
// Equivalence: encodeGif89a is extracted verbatim from
// src/tools/suite/images-workbench-suite.ts (export function encodeGif89a ...)
// at runtime and written to encode.ts, so the encoder logic is the production
// function byte-for-byte, not a retype. gif-maker-media imports this same
// encoder; the processors differ in clamps/error text (verified in source).
// Clamps below replicate images-workbench-suite.ts:191-192 for gif-maker:
//   width   = clamp 64..640, fallback 360
//   delayCs = clamp 5..300 cs, round(delayMs/10), fallback 400ms
// Frames are opaque 200x100 RGBA fed at target size, equivalent to canvas
// getImageData after drawImage at width x height (lines 199-203); the white
// fill (200-201) is fully covered by opaque frames.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = fileURLToPath(new URL('.', import.meta.url));
const repo = fileURLToPath(new URL('../../', import.meta.url));
const source = readFileSync(`${repo}src/tools/suite/images-workbench-suite.ts`, 'utf8');
const start = source.indexOf('export function encodeGif89a');
const end = source.indexOf('\nfunction parseHexRgb');
if (start < 0 || end < 0) throw new Error('encodeGif89a not found in source');
writeFileSync(`${here}encode.ts`, source.slice(start, end) + '\n');
const { encodeGif89a } = await import(`${here}encode.ts`);

const clampWidth = (v) => Math.max(64, Math.min(640, Math.round(v)));
const clampDelayCs = (delayMs) => Math.max(5, Math.min(300, Math.round(delayMs / 10)));
const probeWidth = clampWidth(200);
const probeDelayCs = clampDelayCs(300);
console.log('clamps: width 200 ->', probeWidth, '| delayMs 300 ->', probeDelayCs, 'cs (x10 =', probeDelayCs * 10, 'ms)');
console.log('delay edges (gif-maker, min 5cs): 0 ->', clampDelayCs(0) * 10, 'ms | 10 ->', clampDelayCs(10) * 10, 'ms | 49 ->', clampDelayCs(49) * 10, 'ms | 50 ->', clampDelayCs(50) * 10, 'ms | 125 ->', clampDelayCs(125) * 10, 'ms | 4000 ->', clampDelayCs(4000) * 10, 'ms');
console.log('width edges: 10 ->', clampWidth(10), '| 9999 ->', clampWidth(9999));
// Contrast (media-extras.ts:241): gif-maker-media floors at 2cs = 20ms.
console.log('contrast: gif-maker-media delay floor is 2cs (20ms), gif-maker floor is 5cs (50ms)');

// Deterministic frames: 200x100, green ground (51,153,51), magenta block
// (255,51,204) 40x40 centred horizontally, moving top -> middle -> bottom.
// All components are multiples of 51: exact entries in the 216-colour palette.
const W = 200, H = 100;
const blockY = [10, 30, 50];
function frameRaw(i) {
  const data = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4;
    const inBlock = x >= 80 && x < 120 && y >= blockY[i] && y < blockY[i] + 40;
    data[o] = inBlock ? 255 : 51;
    data[o + 1] = inBlock ? 51 : 153;
    data[o + 2] = inBlock ? 204 : 51;
    data[o + 3] = 255;
  }
  return data;
}

const frames = [];
const fixtureDir = `${repo}tests/fixtures/examples/gif-maker/`;
mkdirSync(fixtureDir, { recursive: true });
for (let i = 0; i < 3; i++) {
  const raw = frameRaw(i);
  frames.push(new Uint8ClampedArray(raw));
  const png = await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
  writeFileSync(`${here}gif-maker-frame-${i + 1}.png`, png);
  writeFileSync(`${fixtureDir}frame-${i + 1}.png`, png);
  console.log(`frame-${i + 1}.png bytes=${png.length}`);
}

const height = Math.max(32, Math.min(640, Math.round(probeWidth * (H / W))));
const gif = encodeGif89a(frames, probeWidth, height, probeDelayCs);
writeFileSync(`${here}gif-maker-probe.gif`, gif);
console.log(`gif-maker-probe.gif bytes=${gif.length} header=${Buffer.from(gif.subarray(0, 6)).toString()}`);

const meta = await sharp(Buffer.from(gif)).metadata();
console.log('sharp metadata:', JSON.stringify({ format: meta.format, width: meta.width, height: meta.height, pages: meta.pages, pageHeight: meta.pageHeight, loop: meta.loop, delay: meta.delay }));

for (let p = 0; p < 3; p++) {
  const { data, info } = await sharp(Buffer.from(gif), { page: p }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => [...data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4)];
  console.log(`page ${p + 1}: corner(2,2)=${px(2, 2)} blockCentre(100,${blockY[p] + 20})=${px(100, blockY[p] + 20)} blockY=${blockY[p]}`);
}

// Min-delay encode: delayMs 10 clamps to 5cs = 50ms for this tool.
const minGif = encodeGif89a(frames, probeWidth, height, clampDelayCs(10));
const minMeta = await sharp(Buffer.from(minGif)).metadata();
console.log(`min-delay.gif bytes=${minGif.length} delay=${JSON.stringify(minMeta.delay)} loop=${minMeta.loop}`);
writeFileSync(`${here}gif-maker-min-delay.gif`, minGif);

// One-frame encode (code only rejects zero files, line 190):
const one = encodeGif89a([frames[0]], probeWidth, height, probeDelayCs);
const oneMeta = await sharp(Buffer.from(one)).metadata();
console.log(`one-frame.gif bytes=${one.length} pages=${oneMeta.pages} loop=${oneMeta.loop} delay=${JSON.stringify(oneMeta.delay)}`);
writeFileSync(`${here}gif-maker-one-frame.gif`, one);

// Half-width encode (browser test size): feed frames resized by sharp to 100x50.
const smallFrames = [];
for (const f of frames) {
  const resized = await sharp(Buffer.from(f.buffer, f.byteOffset, f.byteLength), { raw: { width: W, height: H, channels: 4 } }).resize(100, 50).ensureAlpha().raw().toBuffer();
  smallFrames.push(new Uint8ClampedArray(resized));
}
const small = encodeGif89a(smallFrames, 100, 50, probeDelayCs);
const smallMeta = await sharp(Buffer.from(small)).metadata();
console.log(`small-100x50.gif bytes=${small.length} pages=${smallMeta.pages} loop=${smallMeta.loop} delay=${JSON.stringify(smallMeta.delay)} width=${smallMeta.width} height=${smallMeta.height}`);
writeFileSync(`${here}gif-maker-small.gif`, small);
