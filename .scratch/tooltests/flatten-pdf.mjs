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
  return Buffer.byteLength(out);
}

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Flatten PDF/i.test(heading), `heading is Flatten PDF: ${heading}`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body0 snippet: ${body0.slice(0, 1000).replace(/\n+/g, ' | ')}`);
  t.assert(/Choose PDF/i.test(body0), 'page shows Choose PDF upload control');
  t.assert(/Flattening mode/i.test(body0), 'page shows Flattening mode control');
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, `file input present (found ${fileCount})`);

  // PRIMARY real use case with OWN realistic input: custom 2-page report PDF,
  // distinct from harness sample.pdf. Marker PageAlpha7741 / PageBeta7741.
  // Default form mode requires AcroForm fields (this PDF has none, by design
  // it would error with guidance), so customer chooses image mode for a static copy.
  const customName = 'flatten-qa-report-7741.pdf';
  const customPath = path.join(t.fixtures, customName);
  const inBytes = writePdf(customPath, [
    'Flatten QA Invoice PageAlpha7741',
    'Flatten QA Invoice PageBeta7741',
  ]);
  t.note(`custom pdf: ${customPath} bytes=${inBytes}`);
  t.assert(inBytes > 500, `custom pdf plausible size (${inBytes})`);
  const hdr = fs.readFileSync(customPath).subarray(0, 4).toString();
  t.assert(hdr === '%PDF', `custom input is a real PDF (magic ${hdr})`);
  t.assert(fs.readFileSync(customPath, 'latin1').includes('PageAlpha7741'), 'custom input contains PageAlpha7741 marker before flatten');

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(800);

  const body1 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after upload snippet: ${body1.slice(0, 1200).replace(/\n+/g, ' | ')}`);
  t.assert(body1.includes(customName), 'uploaded filename shown in workspace');

  // Custom setting: switch mode form -> image ("Render pages as images")
  let imageChecked = false;
  let formWasDefault = false;
  for (let i = 0; i < 40; i++) {
    const hasImage = await t.page.getByRole('radio', { name: /Render pages as images/i }).count().catch(() => 0);
    if (hasImage >= 1) break;
    await t.page.waitForTimeout(500);
  }
  try {
    formWasDefault = await t.page.getByRole('radio', { name: /Make form entries permanent/i }).isChecked().catch(() => false);
  } catch {}
  try {
    await t.page.getByRole('radio', { name: /Render pages as images/i }).check({ timeout: 10000 });
    imageChecked = await t.page.getByRole('radio', { name: /Render pages as images/i }).isChecked().catch(() => false);
  } catch (e) {
    t.note(`check image radio failed: ${String(e.message || e).slice(0, 300)}`);
    // fallback: click label text
    try {
      await t.page.locator('label').filter({ hasText: /Render pages as images/i }).first().click({ timeout: 5000 });
      await t.page.waitForTimeout(500);
      imageChecked = await t.page.getByRole('radio', { name: /Render pages as images/i }).isChecked().catch(() => false);
    } catch (e2) { t.note(`label click failed: ${String(e2.message || e2).slice(0, 200)}`); }
  }
  t.note(`formWasDefault=${formWasDefault} imageChecked=${imageChecked}`);
  t.assert(imageChecked, 'custom image mode selected (not default form mode)');

  // Run the way a customer would: click primary Flatten PDF button
  let clicked = false;
  try {
    await t.page.getByRole('button', { name: 'Flatten PDF', exact: true }).first().click({ timeout: 10000 });
    clicked = true;
  } catch (e) {
    t.note(`exact Flatten PDF click failed: ${String(e.message || e).slice(0, 300)}`);
    try { await t.clickButton(/Flatten PDF/i); clicked = true; } catch (e2) { t.note(`clickButton failed: ${String(e2.message || e2).slice(0, 200)}`); }
  }
  t.assert(clicked, 'clicked Flatten PDF primary button');

  // Poll until result reflects OUR custom input (flattened filename + download link), not placeholder
  let hasDownload = false;
  let body2 = '';
  let lastErr = '';
  for (let i = 0; i < 240; i++) {
    const snap = await t.page.evaluate(() => {
      const links = [...document.querySelectorAll('a')];
      const dl = links.some((a) => /Download PDF/i.test(a.textContent || '') || /Download PDF/i.test(a.getAttribute('aria-label') || '') || /flattened\.pdf/i.test(a.textContent || ''));
      const errEl = document.querySelector('#tool-form-error, [data-wb-error], [role="alert"]');
      let err = '';
      if (errEl) {
        const visible = !(errEl.hidden === true);
        if (visible) err = (errEl.textContent || '').trim();
      }
      return { dl, body: document.body ? document.body.innerText : '', err };
    }).catch(() => ({ dl: false, body: '', err: '' }));
    hasDownload = !!snap.dl;
    body2 = snap.body || '';
    lastErr = snap.err || '';
    if (hasDownload && /flatten-qa-report-7741-flattened\.pdf/.test(body2)) break;
    if (hasDownload && /Your PDF is ready|Done|rendered as images/i.test(body2) && /flattened\.pdf/i.test(body2)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`hasDownload=${hasDownload} err="${lastErr.slice(0, 300)}"`);
  t.note(`body after run snippet: ${body2.slice(0, 1500).replace(/\n+/g, ' | ')}`);
  t.assert(hasDownload, 'Download PDF link present after image-mode flatten of custom file');
  t.assert(/flatten-qa-report-7741-flattened\.pdf/.test(body2), 'result shows custom flattened filename (reflects OUR input, not sample)');
  t.assert(/rendered as images|no selectable text|Your PDF is ready|Done/i.test(body2), 'result note indicates image-mode / ready');

  const errText = await t.errorText().catch(() => '');
  t.note(`errorText: "${errText.slice(0, 300)}"`);
  t.assert(!(errText && !hasDownload), `no blocking tool error (got "${errText.slice(0, 300)}")`);

  const clickedDl = await t.clickDownloadLink(/Download PDF/);
  t.note(`clickDownloadLink returned: ${clickedDl}`);
  if (!clickedDl) {
    // fallback: any link mentioning flattened
    const ok = await t.clickDownloadLink(/flattened/i).catch(() => false);
    t.note(`fallback flattened link click: ${ok}`);
  }
  await t.page.waitForTimeout(1200);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1, `download captured via harness (${saved.length} file(s))`);
  if (saved.length >= 1) {
    const first = saved.find((d) => d.bytes > 0) || saved[0];
    t.assert(first.bytes > 0, `download non-empty bytes=${first.bytes}`);
    t.assert(first.magic === 'pdf', `download magic is pdf (got ${first.magic})`);
    t.assert(first.name === 'flatten-qa-report-7741-flattened.pdf', `download filename is custom stem-flattened (got ${first.name})`);
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', t.slug, first.name);
    t.assert(fs.existsSync(dlPath), `download file exists on disk: ${dlPath}`);
    if (fs.existsSync(dlPath)) {
      const buf = fs.readFileSync(dlPath);
      const raw = buf.toString('latin1');
      t.assert(buf.subarray(0, 4).toString() === '%PDF', 'download starts with %PDF header');
      t.assert(raw.includes('%%EOF'), 'download contains %%EOF (complete PDF)');
      t.note(`download bytes=${buf.length} input bytes=${inBytes} header=${buf.subarray(0, 8).toString()}`);
      // Semantic image-mode check: original selectable text must be gone (rasterized)
      t.assert(!raw.includes('PageAlpha7741'), 'output raw PDF does NOT contain PageAlpha7741 selectable text (rasterized)');
      t.assert(!raw.includes('PageBeta7741'), 'output raw PDF does NOT contain PageBeta7741 selectable text (rasterized)');
      t.assert(!raw.includes('Flatten QA Invoice'), 'output raw PDF does NOT contain original invoice text (rasterized)');
      t.assert(/\/Image|\/XObject|\/DCTDecode/.test(raw), 'output embeds page image XObject/DCTDecode stream');
      try {
        const { PDFDocument } = await import('pdf-lib');
        const doc = await PDFDocument.load(buf);
        t.assert(doc.getPageCount() === 2, `parsed output page count = 2 (got ${doc.getPageCount()})`);
        const sz = doc.getPage(0).getSize();
        t.note(`page0 size ${sz.width}x${sz.height}`);
        t.assert(Math.abs(sz.width - 595) < 1 && Math.abs(sz.height - 842) < 1, `parsed page size preserved 595x842 (got ${sz.width}x${sz.height})`);
      } catch (e) {
        t.note(`pdf-lib parse note: ${String(e).slice(0, 200)}`);
        t.assert(false, `pdf-lib semantic parse of download failed: ${String(e).slice(0, 200)}`);
      }
    }
  }
}
