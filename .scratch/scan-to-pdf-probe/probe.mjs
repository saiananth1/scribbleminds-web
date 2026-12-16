// Probe for scan-to-pdf landing example. Mirrors src/tools/pdf/image-pdf.ts
// fixed-paper branch (scan default: A4 portrait, 18pt inset) with pdf-lib.
// Generates the two published synthetic test photos (NOT camera captures).
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { mkdir, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const outDir = path.join(root, 'public/examples/scan-to-pdf');
await mkdir(outDir, { recursive: true });

// Synthetic "page photo" 1: portrait 600x800, pale page with dark text-like bars.
function portraitRaw() {
  const w = 600, h = 800;
  const data = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 3;
    let r = 250, g = 248, b = 240; // page paper
    if (y > 60 && y < 92 && x > 60 && x < 360) { r = 30; g = 40; b = 50; } // heading bar
    else if (y >= 120 && y < 760 && x > 60 && x < 540) {
      const row = Math.floor((y - 120) / 28);
      const lineH = (y - 120) % 28;
      if (lineH < 10 && row < 20 && x < 540 - (row % 4) * 55) { r = 90; g = 90; b = 95; }
    }
    if (x < 8 || y < 8 || x >= w - 8 || y >= h - 8) { r = 190; g = 180; b = 160; } // table edge hint
    data[i] = r; data[i + 1] = g; data[i + 2] = b;
  }
  return { data, info: { width: w, height: h, channels: 3 } };
}
// Synthetic "receipt photo" 2: landscape 800x400, white with horizontal total bar.
function landscapeRaw() {
  const w = 800, h = 400;
  const data = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 3;
    let r = 252, g = 252, b = 250;
    if (y > 40 && y < 66 && x > 48 && x < 300) { r = 30; g = 60; b = 90; }
    else if (y >= 96 && y < 300 && x > 48 && x < 752) {
      const row = Math.floor((y - 96) / 26), lineH = (y - 96) % 26;
      if (lineH < 9 && x < 752 - (row % 3) * 80) { r = 100; g = 100; b = 105; }
    }
    if (y > 320 && y < 352 && x > 48 && x < 752) { r = 30; g = 60; b = 90; }
    data[i] = r; data[i + 1] = g; data[i + 2] = b;
  }
  return { data, info: { width: w, height: h, channels: 3 } };
}

const p1 = await sharp(portraitRaw().data, { raw: portraitRaw().info }).jpeg({ quality: 92 }).toBuffer();
const p2 = await sharp(landscapeRaw().data, { raw: landscapeRaw().info }).jpeg({ quality: 92 }).toBuffer();
await writeFile(path.join(outDir, 'page-photo.jpg'), p1);
await writeFile(path.join(outDir, 'receipt-photo.jpg'), p2);
console.log('page-photo.jpg', p1.length, await sharp(p1).metadata().then(m => `${m.width}x${m.height} ${m.format}`));
console.log('receipt-photo.jpg', p2.length, await sharp(p2).metadata().then(m => `${m.width}x${m.height} ${m.format}`));

// Fixed A4 portrait math from image-pdf.ts: base [595.28,841.89], margin 18.
function fitFixed(imgW, imgH, base = [595.28, 841.89], margin = 18) {
  const scale = Math.min((base[0] - margin * 2) / imgW, (base[1] - margin * 2) / imgH);
  const width = imgW * scale, height = imgH * scale;
  return { scale: +scale.toFixed(6), drawn: [Math.round(width*100)/100, Math.round(height*100)/100],
    x: Math.round(((base[0]-width)/2)*100)/100, y: Math.round(((base[1]-height)/2)*100)/100, page: base };
}
console.log('portrait 600x800 on A4 portrait:', fitFixed(600, 800));
console.log('landscape 800x400 on A4 portrait:', fitFixed(800, 400));

// Replicate imagesToPdf fixed branch, scan=true.
const pdf = await PDFDocument.create();
for (const [bytes, iw, ih] of [[p1,600,800],[p2,800,400]]) {
  const image = await pdf.embedJpg(bytes);
  const base = [595.28, 841.89]; const margin = 18;
  const scale = Math.min((base[0]-margin*2)/image.width, (base[1]-margin*2)/image.height);
  const width = image.width*scale, height = image.height*scale;
  const page = pdf.addPage(base);
  page.drawImage(image, { width, height, x:(page.getWidth()-width)/2, y:(page.getHeight()-height)/2 });
}
const out = await pdf.save();
await writeFile(path.join(root, '.scratch/scan-to-pdf-probe/probe-scan.pdf'), out);
const check = await PDFDocument.load(out);
console.log('probe pages:', check.getPages().map(p=>[Math.round(p.getWidth()), Math.round(p.getHeight()), p.getWidth(), p.getHeight()]));
console.log('probe pdf bytes:', out.length);
