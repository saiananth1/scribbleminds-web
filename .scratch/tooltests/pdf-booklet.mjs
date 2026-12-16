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
  fs.writeFileSync(filePath, out);
}

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/PDF Saddle-Stitch Booklet/i.test(h) || /Booklet/i.test(h), `heading mentions PDF Booklet: ${h}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose PDF/i.test(bodyText), 'Choose PDF control visible');
  t.assert(/Impose Booklet/i.test(bodyText), 'Impose Booklet primary action visible');
  t.assert(/booklet|folding|duplex|saddle/i.test(bodyText), 'booklet/folding description visible');

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  // Primary real use case with OWN realistic input (not Try sample):
  // a customer's 4-page zine, one distinct heading per page.
  const pageTexts = [
    'Booklet Cover Page One',
    'Inside Story Page Two',
    'Inside Story Page Three',
    'Back Cover Page Four',
  ];
  const customPath = path.join(process.cwd(), '.scratch', 'fixtures', 'custom-booklet-zine.pdf');
  writePdf(customPath, pageTexts);
  t.note(`wrote custom 4-page fixture: ${customPath} bytes=${fs.statSync(customPath).size}`);

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(800);

  const afterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after upload snippet: ${afterUpload.replace(/\s+/g, ' ').slice(0, 500)}`);
  t.assert(/custom-booklet-zine\.pdf/i.test(afterUpload), 'uploaded filename custom-booklet-zine.pdf shown in UI');

  await t.clickButton(/Impose Booklet/i);
  // NOTE: [data-wb-output] contains placeholder text before running, so
  // t.waitSettled() returns instantly on it. Poll for the real result instead.
  let settled = { kind: 'timeout', output: '' };
  for (let i = 0; i < 90; i++) {
    // Result meta for download-only tools lives in [data-wb-meta], not [data-wb-output]
    const curOut = await t.page.evaluate(() => {
      const meta = document.querySelector('[data-wb-meta]');
      const stage = document.querySelector('[data-wb-output]');
      return [meta ? (meta.textContent || '').trim() : '', stage ? (stage.textContent || '').trim() : ''].join(' | ');
    }).catch(() => '');
    const hasDl = await t.page.evaluate(() => [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')))).catch(() => false);
    const curErr = await t.errorText().catch(() => '');
    if (curErr) { settled = { kind: 'error', error: curErr, output: curOut }; break; }
    if (/Imposed \d+ source page/i.test(curOut) || hasDl) { settled = { kind: 'output', output: curOut }; break; }
    if (i % 10 === 0) t.note(`poll ${i}: out=${curOut.slice(0, 120)} hasDl=${hasDl}`);
    await t.page.waitForTimeout(500);
  }
  t.note(`settled: ${settled.kind} output=${(settled.output || '').slice(0, 400)}${settled.kind === 'error' ? ' err=' + settled.error : ''}`);
  t.assert(settled.kind === 'output', `tool produced output (kind=${settled.kind}${settled.kind === 'error' ? ' err=' + settled.error : ''})`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error after impose${err ? ': ' + err : ''}`);

  const out = (await t.page.evaluate(() => {
    const meta = document.querySelector('[data-wb-meta]');
    return meta ? (meta.textContent || '').trim() : '';
  }).catch(() => '')) || settled.output || '';
  t.note(`output text: ${out.slice(0, 400)}`);
  // 4 source pages, no padding needed, saddle-stitch => exactly 2 landscape sheets
  t.assert(/Imposed 4 source page\(s\) onto 2 sheet\(s\)/i.test(out), `output meta says imposed 4 source pages onto 2 sheets: ${out.slice(0, 200)}`);

  const hasDownload = await t.page.evaluate(() => {
    return [...document.querySelectorAll('a')].some((a) => /download/i.test(a.textContent || '') && ((a).hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:')));
  }).catch(() => false);
  t.assert(hasDownload, 'download link present after run');

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clickable');

  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  t.assert(saved.some((d) => d.bytes > 0), 'download non-empty');
  t.assert(saved.some((d) => d.magic === 'pdf'), `download magic is pdf (${saved.map((d) => d.magic).join(',')})`);
  t.assert(saved.some((d) => d.name === 'custom-booklet-zine-booklet.pdf'), `download filename is custom-booklet-zine-booklet.pdf (${saved.map((d) => d.name).join(',')})`);
  t.assert(saved.some((d) => d.bytes > 800), `download size plausible >800 bytes (${saved.map((d) => d.bytes).join(',')})`);

  // Semantic verification of downloaded PDF bytes: pdf-lib stores the Pages
  // tree in a compressed object stream, so inflate every Flate stream.
  const dl = saved.find((d) => d.magic === 'pdf');
  if (dl) {
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'pdf-booklet', dl.name);
    const buf = fs.readFileSync(dest);
    const text = buf.toString('latin1');
    let decoded = '';
    for (const m of text.matchAll(/stream\r?\n([\s\S]*?)endstream/g)) {
      let data = Buffer.from(m[1], 'latin1');
      if (data.length && data[data.length - 1] === 10) data = data.subarray(0, data.length - 1);
      if (data.length && data[data.length - 1] === 13) data = data.subarray(0, data.length - 1);
      try { decoded += zlib.inflateSync(data).toString('latin1') + '\n'; } catch { /* plain stream, skip */ }
    }
    const mediaBoxes = decoded.split('/MediaBox [ 0 0 842 595 ]').length - 1;
    const leftSlots = decoded.split('1 0 0 1 12 ').length - 1;
    const rightSlots = decoded.split('1 0 0 1 433 ').length - 1;
    const plainCount = pageTexts.filter((s) => text.includes(s) || decoded.includes(s)).length;
    t.note(`pdf semantic: decodedLen=${decoded.length} count2=${decoded.includes('/Count 2')} mediaBox842x595=${mediaBoxes} leftSlots=${leftSlots} rightSlots=${rightSlots} headings=${plainCount}/4`);
    t.assert(text.startsWith('%PDF'), 'downloaded file starts with %PDF header');
    t.assert(/\/Count 2\b/.test(decoded), 'downloaded PDF Pages /Count 2 (exactly 2 booklet sheets, found in inflated object stream)');
    t.assert(mediaBoxes === 2, `both sheets are landscape 842x595 MediaBox (found ${mediaBoxes})`);
    t.assert(leftSlots >= 2 && rightSlots >= 2, `each sheet has left (x=12) and right (x=433) imposed slots (left=${leftSlots} right=${rightSlots})`);
    t.assert(plainCount === 4, `all 4 source page headings present in imposed PDF (${plainCount}/4: ${pageTexts.join(' | ')})`);
  }
}
