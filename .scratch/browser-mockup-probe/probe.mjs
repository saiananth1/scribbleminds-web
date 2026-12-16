// Mirror of browser-mockup in src/tools/suite/images-workbench-suite.ts (lines 470-510):
// pad=48, topBar=42, bottomBar=0; canvas = (W+2*pad) x (H+2*pad+topBar)
// backdrop fill; outer roundRect(frameX-6, frameY-6, W+12, H+topBar+12, r=10) fill #051c2c;
// top-bar rect(frameX, frameY, W, topBar) fill #1b2b3a;
// traffic lights r=6 at (frameX+20+idx*18, frameY+topBar/2): #ff5f56 #ffbd2e #27c93f
// screenshot drawn unscaled at (frameX, frameY+topBar); PNG named `${stem}-browser-mockup.png`.
// Sharp equivalence: SVG overlay rasterised by librsvg approximates Canvas2D roundRect/arc
// fills. Flat interior pixels (centres, strips, screenshot markers) should match exactly;
// antialiased edges (rounded corners, circle rims) may differ by a few px between renderers.
import sharp from 'sharp';
import { mkdir, writeFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const fixtureDir = path.join(root, 'tests/fixtures/examples/browser-mockup');

const W = 240, H = 120, PAD = 48, TOP = 42;
const OUT_W = W + PAD * 2;        // 336
const OUT_H = H + PAD * 2 + TOP;  // 258

async function pixel(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * 4;
  return [...data.subarray(o, o + 4)];
}
const eq = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
function check(label, actual, expected) {
  const ok = eq(actual, expected);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}: got ${JSON.stringify(actual)} expected ${JSON.stringify(expected)}`);
  if (!ok) process.exitCode = 1;
}

// --- Fixture screenshot: 240x120, white, red TL block, blue BR block, black centre bar ---
const raw = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  let c = [255, 255, 255, 255];
  if (x < 48 && y < 32) c = [255, 0, 0, 255];
  else if (x >= 192 && y >= 88) c = [0, 0, 255, 255];
  else if (x >= 96 && x < 144 && y >= 56 && y < 64) c = [0, 0, 0, 255];
  raw.set(c, (y * W + x) * 4);
}
const shot = await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
await mkdir(fixtureDir, { recursive: true });
const fixturePath = path.join(fixtureDir, 'screenshot.png');
await writeFile(fixturePath, shot);
const st = await stat(fixturePath);
console.log(`fixture screenshot.png: ${W}x${H} ${st.size} bytes at ${fixturePath}`);

async function compose(sourceBuf, w, h, bg) {
  const outW = w + 96, outH = h + 96 + 42;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}">`
    + `<rect x="42" y="42" width="${w + 12}" height="${h + 54}" rx="10" fill="#051c2c"/>`
    + `<rect x="48" y="48" width="${w}" height="42" fill="#1b2b3a"/>`
    + ['#ff5f56', '#ffbd2e', '#27c93f'].map((c, i) =>
        `<circle cx="${68 + i * 18}" cy="69" r="6" fill="${c}"/>`).join('')
    + '</svg>';
  return sharp({ create: { width: outW, height: outH, channels: 4, background: bg } })
    .composite([
      { input: Buffer.from(svg), left: 0, top: 0 },
      { input: sourceBuf, left: 48, top: 90 },
    ]).png().toBuffer();
}

// --- Default backdrop #f1f3fd (registry initial) ---
const framed = await compose(shot, W, H, '#f1f3fd');
const meta = await sharp(framed).metadata();
console.log(`framed default: ${meta.format} ${meta.width}x${meta.height} (${OUT_W}x${OUT_H} expected)`);
check('dims', [meta.width, meta.height], [OUT_W, OUT_H]);
check('corner (0,0) backdrop #f1f3fd', await pixel(framed, 0, 0), [241, 243, 253, 255]);
check('bottom-right corner backdrop', await pixel(framed, OUT_W - 1, OUT_H - 1), [241, 243, 253, 255]);
check('left dark frame strip (45,120)', await pixel(framed, 45, 120), [5, 28, 44, 255]);
check('top dark frame strip (200,45)', await pixel(framed, 200, 45), [5, 28, 44, 255]);
check('bottom dark frame strip (168,213)', await pixel(framed, 168, 213), [5, 28, 44, 255]);
check('right dark frame strip (291,150)', await pixel(framed, 291, 150), [5, 28, 44, 255]);
check('top bar (200,69) #1b2b3a', await pixel(framed, 200, 69), [27, 43, 58, 255]);
check('traffic red centre (68,69)', await pixel(framed, 68, 69), [255, 95, 86, 255]);
check('traffic yellow centre (86,69)', await pixel(framed, 86, 69), [255, 189, 46, 255]);
check('traffic green centre (104,69)', await pixel(framed, 104, 69), [39, 201, 63, 255]);
check('screenshot (0,0)->(48,90) red', await pixel(framed, 48, 90), [255, 0, 0, 255]);
check('screenshot (239,119)->(287,209) blue', await pixel(framed, 287, 209), [0, 0, 255, 255]);
check('screenshot centre (120,60)->(168,150) black', await pixel(framed, 168, 150), [0, 0, 0, 255]);
check('screenshot (239,0)->(287,90) white', await pixel(framed, 287, 90), [255, 255, 255, 255]);

// --- Custom backdrop #ffe8d6 (as in .scratch harness run) ---
const custom = await compose(shot, W, H, '#ffe8d6');
check('custom corner #ffe8d6', await pixel(custom, 2, 2), [255, 232, 214, 255]);
check('custom dims unchanged', [(await sharp(custom).metadata()).width, (await sharp(custom).metadata()).height], [OUT_W, OUT_H]);

// --- Transparent source pixel: underlying outer frame should show through ---
const clear = await sharp({ create: { width: 8, height: 8, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
const clearFramed = await compose(clear, 8, 8, '#f1f3fd');
check('transparent source shows frame #051c2c at (48,90)', await pixel(clearFramed, 48, 90), [5, 28, 44, 255]);

// --- Arithmetic quoted in landing ---
console.log(`1440x900 -> ${1440 + 96}x${900 + 138}`);
console.log(`cap example: 6300x6300=${6300 * 6300} source; output ${6300 + 96}x${6300 + 138}=${(6300 + 96) * (6300 + 138)}`);
console.log(`cap example: 7000x6000=${7000 * 6000} source; output ${7000 + 96}x${6000 + 138}=${(7000 + 96) * (6000 + 138)}`);
console.log('probe done');
