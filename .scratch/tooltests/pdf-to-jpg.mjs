import fs from 'node:fs';
import path from 'node:path';

function writePdf(filePath, pagesText) {
  const objects = [];
  const add = (body) => { objects.push(body); return objects.length; };
  const pageIds = []; const contentIds = [];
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
  objects.forEach((body, i) => { offsets.push(Buffer.byteLength(out)); out += `${i + 1} 0 obj\n${body}\nendobj\n`; });
  const xrefPos = Buffer.byteLength(out);
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  fs.writeFileSync(filePath, out);
}

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/convert pdf to jpg/i.test(h), `heading is Convert PDF to JPG: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'PDF file input present');
  t.note(`file inputs=${fileCount}`);

  // Own realistic custom input: 3-page PDF with unique text, export only page 2
  const customPdf = path.join(process.cwd(), '.scratch', 'fixtures', 'custom-pdf-to-jpg-7741.pdf');
  writePdf(customPdf, [
    'QA7741JPG Alpha page one invoice',
    'QA7741JPG Bravo page two ONLY',
    'QA7741JPG Charlie page three chart',
  ]);
  t.assert(fs.existsSync(customPdf) && fs.statSync(customPdf).size > 500, `custom PDF generated (${fs.existsSync(customPdf) ? fs.statSync(customPdf).size : 0} bytes)`);

  await t.uploadFirst([customPdf]);
  await t.page.waitForTimeout(1000);

  // Pages field may be in DOM from start or revealed in workspace after upload
  const pagesCount = await t.page.locator('input[name="pages"]').count();
  t.assert(pagesCount > 0, 'Pages to export field present');
  const pagesVisibleAfter = await t.page.locator('input[name="pages"]').first().isVisible().catch(() => false);
  t.note(`pages visible after upload: ${pagesVisibleAfter}`);
  t.assert(pagesVisibleAfter, 'Pages to export field visible after upload');

  // Custom parameter change: export page 2 only (not Try sample / not all pages)
  await t.fill('pages', '2');
  const pagesVal = await t.page.locator('input[name="pages"]').first().inputValue().catch(() => '');
  t.assert(pagesVal === '2', `pages field set to 2 (got ${pagesVal})`);

  // Click primary action (data-run = Convert to JPG submit) — like a customer
  // Fall back to role button if data-run missing
  let runBtn = t.page.locator('button[data-run]').first();
  if ((await runBtn.count()) === 0) {
    runBtn = t.page.getByRole('button', { name: /convert to jpg/i }).first();
  }
  t.assert(await runBtn.count() > 0, 'primary Convert button present');
  await t.page.waitForFunction(() => {
    const b = document.querySelector('button[data-run]') || [...document.querySelectorAll('button')].find((x) => /convert to jpg/i.test(x.textContent || ''));
    return b && !b.disabled;
  }, null, { timeout: 15000 }).catch(() => {});
  const enabled = await runBtn.isEnabled().catch(() => false);
  t.note(`convert button enabled: ${enabled}`);
  t.assert(enabled, 'Convert to JPG button enabled after upload');
  await runBtn.click();

  // Poll until output reflects OUR custom input (download link appears with jpg/page2), not placeholder
  let downloadLinks = 0;
  let errText = '';
  let outputText = '';
  let matchedNames = [];
  const started = Date.now();
  while (Date.now() - started < 45000) {
    errText = await t.errorText();
    if (errText) break;
    const info = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      const matched = anchors.filter((a) => {
        const href = a.getAttribute('href') || '';
        const txt = a.textContent || '';
        const dlAttr = a.getAttribute('download') || '';
        return (href.startsWith('blob:') || a.hasAttribute('download')) && /jpg|jpeg|download/i.test(txt + ' ' + href + ' ' + dlAttr);
      });
      return { count: matched.length, names: matched.map((a) => (a.getAttribute('download') || a.textContent || '').trim().slice(0, 120)) };
    }).catch(() => ({ count: 0, names: [] }));
    downloadLinks = info.count;
    matchedNames = info.names;
    outputText = await t.outputText();
    const bodyHasResult = await t.page.evaluate(() => /page[- ]?2|\.jpg|download/i.test(document.body.innerText || '')).catch(() => false);
    if (downloadLinks >= 1 && bodyHasResult) break;
    await t.page.waitForTimeout(600);
  }
  t.note(`poll done links=${downloadLinks} names=${JSON.stringify(matchedNames)} error=${errText} output=${(outputText || '').slice(0, 400)}`);
  const bodyText = await t.page.evaluate(() => (document.body.innerText || '').slice(0, 2000)).catch(() => '');
  t.note(`body snippet: ${bodyText.replace(/\s+/g, ' ').slice(0, 800)}`);
  t.assert(!errText, `no tool error${errText ? `: ${errText}` : ''}`);
  t.assert(downloadLinks >= 1, `download link appeared for exported JPG (count=${downloadLinks})`);
  t.assert(downloadLinks === 1, `exactly one JPG for page-2-only export (count=${downloadLinks})`);

  if (!downloadLinks) return;

  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(1000);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1, 'at least one download captured');
  if (saved.length) {
    const d = saved[0];
    t.assert(d.bytes > 1000, `download non-empty (${d.bytes} bytes)`);
    t.assert(d.magic === 'jpeg', `download magic is jpeg (got ${d.magic})`);
    t.assert(/\.jpe?g$/i.test(d.name), `download filename ends .jpg/.jpeg (${d.name})`);
    try {
      const buf = fs.readFileSync(path.join(process.cwd(), '.scratch', 'downloads', 'pdf-to-jpg', d.name));
      t.assert(buf[0] === 0xff && buf[1] === 0xd8, `JPEG SOI marker FF D8 present`);
      // JPEG SOF0/SOF2 parse for dimensions: scan for FF C0/C2
      let w = 0, ht = 0;
      for (let i = 0; i < buf.length - 9; i++) {
        if (buf[i] === 0xff && (buf[i + 1] === 0xc0 || buf[i + 1] === 0xc2)) {
          ht = buf.readUInt16BE(i + 5); w = buf.readUInt16BE(i + 7); break;
        }
      }
      t.note(`JPEG dimensions ${w}x${ht}`);
      t.assert(w >= 800 && w <= 1400 && ht >= 1200 && ht <= 2000, `JPEG dimensions plausible for A4 page at 2x (${w}x${ht})`);
      t.assert(buf.length > 5000, `JPEG is rendered content not blank tiny file (${buf.length} bytes)`);
      t.assert(buf[buf.length - 2] === 0xff && buf[buf.length - 1] === 0xd9, 'JPEG EOI marker FF D9 present');
    } catch (e) {
      t.assert(false, `could not inspect downloaded JPG: ${e}`);
    }
  }
}
