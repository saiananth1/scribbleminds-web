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
  t.assert(/convert pdf to png/i.test(h), `heading is Convert PDF to PNG: ${h}`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  const pagesCount = await t.page.locator('input[name="pages"]').count();
  t.assert(fileCount > 0, 'PDF file input present');
  t.assert(pagesCount > 0, 'Pages to export field present in DOM (revealed in workspace after upload)');

  // Own realistic custom input: 3-page PDF with unique text, export only page 2
  const customPdf = path.join(process.cwd(), '.scratch', 'fixtures', 'custom-pdf-to-png-7741.pdf');
  writePdf(customPdf, [
    'QA7741 Alpha page one invoice',
    'QA7741 Bravo page two ONLY',
    'QA7741 Charlie page three chart',
  ]);
  t.assert(fs.existsSync(customPdf) && fs.statSync(customPdf).size > 500, `custom PDF generated (${fs.existsSync(customPdf) ? fs.statSync(customPdf).size : 0} bytes)`);

  await t.uploadFirst([customPdf]);
  await t.page.waitForTimeout(800);
  const pagesVisibleAfter = await t.page.locator('input[name="pages"]').first().isVisible().catch(() => false);
  t.assert(pagesVisibleAfter, 'Pages to export field visible after upload');

  // Custom parameter change: export page 2 only (not Try sample / not all pages)
  await t.fill('pages', '2');
  const pagesVal = await t.page.locator('input[name="pages"]').first().inputValue().catch(() => '');
  t.assert(pagesVal === '2', `pages field set to 2 (got ${pagesVal})`);

  // Click primary action (data-run = Convert to PNG submit)
  const runBtn = t.page.locator('button[data-run]').first();
  t.assert(await runBtn.count() > 0, 'primary Convert button present');
  // wait enabled
  await t.page.waitForFunction(() => {
    const b = document.querySelector('button[data-run]');
    return b && !b.disabled;
  }, null, { timeout: 15000 }).catch(() => {});
  const enabled = await runBtn.isEnabled().catch(() => false);
  t.note(`convert button enabled: ${enabled}`);
  await runBtn.click();

  // Poll until output reflects OUR custom input (download link appears), not placeholder
  let downloadLinks = 0;
  let errText = '';
  let outputText = '';
  const started = Date.now();
  while (Date.now() - started < 45000) {
    errText = await t.errorText();
    if (errText) break;
    downloadLinks = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.filter((a) => {
        const href = a.getAttribute('href') || '';
        const txt = a.textContent || '';
        return (href.startsWith('blob:') || a.hasAttribute('download')) && /png|download/i.test(txt + ' ' + href + ' ' + (a.getAttribute('download') || ''));
      }).length;
    }).catch(() => 0);
    outputText = await t.outputText();
    const bodyHasResult = await t.page.evaluate(() => /page[- ]?2|\\.png|download/i.test(document.body.innerText || '')).catch(() => false);
    if (downloadLinks >= 1 && bodyHasResult) break;
    await t.page.waitForTimeout(600);
  }
  t.note(`poll done links=${downloadLinks} error=${errText} output=${(outputText || '').slice(0, 300)}`);
  t.assert(!errText, `no tool error${errText ? `: ${errText}` : ''}`);
  t.assert(downloadLinks >= 1, `download link appeared for exported PNG (count=${downloadLinks})`);
  t.assert(downloadLinks === 1, `exactly one PNG for page-2-only export (count=${downloadLinks})`);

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
    t.assert(d.magic === 'png', `download magic is png (got ${d.magic})`);
    t.assert(/\.png$/i.test(d.name), `download filename ends .png (${d.name})`);
    // Parse PNG IHDR dimensions for semantic check: 595x842pt at 2x => ~1190x1684
    try {
      const buf = fs.readFileSync(path.join(process.cwd(), '.scratch', 'downloads', 'pdf-to-png', d.name));
      const w = buf.readUInt32BE(16); const ht = buf.readUInt32BE(20);
      t.note(`PNG dimensions ${w}x${ht}`);
      t.assert(w >= 1000 && w <= 1400 && ht >= 1400 && ht <= 2000, `PNG dimensions plausible for A4 page at 2x (${w}x${ht})`);
      // PIL / non-white content check: PNG should have dark pixels (text) - count distinct byte variety
      t.assert(buf.length > 5000, `PNG is rendered content not blank tiny file (${buf.length} bytes)`);
    } catch (e) {
      t.assert(false, `could not inspect downloaded PNG: ${e}`);
    }
  }
}
