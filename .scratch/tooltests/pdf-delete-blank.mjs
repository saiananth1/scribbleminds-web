import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function writePdf(filePath, pagesText) {
  const objects = [];
  const add = (body) => { objects.push(body); return objects.length; };
  const pageIds = []; const contentIds = []; let nextId = 4;
  for (let i = 0; i < pagesText.length; i++) { pageIds.push(nextId++); contentIds.push(nextId++); }
  add(`<< /Type /Catalog /Pages 2 0 R >>`);
  add(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pagesText.length} >>`);
  add(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`);
  pagesText.forEach((text, i) => {
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${contentIds[i]} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`);
    const safe = text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
    const stream = text ? `BT /F1 24 Tf 56 760 Td (${safe}) Tj ET` : ``;
    add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  let out = '%PDF-1.4\n'; const offsets = [0];
  objects.forEach((body, i) => { offsets.push(Buffer.byteLength(out)); out += `${i + 1} 0 obj\n${body}\nendobj\n`; });
  const xrefPos = Buffer.byteLength(out);
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  fs.writeFileSync(filePath, out);
}

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading=${h}`);
  t.assert(/PDF Delete Blank/i.test(h || ''), `heading is PDF Delete Blank: ${h}`);

  const hasFile = await t.page.locator('input[type="file"]').count();
  t.assert(hasFile > 0, 'file input present');
  const hasMode = await t.page.locator('select[name="mode"]').count();
  t.assert(hasMode > 0, 'mode select present');
  const modeOptions = await t.page.locator('select[name="mode"] option').allTextContents();
  t.note(`mode options=${modeOptions.join(',')}`);
  t.assert(modeOptions.some(s => /blank/i.test(s)) && modeOptions.some(s => /ranges/i.test(s)), `mode has blank+ranges: ${modeOptions.join(',')}`);
  const hasPages = await t.page.locator('input[name="pages"]').count();
  t.assert(hasPages > 0, 'pages input present');

  // Custom realistic PDF: page1 invoice, page2 truly blank, page3 thanks
  const customPath = path.join(t.fixtures, 'custom-delete-blank-qa.pdf');
  writePdf(customPath, ['Invoice 4821 dated 2026-12-01 amount due 1840', '', 'Thank you for your payment - Scribbleminds']);
  t.note(`custom pdf=${customPath} bytes=${fs.statSync(customPath).size}`);

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(600);
  const bodyAfterUpload = await t.page.evaluate(() => document.body.innerText.slice(0, 2000));
  t.note(`after upload body snippet=${bodyAfterUpload.replace(/\s+/g,' ').slice(0,400)}`);

  // Ensure blank mode (primary use case)
  await t.fill('mode', 'blank');
  t.assert((await t.page.locator('select[name="mode"]').inputValue()) === 'blank', 'mode=blank selected');

  await t.clickButton(/PDF Delete Blank/);

  // Poll until meta reflects OUR custom input (3 -> 2), not placeholder.
  // Meta is in [data-wb-meta]; [data-wb-output] shows a placeholder for download-only results.
  let output = '';
  let meta = '';
  let err = '';
  const start = Date.now();
  while (Date.now() - start < 45000) {
    err = await t.errorText();
    if (err) break;
    meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
    const body = await t.page.evaluate(() => document.body.innerText);
    if (/3\s*→\s*2/.test(meta || '') || /page\(s\) kept/.test(meta || '')) { output = meta; break; }
    if (/3\s*→\s*2/.test(body)) { output = body; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`meta=${(meta||'').replace(/\s+/g,' ').slice(0,500)} err=${err}`);
  if (!output) output = meta || '';
  t.assert(!err, `no tool error${err ? ': '+err : ''}`);
  t.assert(/3\s*→\s*2/.test(output) || /3\s*->\s*2/.test(output), `output shows 3 → 2 pages kept (blank middle deleted): ${output.slice(0,200)}`);
  t.assert(/page\(s\) kept/i.test(output), 'output says page(s) kept');

  const clicked = await t.clickDownloadLink(/Download/i);
  t.assert(clicked, 'download link clicked');
  const saved = await t.saveDownloads();
  t.note(`downloads=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured');
  if (saved.length) {
    t.assert(saved[0].bytes > 0, `download non-empty bytes=${saved[0].bytes}`);
    t.assert(saved[0].magic === 'pdf', `download magic pdf: ${saved[0].magic} name=${saved[0].name}`);
    t.assert(/-cleaned\.pdf$/i.test(saved[0].name), `download name *-cleaned.pdf: ${saved[0].name}`);
    // Semantic page-count check on downloaded bytes
    try {
      const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'pdf-delete-blank', saved[0].name);
      const buf = fs.readFileSync(dlPath);
      const txt = buf.toString('latin1');
      // pdf-lib puts Pages/Catalog/Page dicts in a Flate object stream - inflate all streams
      let inflated = '';
      const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
      let m;
      while ((m = streamRe.exec(txt)) !== null) {
        try { inflated += zlib.inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1') + '\n'; } catch { /* plain content stream */ }
      }
      const combined = txt + '\n' + inflated;
      const countMatch = combined.match(/\/Count\s+(\d+)/);
      const pageObjs = (combined.match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length;
      t.note(`downloaded /Count=${countMatch?.[1]} /Type/Page objs=${pageObjs} bytes=${buf.length} head=${txt.slice(0,20)}`);
      t.assert((countMatch && countMatch[1] === '2') || pageObjs === 2, `downloaded PDF has 2 pages (Count=${countMatch?.[1]}, PageObjs=${pageObjs})`);
      t.assert(/Invoice 4821/.test(combined) && /Thank you for your payment/.test(combined), 'downloaded PDF retains both kept pages (Invoice + Thank you), blank middle gone');
    } catch (e) {
      t.assert(false, `reading downloaded pdf failed: ${String(e).slice(0,200)}`);
    }
  }
}
