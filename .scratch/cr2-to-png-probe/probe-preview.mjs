import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Focused diagnostic: decode the IFD0 JPEG strip (1536x1024) directly and compare with the
// developed 3522x2348 output from probe.mjs. IFD0 tags observed in probe.mjs log:
// width 1536, height 1024, compression 6 (JPEG), strip offset 9728, byte count 251390.
// The probe.mjs "biggestPreview" label was wrong: that 6.9 MB strip is the lossless-JPEG RAW
// payload (sharp: 1798x2360, unsupported precision 12), not a displayable preview.
const bytes = await readFile(fileURLToPath(new URL('../../tests/fixtures/examples/cr2-to-png/canon-eos-20d.cr2', import.meta.url)));
const previewBytes = bytes.subarray(9728, 9728 + 251390);
console.log('IFD0 strip bytes', previewBytes.length, 'magic', [...previewBytes.subarray(0, 3)]);
const meta = await sharp(previewBytes).metadata();
console.log('preview meta', JSON.stringify({ format: meta.format, width: meta.width, height: meta.height, space: meta.space, channels: meta.channels, hasProfile: meta.hasProfile }));
const raw = await sharp(previewBytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const px = (x, y) => { const o = (y * raw.info.width + x) * raw.info.channels; return [...raw.data.subarray(o, o + 4)]; };
// Corresponding relative positions in the 3522x2348 developed output (probe.mjs coded-PNG values):
// centre (1761,1174)=[84,95,76,255], quarter (881,587)=[224,172,138,255], 3/4 (2641,1761)=[134,88,67,255]
for (const [x, y] of [[768, 512], [384, 256], [1152, 768], [48, 48]])
  console.log(` preview pixel ${x},${y}`, px(x, y));
console.log('conclusion: preview is 1536x1024; developed output is 3522x2348 at different pixels => full-size RAW demosaic, not preview extraction (as coded with format=CR2).');
