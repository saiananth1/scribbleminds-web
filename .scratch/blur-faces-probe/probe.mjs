// Blur Faces probe.
//
// The browser processor (src/tools/definitions/blur-faces/processor.ts ->
// src/tools/image/process-image.ts -> image-worker.ts -> image-edits.ts
// `blur` case) runs in a Web Worker on @imagemagick/magick-wasm and cannot be
// imported directly in Node (the worker imports the .wasm module URL and
// OffscreenCanvas is used elsewhere in that file). This probe therefore
// replicates the exact calls used for this tool with the same package version
// and the browser (x86) WASM build that image-worker.ts loads:
//   - readImages() preprocessing (image-codecs.ts): autoOrient(), strip(),
//     depth = 8, resetPage() (the source PNG has no ICC profile and is sRGB)
//   - rectangles() (image-edits.ts:69-90): first area always included,
//     second/third only when their include flag is true; percentages are
//     floored at left/top and ceiled at the far edges; left+width>100 or
//     top+height>100 throws 'rectangle'
//   - blurArea() (image-edits.ts:92-103): crop the patch, resetPage(),
//     patch.blur(0, max(1, min(100, min(area.w, area.h) * (0.05 + strength/100 * 0.7)))),
//     composite Copy back at the area origin
//   - encode(image, 'png') -> image.write(MagickFormat.Png)
// There is NO face detector anywhere in this path (no model import in
// processor.ts, image-edits.ts, edit-tools.ts or the preview component);
// boxes come only from the percentage fields / preview click.
//
// Fixture: a synthetic 240x120 PNG drawn pixel-by-pixel here (no real people's
// photos): pale backdrop, two face-like ovals with hair caps, dark eyes and
// mouths, coloured tops, and an outside marker square. Worked edit:
//   area 1: Left 12, Top 14, Area 31% x 66%  (x 28..103, y 16..95)
//   area 2: Left 57, Top 14, Area 31% x 66%  (x 136..211, y 16..95), ticked on
//   Blur strength: 25 (set for this example; the tool default is 75, which
//   the probe also measures — at 75 the same boxes come out as near-uniform
//   patches, and at 1 a face in this fixture is still recognisable)
// Variants also measured (scratch only): area 1 alone, and strength 1 / 100
// on area 1 alone, to show the strength scaling without extra published assets.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import {
  initializeImageMagick,
  ImageMagick,
  MagickFormat,
  MagickGeometry,
  CompositeOperator,
  Point,
} from '@imagemagick/magick-wasm';

const root = fileURLToPath(new URL('../../', import.meta.url));
const scratchDir = `${root}.scratch/blur-faces-probe/`;
const publicDir = `${root}public/examples/blur-faces/`;
await mkdir(scratchDir, { recursive: true });
await mkdir(publicDir, { recursive: true });

const wasm = new Uint8Array(
  await readFile(`${root}node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm`),
);
await initializeImageMagick(wasm);

// ---------- synthetic source fixture (240 x 120, RGB) ----------
const W = 240;
const H = 120;
const BG = [233, 236, 239];
const raw = Buffer.alloc(W * H * 3);
function setPx(x, y, [r, g, b]) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const o = (y * W + x) * 3;
  raw[o] = r; raw[o + 1] = g; raw[o + 2] = b;
}
function ellipse(cx, cy, rx, ry, colour) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1) setPx(x, y, colour);
    }
  }
}
function rect(x0, y0, x1, y1, colour) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) setPx(x, y, colour);
}
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) setPx(x, y, BG);
// outside marker square (below-left of box 1, never blurred in the worked edit)
rect(6, 104, 13, 111, [200, 30, 30]);

function face(cx, cy, skin, hair, top) {
  ellipse(cx, cy - 12, 32, 26, hair); // hair cap behind/above the skin oval
  ellipse(cx, cy, 28, 34, skin);
  ellipse(cx, cy - 26, 28, 12, hair); // hair band across the forehead top
  ellipse(cx - 14, cy - 2, 5, 3, [32, 30, 34]); // left eye
  ellipse(cx + 14, cy - 2, 5, 3, [32, 30, 34]); // right eye
  rect(cx - 8, cy + 16, cx + 7, cy + 18, [150, 70, 70]); // mouth
  rect(cx - 30, cy + 34, cx + 29, 112, top); // top/clothing under the chin
  // redraw lower face over the top's top edge so the chin stays skin-coloured
  ellipse(cx, cy, 28, 34, skin);
  ellipse(cx - 14, cy - 2, 5, 3, [32, 30, 34]);
  ellipse(cx + 14, cy - 2, 5, 3, [32, 30, 34]);
  rect(cx - 8, cy + 16, cx + 7, cy + 18, [150, 70, 70]);
  ellipse(cx, cy - 26, 28, 12, hair);
}
face(64, 58, [242, 205, 170], [74, 48, 36], [0, 130, 130]);
face(176, 58, [232, 186, 152], [28, 28, 32], [196, 120, 24]);

