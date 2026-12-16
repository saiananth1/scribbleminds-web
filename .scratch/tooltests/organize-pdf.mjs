import fs from 'node:fs';
import path from 'node:path';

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
    const stream = `BT /F1 20 Tf 56 760 Td (${safe}) Tj ET`;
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
  const h = await t.heading();
  t.note(`heading=${h}`);
  t.assert(/Reorder PDF Pages/i.test(h || ''), `heading is Reorder PDF Pages: ${h}`);
  const chooseCount = await t.page.getByRole('button', { name: 'Choose PDF' }).count();
  t.assert(chooseCount > 0, 'Choose PDF control present');
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'file input present');

  // Own realistic 3-page input with unique markers
  const customPath = path.join(t.fixtures, 'custom-organize-qa7741.pdf');
  writePdf(customPath, [
    'ALPHA-7741 first page',
    'BRAVO-7741 second page',
    'CHARLIE-7741 third page',
  ]);
  t.note(`custom=${customPath}`);

  await t.uploadFirst(customPath);

  // Poll until 3 pages listed and Move page 1 down enabled (avoid waitSettled false-positive)
  let loaded = false;
  for (let i = 0; i < 60; i++) {
    const body = await t.page.locator('body').innerText().catch(() => '');
    const btn = t.page.getByRole('button', { name: 'Move page 1 down' });
    const enabled = (await btn.count().catch(() => 0)) > 0 ? await btn.first().isEnabled().catch(() => false) : false;
    if (body.includes('Page 3') && body.includes('custom-organize-qa7741.pdf') && enabled) { loaded = true; break; }
    if (body.includes('Page 1') && body.includes('Page 2') && body.includes('Page 3') && enabled) { loaded = true; break; }
    await t.page.waitForTimeout(500);
  }
  const bodyAfterUpload = await t.page.locator('body').innerText();
  t.note(`afterUpload snippet=${bodyAfterUpload.split('Pages and preview')[1]?.slice(0, 600) || bodyAfterUpload.slice(0, 600)}`);
  t.assert(loaded, 'custom 3-page PDF loaded, Page 3 listed and Move page 1 down enabled');
  t.assert(/3 pages/.test(bodyAfterUpload), 'shows 3 pages for custom PDF');

  // Customer primary action: move page 1 down one position -> order 2,1,3
  await t.page.getByRole('button', { name: 'Move page 1 down' }).click();
  let moved = false;
  for (let i = 0; i < 40; i++) {
    const body = await t.page.locator('body').innerText().catch(() => '');
    if (body.includes('Position 1') && body.includes('Page 2') && body.includes('Page 1 moved to position 2')) { moved = true; break; }
    await t.page.waitForTimeout(400);
  }
  const bodyAfterMove = await t.page.locator('body').innerText();
  t.note(`afterMove=${bodyAfterMove.split('Pages and preview')[1]?.slice(0, 600)}`);
  t.assert(moved, 'Move page 1 down reordered list: Position 1 is Page 2 and status Page 1 moved to position 2');

  // Save page order (primary action)
  await t.clickButton('Save page order');
  let ready = false;
  for (let i = 0; i < 60; i++) {
    const body = await t.page.locator('body').innerText().catch(() => '');
    const dlCount = await t.page.getByRole('link', { name: /Download PDF/i }).count().catch(() => 0);
    if (body.includes('Your PDF is ready to download') && dlCount > 0) { ready = true; break; }
    await t.page.waitForTimeout(500);
  }
  const bodyAfterSave = await t.page.locator('body').innerText();
  t.note(`afterSave=${bodyAfterSave.split('Pages and preview')[1]?.slice(0, 800)}`);
  t.assert(ready, 'Save page order produced ready-to-download result with Download PDF link');
  t.assert(bodyAfterSave.includes('custom-organize-qa7741-reordered.pdf'), 'result filename is custom-organize-qa7741-reordered.pdf');

  const err = await t.errorText();
  t.assert(!err, `no tool error after save: ${err}`);

  const clicked = await t.clickDownloadLink(/Download PDF/);
  t.assert(clicked, 'Download PDF link clickable');
  await t.page.waitForTimeout(1200);
  const saved = await t.saveDownloads();
  t.note(`saved=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (saved.length) {
    t.assert(saved[0].bytes > 0, `download non-empty bytes=${saved[0].bytes}`);
    t.assert(saved[0].magic === 'pdf', `download magic is pdf: ${saved[0].magic}`);
    t.assert(/reordered\.pdf$/i.test(saved[0].name), `download name reordered pdf: ${saved[0].name}`);
    // Semantic: read downloaded PDF bytes, page-content streams appear in reordered order 2,1,3
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'organize-pdf', saved[0].name);
    const buf = fs.readFileSync(dlPath);
    const text = buf.toString('latin1');
    const iAlpha = text.indexOf('ALPHA-7741');
    const iBravo = text.indexOf('BRAVO-7741');
    const iCharlie = text.indexOf('CHARLIE-7741');
    t.note(`indices alpha=${iAlpha} bravo=${iBravo} charlie=${iCharlie}`);
    t.assert(iAlpha >= 0 && iBravo >= 0 && iCharlie >= 0, 'all three custom page markers present in downloaded PDF');
    t.assert(iBravo >= 0 && iAlpha > iBravo, 'BRAVO (page2) before ALPHA (page1) in downloaded PDF after Move down');
    t.assert(iCharlie > iAlpha, 'CHARLIE (page3) after ALPHA in downloaded PDF (expected order 2,1,3)');
  }
}
