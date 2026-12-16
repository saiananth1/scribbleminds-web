import fs from 'node:fs';
import path from 'node:path';

function writePdf(filePath, pagesText) {
  const objects = [];
  const pageIds = [];
  const contentIds = [];
  let nextId = 4;
  for (let i = 0; i < pagesText.length; i++) { pageIds.push(nextId++); contentIds.push(nextId++); }
  objects.push(`<< /Type /Catalog /Pages 2 0 R >>`);
  objects.push(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pagesText.length} >>`);
  objects.push(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`);
  pagesText.forEach((text, i) => {
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${contentIds[i]} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`);
    const safe = text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
    const stream = `BT /F1 18 Tf 56 760 Td (${safe}) Tj ET`;
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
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

export default async function run(t) {
  const SENTINEL1 = 'Q3 Budget Review for Acme Widgets 7741';
  const SENTINEL2 = 'Revenue grew 18 percent in Q3';

  await t.goto();
  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/PDF To HTML/i.test(heading || ''), `heading is PDF To HTML (got: ${heading})`);
  const title = await t.page.title().catch(() => '');
  t.assert(/PDF To HTML/i.test(title), `page title mentions PDF To HTML (got: ${title})`);

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  const primaryBtn = t.page.getByRole('button', { name: /PDF To HTML/i }).first();
  const primaryCount = await primaryBtn.count().catch(() => 0);
  t.assert(primaryCount > 0, `primary PDF To HTML button present (count=${primaryCount})`);

  // PRIMARY real use case with OWN realistic customer PDF (not just Try sample)
  const customPdf = path.join(process.cwd(), '.scratch', 'fixtures', 'custom-pdf-to-html-qa.pdf');
  writePdf(customPdf, [SENTINEL1, SENTINEL2]);
  t.note(`custom pdf: ${customPdf} (${fs.statSync(customPdf).size} bytes)`);
  t.assert(fs.statSync(customPdf).size > 200, 'custom PDF created non-trivial');

  await t.uploadFirst([customPdf]);
  await t.page.waitForTimeout(800);
  const bodyAfterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after upload snippet: ${bodyAfterUpload.slice(0, 400).replace(/\s+/g, ' ')}`);
  t.assert(/custom-pdf-to-html-qa\.pdf/i.test(bodyAfterUpload), 'uploaded custom PDF filename is shown in workbench');

  // Run the way a customer would: click primary action
  await t.clickButton(/PDF To HTML/);

  // Poll until output reflects OUR custom input (waitSettled can false-positive on placeholder)
  let output = '';
  let error = '';
  let bodyText = '';
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim() : '';
    }).catch(() => '');
    error = await t.errorText().catch(() => '');
    bodyText = await t.page.locator('body').innerText().catch(() => '');
    if (output.includes(SENTINEL1) || bodyText.includes(SENTINEL1)) break;
    if (error) break;
    await t.page.waitForTimeout(700);
  }
  t.note(`poll done: outputLen=${output.length} error=${JSON.stringify(error)} outputHead=${output.slice(0, 600)}`);
  t.assert(!error, `no tool error after conversion (error=${error || 'none'})`);
  t.assert(output.includes(SENTINEL1) || bodyText.includes(SENTINEL1), `output/body contains custom sentinel page1: "${SENTINEL1}"`);
  t.assert(output.includes(SENTINEL2) || bodyText.includes(SENTINEL2), `output/body contains custom sentinel page2: "${SENTINEL2}"`);
  // HTML structure in displayed output (format=code) or at least Page 1 heading text
  t.assert(/Page 1/.test(output) || /Page 1/.test(bodyText), 'output contains "Page 1" section heading');
  t.assert(output.length > 100 || bodyText.length > 100, `output is non-trivial (outputLen=${output.length})`);

  // Download verification
  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink returned ${clicked}`);
  let saved = await t.saveDownloads();
  if (!saved.length) {
    // Fallback: look for any download-attr anchor and click it, then save again
    const anchors = t.page.locator('a[download], a[href^="blob:"]');
    const cnt = await anchors.count().catch(() => 0);
    t.note(`fallback anchors count=${cnt}`);
    if (cnt > 0) {
      await anchors.first().click().catch(() => {});
      await t.page.waitForTimeout(1000);
      saved = await t.saveDownloads();
    }
  }
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (${saved.length} file(s))`);
  if (saved.length) {
    t.assert(saved.every((d) => d.bytes > 0), `download(s) non-empty: ${saved.map((d) => d.bytes).join(',')}`);
    t.assert(saved.some((d) => /\.html?$/i.test(d.name)), `download is .html file: ${saved.map((d) => d.name).join(',')}`);
    // Read actual downloaded file on disk and verify semantically
    const dlDir = path.join(process.cwd(), '.scratch', 'downloads', 'pdf-to-html');
    for (const d of saved) {
      const fpath = path.join(dlDir, d.name);
      if (fs.existsSync(fpath)) {
        const content = fs.readFileSync(fpath, 'utf8');
        t.note(`download ${d.name} head: ${content.slice(0, 500)}`);
        t.assert(content.includes(SENTINEL1), 'downloaded HTML contains sentinel page1 text (semantic)');
        t.assert(content.includes(SENTINEL2), 'downloaded HTML contains sentinel page2 text (semantic)');
        t.assert(/<!doctype html>/i.test(content), 'downloaded file is HTML doctype document');
        t.assert(/<h2>\s*Page 1\s*<\/h2>/i.test(content), 'downloaded HTML has <h2>Page 1</h2>');
        t.assert(/<h2>\s*Page 2\s*<\/h2>/i.test(content), 'downloaded HTML has <h2>Page 2</h2>');
        t.assert(/<p>.*Q3 Budget Review/.test(content), 'downloaded HTML wraps page1 text in <p>');
        break;
      }
    }
  }
  await t.screenshot().catch(() => {});
}
