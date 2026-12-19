import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/flatten-pdf';
const DL = path.join(OUT, 'downloads');
const R = path.join(OUT, 'render');
fs.mkdirSync(R, { recursive: true });

const pairs = [
  ['acroform.pdf', 'acroform.pdf_form__acroform-flattened.pdf'],
  ['filled-form.pdf', 'filled-form.pdf_form__filled-form-flattened.pdf'],
  ['annotations.pdf', 'annotations.pdf_form__annotations-flattened.pdf'],
  ['nested-form.pdf', 'nested-form.pdf_form__nested-form-flattened.pdf'],
];

for (const [srcName, outName] of pairs) {
  const src = path.join(OUT, 'fixtures', srcName) === path.join(OUT, 'fixtures', srcName) ? path.join(OUT, 'fixtures', srcName) : srcName;
  const srcPath = srcName === 'acroform.pdf' ? '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/acroform.pdf' : src;
  const outPath = path.join(DL, outName);
  if (!fs.existsSync(outPath)) { console.log('missing', outName); continue; }
  const a = path.join(R, srcName + '-src.png');
  const b = path.join(R, outName + '-out.png');
  for (const [pdf, png] of [[srcPath, a], [outPath, b]]) {
    try { execFileSync('sips', ['-s', 'format', 'png', pdf, '--out', png], { stdio: 'ignore' }); } catch (e) { console.log('sips fail', pdf, String(e).slice(0, 120)); }
  }
  if (!fs.existsSync(a) || !fs.existsSync(b)) { console.log('render missing for', srcName); continue; }
  const ia = await sharp(a).raw().toBuffer({ resolveWithObject: true });
  const ib0 = await sharp(b).resize(ia.info.width, ia.info.height, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  let diff = 0; let total = 0; const ch = Math.min(ia.info.channels, ib0.info.channels);
  for (let i = 0; i < ia.data.length; i += ia.info.channels) {
    for (let c = 0; c < ch; c++) {
      const d = Math.abs(ia.data[i + c] - ib0.data[i + c]);
      if (d > 24) diff++;
      total++;
    }
  }
  const ratio = diff / total;
  console.log(JSON.stringify({ srcName, outName, dims: [ia.info.width, ia.info.height], diffChannelRatio: Number(ratio.toFixed(5)) }));
  if (ratio > 0.01) {
    const diffImg = path.join(R, `diff-${srcName}.png`);
    await sharp(b).resize(ia.info.width, ia.info.height, { fit: 'fill' }).png().toFile(diffImg);
    console.log('big diff, saved', diffImg);
  }
}
