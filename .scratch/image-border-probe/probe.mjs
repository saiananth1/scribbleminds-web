// Probe mirroring the image-border processor:
//   src/tools/suite/registry.ts (slug image-border: borderWidth 24 default, min 2, max 200, step 2; color #ffffff default)
//   src/tools/suite/images-workbench-suite.ts lines 380-392:
//     size = clamp(round(borderWidth ?? 24), 2, 200)
//     canvas = (bitmap.width + size*2) x (bitmap.height + size*2), filled with color, bitmap drawn at (size, size)
//     output PNG, filename `${stem}-bordered.png`, meta `Added ${size}px border (${w} x ${h} px).`
//     makeCanvas (lines 13-21) throws if output pixels > 40,000,000.
// Sharp equivalent of "fill enlarged canvas then draw at offset" is extend() with background.
import sharp from 'sharp';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const fixturePath = fileURLToPath(new URL('../../tests/fixtures/examples/image-border/photo.png', import.meta.url));
const outDir = fileURLToPath(new URL('.', import.meta.url));

const W = 240, H = 120;
const QUADS = {
  topLeft: [224, 49, 49, 255],
  topRight: [37, 99, 235, 255],
  bottomLeft: [245, 180, 0, 255],
  bottomRight: [22, 163, 74, 255],
};

// Deterministic 240x120 source: four quadrants so offset pixels are identifiable.
const raw = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y += 1) {
  for (let x = 0; x < W; x += 1) {
    const c = y < H / 2 ? (x < W / 2 ? QUADS.topLeft : QUADS.topRight) : (x < W / 2 ? QUADS.bottomLeft : QUADS.bottomRight);
    raw.set(c, (y * W + x) * 4);
  }
}
const source = await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
await writeFile(fixturePath, source);

async function pixel(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * 4;
  return [...data.subarray(o, o + 4)];
}

const clampSize = (v) => Math.max(2, Math.min(200, Math.round(v ?? 24)));

async function run(label, borderWidth, color) {
  const size = clampSize(borderWidth);
  const outW = W + size * 2, outH = H + size * 2;
  const overCanvasLimit = outW * outH > 40_000_000;
  const framed = await sharp(source)
    .extend({ top: size, bottom: size, left: size, right: size, background: color })
    .png()
    .toBuffer();
  const meta = await sharp(framed).metadata();
  const stem = 'photo.png'.replace(/\.[^.]+$/, '') || 'image';
  const result = {
    label,
    requestedWidth: borderWidth,
    clampedSize: size,
    color,
    input: { width: W, height: H, bytes: source.length },
    output: {
      format: meta.format, width: meta.width, height: meta.height, bytes: framed.length,
      deltaWidth: meta.width - W, deltaHeight: meta.height - H,
      pixels: meta.width * meta.height, overCanvasLimit,
    },
    filename: `${stem}-bordered.png`,
    metaText: `Added ${size}px border (${meta.width} × ${meta.height} px).`,
    pixels: {
      corner: await pixel(framed, 0, 0),
      lastBorderRow: await pixel(framed, size - 1, size - 1),
      firstPhotoPixel: await pixel(framed, size, size),
      photoTopRight: await pixel(framed, size + W - 1, size),
      outsideRight: await pixel(framed, size + W, size),
      lastPixel: await pixel(framed, meta.width - 1, meta.height - 1),
    },
    sourceCorners: {
      topLeft: await pixel(source, 0, 0),
      topRight: await pixel(source, W - 1, 0),
    },
  };
  await writeFile(new URL(`${label}.png`, `file://${outDir}`), framed);
  return result;
}

const results = [
  await run('default-24-white', 24, '#ffffff'),
  await run('width-36-dark', 36, '#1f2937'),
  await run('width-2-teal', 2, '#0f766e'),
  await run('clamp-500', 500, '#ffffff'),
  await run('clamp-0', 0, '#ffffff'),
];

console.log(JSON.stringify(results, null, 2));
console.log('canvas-limit check: 6325x6325 source + 24px border =', (6325 + 48) * (6325 + 48), 'px > 40,000,000 ->', (6325 + 48) * (6325 + 48) > 40_000_000);
