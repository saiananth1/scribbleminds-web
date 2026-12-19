import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';

GlobalWorkerOptions.workerSrc = new URL('../../../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).href;

const OUT = '.scratch/pdf-audit/pdf-n-up/out';
const SRC = '.scratch/pdf-edge-corpus/files';
const norm = (s) => s.replace(/\s+/g, ' ').trim();

async function extract(file) {
  const task = getDocument({ data: new Uint8Array(fs.readFileSync(file)), disableWorkerRendering: true, stopAtErrors: false });
  const doc = await task.promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const [x0, y0, x1, y1] = page.view;
    const content = await page.getTextContent();
    const items = content.items
      .filter((it) => 'str' in it && it.str.trim())
      .map((it) => ({ text: norm(it.str), x: it.transform[4], y: it.transform[5], a: it.transform[0], b: it.transform[1], c: it.transform[2], d: it.transform[3] }));
    pages.push({ width: x1 - x0, height: y1 - y0, rotate: page.rotate, items, text: norm(items.map((it) => it.text).join(' ')) });
  }
  await task.destroy();
  return pages;
}

function markerFor(pages, i) {
  const text = pages[i].text;
  if (!text) return null;
  let len = Math.min(20, text.length);
  while (len < text.length && pages.some((p, j) => j !== i && p.text.startsWith(text.slice(0, len)))) len++;
  return text.slice(0, len);
}

function slotOf(item, perPage) {
  if (perPage === 2) return item.x < 421 ? 0 : 1;
  const col = item.x < 297.5 ? 0 : 1;
  const row = item.y >= 421 ? 0 : 1;
  return row * 2 + col;
}

const problems = [];
const files = fs.readdirSync(OUT).filter((f) => f.endsWith('.pdf')).sort();
for (const file of files) {
  const m = file.match(/^(.*)-([24])up\.pdf$/);
  if (!m) continue;
  const fixture = `${m[1]}.pdf`;
  const perPage = Number(m[2]);
  const label = `${fixture} ${perPage}-up`;
  const srcPath = path.join(SRC, fixture);
  if (!fs.existsSync(srcPath)) { problems.push(`${label}: missing source`); continue; }
  const source = await extract(srcPath);
  const n = source.length;
  const output = await extract(path.join(OUT, file));

  // strict open with pdf-lib
  try { await PDFDocument.load(fs.readFileSync(path.join(OUT, file))); }
  catch (e) { problems.push(`${label}: output does not open with pdf-lib: ${e.message}`); }

  const expectedSheets = Math.ceil(n / perPage);
  if (output.length !== expectedSheets) problems.push(`${label}: ${output.length} sheets, expected ${expectedSheets}`);
  const markers = source.map((_, i) => markerFor(source, i));
  const sheetW = perPage === 2 ? 842 : 595;
  const sheetH = perPage === 2 ? 595 : 842;

  for (let s = 0; s < Math.min(output.length, expectedSheets); s++) {
    const sheet = output[s];
    if (Math.abs(sheet.width - sheetW) > 1 || Math.abs(sheet.height - sheetH) > 1) {
      problems.push(`${label}: sheet ${s + 1} is ${Math.round(sheet.width)}x${Math.round(sheet.height)}, expected ${sheetW}x${sheetH}`);
    }
    const slotBuckets = Array.from({ length: perPage }, () => []);
    for (const item of sheet.items) slotBuckets[slotOf(item, perPage)].push(item);
    for (let k = 0; k < perPage; k++) {
      const idx = s * perPage + k;
      const got = norm(slotBuckets[k].map((it) => it.text).join(' '));
      if (idx >= n) {
        if (got) problems.push(`${label}: sheet ${s + 1} slot ${k} should be empty, got "${got.slice(0, 50)}"`);
        continue;
      }
      const expected = markers[idx];
      if (expected && !got.includes(expected)) {
        problems.push(`${label}: sheet ${s + 1} slot ${k} should hold source page ${idx + 1} ("${expected}"), got "${got.slice(0, 60)}"`);
      }
      if (!expected && got) {
        // blank source page but text appeared in its slot
        problems.push(`${label}: sheet ${s + 1} slot ${k} should be blank for source page ${idx + 1}, got "${got.slice(0, 50)}"`);
      }
      // rotation direction of text in this slot
      const rot = ((source[idx].rotate % 360) + 360) % 360;
      for (const it of slotBuckets[k]) {
        const angle = ((Math.atan2(it.b, it.a) * 180) / Math.PI + 360) % 360;
        const delta = Math.abs(((angle - rot + 540) % 360) - 180);
        if (delta > 2) {
          problems.push(`${label}: sheet ${s + 1} slot ${k} page ${idx + 1} text angle ${Math.round(angle)}°, source rotation ${rot}°`);
          break;
        }
      }
      // bounds
      const cellW = sheetW / 2;
      const cellH = sheetH / (perPage === 2 ? 1 : 2);
      const cx = (k % 2) * cellW;
      const cy = sheetH - (Math.floor(k / 2) + 1) * cellH;
      for (const it of slotBuckets[k]) {
        if (it.x < cx - 2 || it.x > cx + cellW + 2 || it.y < cy - 2 || it.y > cy + cellH + 2) {
          problems.push(`${label}: sheet ${s + 1} slot ${k} text "${it.text.slice(0, 20)}" at ${Math.round(it.x)},${Math.round(it.y)} outside slot ${Math.round(cx)},${Math.round(cy)},${Math.round(cellW)}x${Math.round(cellH)}`);
          break;
        }
      }
    }
  }
  console.log(`checked ${label}: ${n} source pages, ${output.length} sheets`);
}
console.log('\nPROBLEMS:');
console.log(problems.length ? problems.join('\n') : '(none)');
