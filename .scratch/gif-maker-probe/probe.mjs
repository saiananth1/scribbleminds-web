// Probe for gif-maker-media (src/tools/suite/media-extras.ts:238-267).
// Equivalence: encodeGif89a is extracted verbatim from
// src/tools/suite/images-workbench-suite.ts (export function encodeGif89a ...)
// at runtime, so the encoder bytes logic is the production function, not a retype.
// Width/delay/height clamps below replicate media-extras.ts:240-245 for the
// chosen inputs (width 240, delayMs 500). Frames are opaque 240x120 RGBA, fed
// directly at target size, equivalent to canvas getImageData after drawImage
// at width x height (media-extras.ts:252-257); the white fill (253-254) is
// fully covered by opaque frames.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = fileURLToPath(new URL('.', import.meta.url));
const repo = fileURLToPath(new URL('../../', import.meta.url));
const source = readFileSync(`${repo}src/tools/suite/images-workbench-suite.ts`, 'utf8');
const start = source.indexOf('export function encodeGif89a');
const end = source.indexOf('\nfunction parseHexRgb');
if (start < 0 || end < 0) throw new Error('encodeGif89a not found in source');
// Write the extracted function verbatim to encode.ts and import it
// (Node strips the type annotations; the logic is byte-for-byte the source).
writeFileSync(`${here}encode.ts`, source.slice(start, end) + '\n');
const { encodeGif89a } = await import(`${here}encode.ts`);

// Processor clamps, media-extras.ts:240-245 (gif-maker-media case)
const clampWidth = (v) => Math.max(64, Math.min(640, Math.round(v)));
const clampDelayCs = (delayMs) => Math.max(2, Math.min(300, Math.round(delayMs / 10)));
const probeWidth = clampWidth(240);
const probeDelayCs = clampDelayCs(500);
console.log('clamps: width 240 ->', probeWidth, '| delayMs 500 ->', probeDelayCs, 'cs (x10 =', probeDelayCs * 10, 'ms)');
console.log('clamp edges: delayMs 0 ->', clampDelayCs(0) * 10, 'ms | 15 ->', clampDelayCs(15) * 10, 'ms | 125 ->', clampDelayCs(125) * 10, 'ms | 4000 ->', clampDelayCs(4000) * 10, 'ms');
console.log('clamp edges: width 10 ->', clampWidth(10), '| 9999 ->', clampWidth(9999));

// Deterministic frames: 240x120, blue ground (51,51,204), amber block
// (255,204,51) moving left / middle / right. All components are multiples
// of 51, i.e. exact entries in the encoder's 216-colour web-safe palette
// (images-workbench-suite.ts:34-50), so pixels survive quantisation exactly.
const W = 240, H = 120;
const blockX = [24, 96, 168];
function frameRaw(i) {
  const data = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = (y * W + x) * 4;
    const inBlock = x >= blockX[i] && x < blockX[i] + 48 && y >= 36 && y < 84;
    data[o] = inBlock ? 255 : 51;
    data[o + 1] = inBlock ? 204 : 51;
    data[o + 2] = inBlock ? 51 : 204;
    data[o + 3] = 255;
  }
  return data;
}

const frames = [];
const fixtureDir = `${repo}tests/fixtures/examples/gif-maker-media/`;
mkdirSync(fixtureDir, { recursive: true });
for (let i = 0; i < 3; i++) {
  const raw = frameRaw(i);
  frames.push(new Uint8ClampedArray(raw));
  const png = await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
  writeFileSync(`${here}frame-${i + 1}.png`, png);
  writeFileSync(`${fixtureDir}frame-${i + 1}.png`, png);
  console.log(`frame-${i + 1}.png bytes=${png.length}`);
}

// Height from first frame ratio, media-extras.ts:244-245
const height = Math.max(32, Math.min(640, Math.round(probeWidth * (H / W))));
const gif = encodeGif89a(frames, probeWidth, height, probeDelayCs);
writeFileSync(`${here}probe.gif`, gif);
console.log(`probe.gif bytes=${gif.length} header=${Buffer.from(gif.subarray(0, 6)).toString()}`);

const meta = await sharp(Buffer.from(gif)).metadata();
console.log('sharp metadata:', JSON.stringify({ format: meta.format, width: meta.width, height: meta.height, pages: meta.pages, pageHeight: meta.pageHeight, loop: meta.loop, delay: meta.delay }));

for (let p = 0; p < 3; p++) {
  const { data, info } = await sharp(Buffer.from(gif), { page: p }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => [...data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4)];
  console.log(`page ${p + 1}: corner(2,2)=${px(2, 2)} blockCentre=${px(blockX[p] + 24, 60)} blockX=${blockX[p]}`);
}

// One-frame encode (code only rejects zero files, media-extras.ts:239):
// confirms a single image still encodes as a 1-frame GIF89a.
const one = encodeGif89a([frames[0]], probeWidth, height, probeDelayCs);
const oneMeta = await sharp(Buffer.from(one)).metadata();
console.log(`one-frame.gif bytes=${one.length} pages=${oneMeta.pages} loop=${oneMeta.loop} delay=${JSON.stringify(oneMeta.delay)}`);
writeFileSync(`${here}one-frame.gif`, one);
