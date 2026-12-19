import fs from 'node:fs';
import sharp from 'sharp';

const QL = '.scratch/pdf-audit/pdf-n-up/ql';
const OUT = '.scratch/pdf-audit/pdf-n-up/bug-rotation-comparison.png';

async function inkCrop(file, region) {
  const img = sharp(file);
  const meta = await img.metadata();
  const { data, info } = await img.clone().extract(region).greyscale().raw().toBuffer({ resolveWithObject: true });
  let minX = Infinity, minY = Infinity, maxX = -1, maxY = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[y * info.width + x] < 140) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) throw new Error(`no ink in region of ${file}`);
  const pad = 60;
  const left = Math.max(0, region.left + minX - pad);
  const top = Math.max(0, region.top + minY - pad);
  const width = Math.min(meta.width - left, maxX - minX + 1 + pad * 2);
  const height = Math.min(meta.height - top, maxY - minY + 1 + pad * 2);
  return sharp(file).extract({ left, top, width, height }).resize({ height: 230, fit: 'inside', background: '#ffffff' }).png().toBuffer();
}

const panels = [
  { label: 'Source rotated.pdf page 2 (/Rotate 90) - opened in a viewer', file: `${QL}/source-p2-rotate90.pdf.png`, region: { left: 1200, top: 0, width: 200, height: 600 } },
  { label: 'N-Up output, sheet 1, right slot - text flipped 180°', file: `${QL}/output-sheet1.pdf.png`, region: { left: 650, top: 480, width: 250, height: 350 } },
  { label: 'Source rotated.pdf page 4 (/Rotate 270) - opened in a viewer', file: `${QL}/source-p4-rotate270.pdf.png`, region: { left: 0, top: 400, width: 160, height: 500 } },
  { label: 'N-Up output, sheet 2, right slot - text flipped 180°', file: `${QL}/output-sheet2.pdf.png`, region: { left: 1250, top: 200, width: 150, height: 350 } },
];

const W = 1240;
const cellW = 560;
const rowH = 330;
const originX = 60;
const originY = 120;
const canvasH = originY + rowH * 2;

const composites = [];
for (let i = 0; i < panels.length; i++) {
  const p = panels[i];
  const img = await inkCrop(p.file, p.region);
  const meta = await sharp(img).metadata();
  const col = i % 2;
  const row = Math.floor(i / 2);
  composites.push({ input: img, left: originX + col * cellW, top: originY + row * rowH + 20 });
  console.log(p.label, '->', meta.width, 'x', meta.height);
}

const labelSvg = `<svg width="${W}" height="${canvasH}" xmlns="http://www.w3.org/2000/svg">
  <text x="60" y="48" font-family="Helvetica, Arial, sans-serif" font-size="26" font-weight="700" fill="#111">pdf-n-up: rotated source pages lose their orientation</text>
  <text x="60" y="80" font-family="Helvetica, Arial, sans-serif" font-size="17" fill="#444">rotated.pdf (pages 2 and 4) imposed 2-up - left: how the page displays, right: what the downloaded sheet contains</text>
  ${panels.map((p, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 60 + col * cellW;
    const y = originY + row * rowH - 6;
    return `<text x="${x}" y="${y}" font-family="Helvetica, Arial, sans-serif" font-size="16" font-weight="600" fill="${i % 2 ? '#b02020' : '#173267'}">${p.label.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`;
  }).join('\n  ')}
</svg>`;

await sharp({ create: { width: W, height: canvasH, channels: 4, background: '#ffffff' } })
  .composite([...composites, { input: Buffer.from(labelSvg), left: 0, top: 0 }])
  .png()
  .toFile(OUT);
console.log('wrote', OUT);
