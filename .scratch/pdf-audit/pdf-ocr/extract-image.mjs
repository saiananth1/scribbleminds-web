import { readFile, writeFile } from 'node:fs/promises';
import zlib from 'node:zlib';
import sharp from 'sharp';

const bytes = await readFile('/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/scanned.pdf');
const text = bytes.toString('latin1');
const start = text.indexOf('stream', text.indexOf('4 0 obj')) + 'stream'.length;
const end = text.indexOf('endstream', start);
// trim EOL after 'stream'
let s = start;
if (bytes[s] === 0x0d) s += 1;
if (bytes[s] === 0x0a) s += 1;
const raw = zlib.inflateSync(bytes.subarray(s, end));
console.log('raw length', raw.length, 'expected', 120 * 80 * 3);
const png = await sharp(raw, { raw: { width: 120, height: 80, channels: 3 } }).resize(720, 480, { kernel: 'nearest' }).png().toBuffer();
await writeFile('/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-ocr/scanned-embedded.png', png);
console.log('wrote scanned-embedded.png');
