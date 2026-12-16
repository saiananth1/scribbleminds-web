import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function writePdf(filePath, pagesText) {
  const objects = [];
  const add = (body) => { objects.push(body); return objects.length; };
  const pageIds = [];
  const contentIds = [];
  let nextId = 4;
  for (let i = 0; i < pagesText.length; i++) { pageIds.push(nextId++); contentIds.push(nextId++); }
  add(`<< /Type /Catalog /Pages 2 0 R >>`);
  add(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pagesText.length} >>`);
  add(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`);
  pagesText.forEach((text, i) => {
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${contentIds[i]} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`);
    const safe = text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
    const stream = `BT /F1 24 Tf 56 760 Td (${safe}) Tj ET`;
    add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  let out = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefPos = Buffer.byteLength(out);
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, out);
}

function pdfHaystack(buf) {
  let hay = buf.toString('latin1');
  // Try inflating any Flate streams pdf-lib may have produced, append.
  const re = /stream\r?\n/g;
  let m;
  while ((m = re.exec(hay)) !== null) {
    const start = m.index + m[0].length;
    const end = hay.indexOf('endstream', start);
    if (end < 0) continue;
    const streamBuf = buf.subarray(start, end);
    // trim trailing newline before endstream
    for (const fn of [zlib.inflateSync, zlib.unzipSync]) {
      try { hay += '\n' + fn(streamBuf).toString('latin1'); break; } catch {}
    }
  }
  return hay;
}

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/Delete PDF Pages/i.test(h), `heading is Delete PDF Pages: ${h}`);

  const chooseCount = await t.page.getByRole('button', { name: /Choose PDF/i }).count();
  t.assert(chooseCount > 0, 'Choose PDF button present');
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'file input present');

  // Custom realistic 3-page input (own, not Try sample)
  const customPath = path.join(process.cwd(), '.scratch/tooltests/custom-delete-input.pdf');
  writePdf(customPath, ['KEEP ALPHA PAGE ONE', 'DELETE BRAVO PAGE TWO', 'KEEP CHARLIE PAGE THREE']);
  t.note(`custom input: ${customPath}`);

  await t.uploadFirst(customPath);

  // Poll until workspace reflects OUR 3-page file (not placeholder)
  let statusText = '';
  try {
    await t.page.waitForFunction(() => {
      const s = document.querySelector('[data-status]');
      const list = document.querySelector('[data-list]');
      return s && /3 pages/.test(s.textContent || '') && list && list.querySelectorAll('li').length >= 3;
    }, null, { timeout: 30000 });
  } catch (e) { t.note(`wait3 failed: ${e.message}`); }
  statusText = await t.page.locator('[data-status]').first().textContent().catch(() => '');
  t.note(`status after upload: ${statusText}`);
  t.assert(/custom-delete-input\.pdf/.test(statusText || '') && /3 pages/.test(statusText || ''), `status shows custom 3-page file: ${statusText}`);

  const cbCount = await t.page.locator('[data-list] input[type="checkbox"]').count();
  t.assert(cbCount === 3, `3 page checkboxes listed, got ${cbCount}`);

  // Select page 2 to delete (customer clicks its checkbox)
  const cb2 = t.page.getByRole('checkbox', { name: /Select page 2/i }).first();
  t.assert(await cb2.count() > 0, 'Select page 2 checkbox present');
  await cb2.check();
  await t.page.waitForFunction(() => {
    const s = document.querySelector('[data-status]');
    return s && /1 of 3 pages selected/.test(s.textContent || '');
  }, null, { timeout: 10000 }).catch(() => {});
  statusText = await t.page.locator('[data-status]').first().textContent().catch(() => '');
  t.note(`status after checking page2: ${statusText}`);
  t.assert(/1 of 3 pages selected/.test(statusText || ''), `status 1 of 3 selected: ${statusText}`);

  // Primary action
  await t.clickButton('Delete selected pages');

  // Poll until real result link for our file appears
  let dlReady = false;
  try {
    await t.page.waitForFunction(() => {
      const a = document.querySelector('[data-downloads] a[download]');
      return a && /-pages-deleted\.pdf/.test(a.getAttribute('download') || a.textContent || '');
    }, null, { timeout: 30000 });
    dlReady = true;
  } catch (e) { t.note(`wait download failed: ${e.message}`); }
  const err = await t.errorText().catch(() => '');
  t.note(`errorText: ${err}`);
  t.assert(dlReady, 'Download link for *-pages-deleted.pdf appeared');
  t.assert(!err, `no tool error after delete: ${err}`);

  const resultsText = await t.page.locator('[data-results]').first().textContent().catch(() => '');
  t.note(`results: ${(resultsText || '').slice(0, 300)}`);
  t.assert(/custom-delete-input-pages-deleted\.pdf/.test(resultsText || ''), 'results row names custom-delete-input-pages-deleted.pdf');

  const clicked = await t.clickDownloadLink(/Download PDF/i);
  t.assert(clicked, 'clicked Download PDF link');

  const saved = await t.saveDownloads();
  t.note(`saved: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured');
  t.assert(saved.some((d) => d.bytes > 500), 'download non-empty >500 bytes');
  t.assert(saved.some((d) => d.magic === 'pdf'), `download magic pdf: ${saved.map((d) => d.magic).join(',')}`);
  t.assert(saved.some((d) => /pages-deleted\.pdf$/i.test(d.name || '')), `download filename suffix: ${saved.map((d) => d.name).join(',')}`);

  // Semantic verification of downloaded bytes
  const first = saved.find((d) => d.magic === 'pdf') || saved[0];
  if (first && first.name && first.bytes > 0) {
    const dest = path.join(process.cwd(), '.scratch/downloads/delete-pdf-pages', first.name);
    try {
      const buf = fs.readFileSync(dest);
      const hay = pdfHaystack(buf);
      t.note(`hay contains ALPHA=${hay.includes('KEEP ALPHA PAGE ONE')} BRAVO=${hay.includes('DELETE BRAVO PAGE TWO')} CHARLIE=${hay.includes('KEEP CHARLIE PAGE THREE')}`);
      t.assert(hay.includes('KEEP ALPHA PAGE ONE'), 'output keeps page1 KEEP ALPHA text');
      t.assert(hay.includes('KEEP CHARLIE PAGE THREE'), 'output keeps page3 KEEP CHARLIE text');
      t.assert(!hay.includes('DELETE BRAVO PAGE TWO'), 'output excludes deleted page2 BRAVO text');
      // Page count: /Type /Pages ... /Count N, or count /Type /Page not /Pages
      let countVal = null;
      const pagesDict = hay.match(/\/Type\s*\/Pages[^>]*?\/Count\s+(\d+)/s) || hay.match(/\/Count\s+(\d+)/);
      if (pagesDict) countVal = parseInt(pagesDict[1], 10);
      const pageObjs = (hay.match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length;
      t.note(`pdf page count parsed: Count=${countVal} pageObjs=${pageObjs}`);
      t.assert(countVal === 2 || pageObjs === 2, `output has 2 pages (Count=${countVal}, pageObjs=${pageObjs})`);
    } catch (e) {
      t.note(`semantic read failed: ${e.message}`);
      t.assert(false, `semantic read of download failed: ${e.message}`);
    }
  }
}
