import sharp from 'sharp';
import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { CORPUS, OUT } from './harness.mjs';

const fixtures = path.join(OUT, 'fixtures');
fs.mkdirSync(fixtures, { recursive: true });

// Photo-like noisy gradient JPEG, big enough to be a real compression candidate.
const width = 2000;
const height = 1500;
const raw = Buffer.alloc(width * height * 3);
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 3;
    raw[i] = (x * 255 / width + Math.random() * 40) & 255;
    raw[i + 1] = (y * 255 / height + Math.random() * 40) & 255;
    raw[i + 2] = ((x + y) * 255 / (width + height) + Math.random() * 60) & 255;
  }
}
const jpeg = await sharp(raw, { raw: { width, height, channels: 3 } }).jpeg({ quality: 92 }).toBuffer();
fs.writeFileSync(path.join(fixtures, 'photo.jpg'), jpeg);

// 3-page PDF, same big photo on every page.
const doc = await PDFDocument.create();
const image = await doc.embedJpg(jpeg);
for (let p = 0; p < 3; p++) {
  const page = doc.addPage([612, 792]);
  page.drawImage(image, { x: 40, y: 200, width: 530, height: 397 });
  page.drawText(`Photo page ${p + 1}`, { x: 40, y: 120, size: 20 });
}
fs.writeFileSync(path.join(fixtures, 'photo-3p.pdf'), await doc.save());

// 101-page PDF for the page-count limit.
const many = await PDFDocument.create();
for (let p = 0; p < 101; p++) many.addPage([612, 792]).drawText(`Page ${p + 1}`, { x: 40, y: 700 });
fs.writeFileSync(path.join(fixtures, 'pages-101.pdf'), await many.save());

// Oversized (>10 MB) valid PDF using a random incompressible attachment.
const big = await PDFDocument.create();
big.addPage([612, 792]).drawText('Oversized fixture', { x: 40, y: 700 });
big.attach(randomBytes(11 * 1024 * 1024), 'random.bin', { mimeType: 'application/octet-stream' });
fs.writeFileSync(path.join(fixtures, 'oversize-11mb.pdf'), await big.save());

// Same content with a very long unicode filename.
fs.copyFileSync(path.join(CORPUS, 'acroform.pdf'), path.join(fixtures, '日本語のとても長いファイル名_書類_圧縮テスト_2026年12月19日_abcdefghijklmnopqrstuvwxyz_0123456789_さらに長い名前.pdf'));

// Wrong file types as PDF-less inputs.
fs.copyFileSync(path.join(CORPUS, 'unicode.txt'), path.join(fixtures, 'unicode.txt'));
fs.copyFileSync(path.join(CORPUS, 'wide-200.csv'), path.join(fixtures, 'wide-200.csv'));

for (const f of fs.readdirSync(fixtures)) {
  console.log(f, fs.statSync(path.join(fixtures, f)).size);
}
