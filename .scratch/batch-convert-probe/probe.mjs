// Probe for batch-convert landing worked example.
// Honest equivalent: the live tool decodes with createImageBitmap and encodes
// with canvas.toBlob (src/tools/suite/images-extras.ts, batch-convert case).
// Node has no canvas here, so this probe uses sharp at the same dimensions,
// target format (WebP) and quality (85) to record per-file output
// format/dimensions/bytes. Browser canvas byte counts will differ; pixel
// colours and dimensions are the checkable invariants.
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const fixtureDir = new URL('../../tests/fixtures/examples/batch-convert/', import.meta.url);
const outDir = new URL('./out/', import.meta.url);
await mkdir(fixtureDir, { recursive: true });
await mkdir(outDir, { recursive: true });

const sunsetSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120"><rect width="240" height="120" fill="#e07a2f"/><circle cx="180" cy="60" r="30" fill="#2251ff"/><rect x="12" y="12" width="48" height="24" fill="#ffffff"/></svg>`;
const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect x="32" y="32" width="96" height="96" fill="#1a9850"/></svg>`;
const diagramSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="#ffffff"/><rect x="20" y="40" width="160" height="20" fill="#111111"/><circle cx="100" cy="25" r="12" fill="#d43d2a"/></svg>`;

const inputs = [
  { name: 'sunset.jpg', make: () => sharp(Buffer.from(sunsetSvg)).jpeg({ quality: 90 }).toBuffer() },
  { name: 'icon-alpha.png', make: () => sharp(Buffer.from(iconSvg)).png().toBuffer() },
  { name: 'diagram.webp', make: () => sharp(Buffer.from(diagramSvg)).webp({ quality: 90 }).toBuffer() },
];

async function pixel(buffer, x, y) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const o = (y * info.width + x) * info.channels;
  return [...data.subarray(o, o + 4)];
}

const rows = [];
for (const input of inputs) {
  const bytes = await input.make();
  await writeFile(new URL(input.name, fixtureDir), bytes);
  const inMeta = await sharp(bytes).metadata();
  // Live tool: one shared Format + Quality for the whole batch.
  const webp = await sharp(bytes).webp({ quality: 85 }).toBuffer();
  const outMeta = await sharp(webp).metadata();
  const stem = input.name.replace(/\.[^.]+$/, '');
  await writeFile(new URL(`${stem}.webp`, outDir), webp);
  const row = {
    input: input.name,
    inputBytes: bytes.length,
    inputFormat: inMeta.format,
    inputDims: `${inMeta.width}x${inMeta.height}`,
    inputHasAlpha: !!inMeta.hasAlpha,
    output: `${stem}.webp`,
    outputBytes: webp.length,
    outputFormat: outMeta.format,
    outputDims: `${outMeta.width}x${outMeta.height}`,
    outputHasAlpha: !!outMeta.hasAlpha,
  };
  rows.push(row);
  console.log(JSON.stringify(row));
}

// Pixel spot-checks on outputs (lossy WebP: allow tolerance via exact flat areas).
console.log('sunset.webp pixel(120,90) (orange field)', await pixel(await sharp(new URL('sunset.webp', outDir).pathname).toBuffer().catch(async () => {
  const { readFile } = await import('node:fs/promises');
  return readFile(new URL('sunset.webp', outDir));
}), 120, 90));
const { readFile } = await import('node:fs/promises');
const iconWebp = await readFile(new URL('icon-alpha.webp', outDir));
console.log('icon-alpha.webp pixel(80,80) (green centre)', await pixel(iconWebp, 80, 80));
console.log('icon-alpha.webp pixel(8,8) (transparent corner)', await pixel(iconWebp, 8, 8));
const diagramWebp = await readFile(new URL('diagram.webp', outDir));
console.log('diagram.webp pixel(100,50) (black bar)', await pixel(diagramWebp, 100, 50));
console.log('diagram.webp pixel(20,20) (white field)', await pixel(diagramWebp, 20, 20));

// Second target for comparison in the probe log only: PNG (default format).
for (const input of inputs) {
  const bytes = await readFile(new URL(input.name, fixtureDir));
  const png = await sharp(bytes).png().toBuffer();
  const m = await sharp(png).metadata();
  console.log(`PNG target ${input.name} -> ${m.format} ${m.width}x${m.height} bytes=${png.length} alpha=${!!m.hasAlpha}`);
}
// JPG target: sharp flattens alpha onto its default background; the browser
// canvas encoder's flatten colour is implementation-defined, so the landing
// must not name a colour. Log sharp's result only as probe evidence.
for (const input of inputs) {
  const bytes = await readFile(new URL(input.name, fixtureDir));
  const jpg = await sharp(bytes).jpeg({ quality: 85 }).toBuffer();
  const m = await sharp(jpg).metadata();
  console.log(`JPG target ${input.name} -> ${m.format} ${m.width}x${m.height} bytes=${jpg.length} alpha=${!!m.hasAlpha}`);
}
await writeFile(new URL('./probe-rows.json', import.meta.url), JSON.stringify(rows, null, 2));
console.log('fixtures written to tests/fixtures/examples/batch-convert/');