const source = await sharp(raw, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
await writeFile(`${publicDir}synthetic-faces.png`, source);
await writeFile(`${scratchDir}synthetic-faces.png`, source);

// ---------- ported rectangles() + blurArea() ----------
function rectangles(width, height, fields) {
  const specs = [
    { suffix: '', include: true },
    { suffix: '-2', include: fields['include-second'] === true },
    { suffix: '-3', include: fields['include-third'] === true },
  ];
  const areas = [];
  for (const { suffix, include } of specs) {
    if (!include) continue;
    const left = fields[`left${suffix}`];
    const top = fields[`top${suffix}`];
    const w = fields[`area-width${suffix}`];
    const h = fields[`area-height${suffix}`];
    if (left + w > 100 || top + h > 100) throw new Error('rectangle');
    const x = Math.floor(left / 100 * width);
    const y = Math.floor(top / 100 * height);
    areas.push({
      x, y,
      width: Math.ceil((left + w) / 100 * width) - x,
      height: Math.ceil((top + h) / 100 * height) - y,
    });
  }
  return areas;
}

function blurWithFields(input, fields) {
  let out;
  ImageMagick.read(new Uint8Array(input), MagickFormat.Png, (image) => {
    image.autoOrient();
    image.strip();
    image.depth = 8;
    image.resetPage();
    const areas = rectangles(image.width, image.height, fields);
    const amount = fields.strength / 100;
    for (const area of areas) {
      const geo = new MagickGeometry(area.x, area.y, area.width, area.height);
      const sigma = Math.max(1, Math.min(100, Math.min(area.width, area.height) * (0.05 + amount * 0.7)));
      image.clone((patch) => {
        patch.crop(geo);
        patch.resetPage();
        patch.blur(0, sigma);
        image.composite(patch, CompositeOperator.Copy, new Point(area.x, area.y));
      });
    }
    out = image.write(MagickFormat.Png, (data) => Buffer.from(data));
  });
  return out;
}

const base = { left: 12, top: 14, 'area-width': 31, 'area-height': 66, strength: 25 };
const workedFields = { ...base, 'include-second': true, 'left-2': 57, 'top-2': 14, 'area-width-2': 31, 'area-height-2': 66 };
const worked = blurWithFields(source, workedFields);
await writeFile(`${publicDir}synthetic-faces-blur.png`, worked);
await writeFile(`${scratchDir}synthetic-faces-blur.png`, worked);

const firstOnly = blurWithFields(source, { ...base });
await writeFile(`${scratchDir}first-area-only.png`, firstOnly);
const strength1 = blurWithFields(source, { ...base, strength: 1 });
const strength100 = blurWithFields(source, { ...base, strength: 100 });
await writeFile(`${scratchDir}strength-1.png`, strength1);
await writeFile(`${scratchDir}strength-100.png`, strength100);
const ladder = {};
for (const s of [1, 10, 25, 50, 75, 100]) {
  const buf = blurWithFields(source, { ...workedFields, strength: s });
  ladder[s] = buf;
  await writeFile(`${scratchDir}worked-strength-${s}.png`, buf);
}

// oversized box must throw the same code the worker maps to the rectangle message
let oversized = 'no throw';
try { blurWithFields(source, { ...base, left: 80, 'area-width': 50 }); } catch (e) { oversized = e.message; }

// ---------- pixel evidence ----------
async function pixels(buf) {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = (x, y) => {
    const o = (y * info.width + x) * 4;
    return [...data.subarray(o, o + 4)];
  };
  return { px, width: info.width, height: info.height, data, meta: await sharp(buf).metadata() };
}
const spots = {
  leftEye: [50, 56], skinBetweenEyes: [64, 56], mouth: [64, 74],
  rightEye: [162, 56], rightSkin: [176, 56],
  betweenBoxes: [125, 60], aboveBox1: [64, 8], belowGap: [125, 105],
  marker: [9, 107], hairTop1: [64, 34],
};
function changedCounts(a, b, areas) {
  // a,b are raw RGBA buffers of the same size; count differing pixels in/out of areas
  const inside = new Set();
  for (const ar of areas) for (let y = ar.y; y < ar.y + ar.height; y++) for (let x = ar.x; x < ar.x + ar.width; x++) inside.add(y * W + x);
  let inChanged = 0; let outChanged = 0;
  for (let i = 0; i < W * H; i++) {
    const o = i * 4;
    const diff = a[o] !== b[o] || a[o + 1] !== b[o + 1] || a[o + 2] !== b[o + 2] || a[o + 3] !== b[o + 3];
    if (!diff) continue;
    if (inside.has(i)) inChanged++; else outChanged++;
  }
  let inTotal = 0;
  for (const ar of areas) inTotal += ar.width * ar.height;
  return { inChanged, inTotal, outChanged };
}

const src = await pixels(source);
const out = await pixels(worked);
const only = await pixels(firstOnly);
const s1 = await pixels(strength1);
const s100 = await pixels(strength100);
const ladderPx = {};
for (const [s, buf] of Object.entries(ladder)) {
  const p = await pixels(buf);
  ladderPx[s] = { leftEye: p.px(50, 56), skinBetweenEyes: p.px(64, 56), mouth: p.px(64, 74) };
}
const areas = rectangles(W, H, workedFields);
const report = {
  areas,
  sigmas: areas.map((a) => Math.max(1, Math.min(100, Math.min(a.width, a.height) * (0.05 + 0.25 * 0.7)))),
  sourceBytes: source.length,
  workedBytes: worked.length,
  sourceMeta: { format: src.meta.format, width: src.meta.width, height: src.meta.height },
  workedMeta: { format: out.meta.format, width: out.meta.width, height: out.meta.height },
  spots: Object.fromEntries(Object.entries(spots).map(([name, [x, y]]) => [name, {
    at: [x, y], before: src.px(x, y), afterWorked: out.px(x, y), afterFirstOnly: only.px(x, y),
  }])),
  workedChanged: changedCounts(src.data, out.data, areas),
  firstOnlyChanged: changedCounts(src.data, only.data, [areas[0]]),
  strength1LeftEye: s1.px(50, 56),
  workedStrength25LeftEye: out.px(50, 56),
  strengthLadderWorked: ladderPx,
  strength100LeftEye: s100.px(50, 56),
  oversizedErrorCode: oversized,
};
console.log(JSON.stringify(report, null, 2));
