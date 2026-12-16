// Node probe: run the repo's tesseract.js (same engine settings as
// src/tools/definitions/pdf-ocr/processor.ts: 'eng', OEM.LSTM_ONLY)
// on synthetic rendered-text images. Records recognized text + timing.
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import Tesseract from 'tesseract.js';

const out = (name) => fileURLToPath(new URL(name, import.meta.url));
const langPath = fileURLToPath(new URL('../../node_modules/@tesseract.js-data/eng/4.0.0_best_int', import.meta.url));

// Same SVG the existing browser test uses (tests/advanced-pdf.spec.ts).
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="240"><rect width="960" height="240" fill="white"/><text x="40" y="145" font-family="Arial, sans-serif" font-size="80" fill="black">SAMPLE INVOICE 1482</text></svg>';
const png = await sharp(Buffer.from(svg)).png().toBuffer();
await writeFile(out('scan-960x240.png'), png);

// Browser path renders the PDF page at scale 3, so the embedded image is
// effectively upscaled; probe a 3x-upscaled variant too.
const png3x = await sharp(png).resize(2880, 720).png().toBuffer();
await writeFile(out('scan-2880x720.png'), png3x);

console.log('langPath:', langPath);
const t0 = performance.now();
const worker = await Tesseract.createWorker('eng', Tesseract.OEM.LSTM_ONLY, {
  langPath,
  cacheMethod: 'none',
});
console.log(`worker init: ${Math.round(performance.now() - t0)} ms`);

for (const [label, buf] of [['960x240 raw PNG', png], ['2880x720 (3x upscale)', png3x]]) {
  const t = performance.now();
  const { data } = await worker.recognize(buf, {}, { text: true });
  console.log(`--- ${label} (${Math.round(performance.now() - t)} ms) ---`);
  console.log(JSON.stringify(data.text));
}
await worker.terminate();
