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
}

export default async function run(t) {
  await t.goto();
  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/Extract Odd or Even PDF Pages/i.test(heading), `heading matches tool: ${heading}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose PDF/.test(bodyText), 'Choose PDF file control present');
  t.assert(/Pages to keep/.test(bodyText), 'Pages to keep (parity) control present');
  t.assert(/Odd pages/.test(bodyText), 'Odd pages option present');
  t.assert(/Even pages/.test(bodyText), 'Even pages (2, 4, 6) option present');
  const extractBtnCount = await t.page.getByRole('button', { name: /Extract Pages/i }).count().catch(() => 0);
  t.assert(extractBtnCount > 0, 'Extract Pages primary button present');
  const sampleCount = await t.page.getByRole('button', { name: 'Try sample' }).count().catch(() => 0);
  t.assert(sampleCount > 0, 'Try sample button present');
  const fileInputCount = await t.page.locator('input[type="file"]').count().catch(() => 0);
  t.assert(fileInputCount > 0, 'file input present');

  const parityInfo = await t.page.evaluate(() => {
    const sel = document.querySelector('select[name="parity"]');
    if (!sel) return null;
    return { value: sel.value, options: [...sel.options].map((o) => o.value) };
  }).catch(() => null);
  t.note(`parity initial: ${JSON.stringify(parityInfo)}`);
  t.assert(!!parityInfo, 'select[name=parity] present');
  if (parityInfo) {
    t.assert(parityInfo.options.join(',') === 'odd,even', `parity options are odd,even (got ${parityInfo.options.join(',')})`);
    t.assert(parityInfo.value === 'odd', `parity defaults to odd (got ${parityInfo.value})`);
  }

  // PRIMARY real use case with OWN realistic input:
  // A duplex-scanned 4-page document; customer wants ONLY even pages (2 and 4, the backs).
  const customPath = path.join(t.fixtures, 'custom-even-qa.pdf');
  writePdf(customPath, [
    'Alpha Page One',
    'Bravo Page Two',
    'Charlie Page Three',
    'Delta Page Four',
  ]);
  t.note(`created custom 4-page PDF: ${customPath} (${fs.statSync(customPath).size}b)`);
  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(800);

  const fileLabel = await t.page.locator('[data-wb-file-label]').first().innerText().catch(() => '');
  t.note(`file label after upload: ${fileLabel}`);
  t.assert(/custom-even-qa\.pdf/.test(fileLabel), 'uploaded custom PDF shown in file label');

  // Custom action (non-default): keep even pages
  await t.fill('parity', 'even');
  const parityAfter = await t.page.evaluate(() => document.querySelector('select[name="parity"]')?.value || '').catch(() => '');
  t.note(`parity after fill: ${parityAfter}`);
  t.assert(parityAfter === 'even', 'parity set to even (custom, not default odd)');

  // Run the tool the way a customer would
  await t.clickButton(/Extract Pages/i);
  const settled = await t.waitSettled(45000);
  t.note(`settled=${settled.kind} output=${(settled.output || '').slice(0, 300)}`);
  // waitSettled can return on the placeholder output text before the async
  // pdf-lib work finishes, so explicitly wait for the real result.
  let resultReady = false;
  try {
    await t.page.waitForFunction(
      () => {
        const meta = document.querySelector('[data-wb-meta]');
        const links = [...document.querySelectorAll('a')];
        return !!(
          meta && /Exported \d+ page/.test(meta.textContent || '') &&
          links.some((a) => /Download .*\.pdf/i.test(a.textContent || ''))
        );
      },
      null,
      { timeout: 45000 }
    );
    resultReady = true;
  } catch (e) {
    t.note(`explicit result wait timed out: ${String(e).slice(0, 200)}`);
  }
  await t.page.waitForTimeout(500);
  t.assert(resultReady, 'explicit wait: meta Exported + Download PDF link appeared');
  t.assert(settled.kind === 'output', 'extract produced a result (settled=output)');

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error after extract${err ? ': ' + err : ''}`);

  const meta = await t.page.locator('[data-wb-meta]').first().innerText().catch(() => '');
  t.note(`meta: ${meta}`);
  t.assert(/Exported 2 page\(s\)/.test(meta), `meta says Exported 2 page(s) for even pages of 4 (got: ${meta})`);

  const dlCount = await t.page.getByRole('link', { name: /Download .*\.pdf/i }).count().catch(() => 0);
  t.assert(dlCount > 0, 'Download PDF link present after extract');

  await t.clickDownloadLink(/Download/i);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'download captured via clickDownloadLink+saveDownloads');
  if (dl.length) {
    t.assert(/custom-even-qa-extract-odd-even\.pdf/i.test(dl[0].name), `download named custom-even-qa-extract-odd-even.pdf (got ${dl[0].name})`);
    t.assert(dl[0].bytes > 300, `download non-empty >300 bytes (${dl[0].bytes}b)`);
    t.assert(dl[0].magic === 'pdf', `download magic is pdf (${dl[0].magic})`);

    // Semantic verification of downloaded PDF content
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'pdf-extract-odd-even', dl[0].name);
    const buf = fs.readFileSync(dest);
    const text = buf.toString('latin1');
    const iAlpha = text.indexOf('Alpha Page One');
    const iBravo = text.indexOf('Bravo Page Two');
    const iCharlie = text.indexOf('Charlie Page Three');
    const iDelta = text.indexOf('Delta Page Four');
    t.note(`content positions alpha=${iAlpha} bravo=${iBravo} charlie=${iCharlie} delta=${iDelta}`);
    t.assert(iBravo >= 0, 'output PDF contains even page 2 text "Bravo Page Two"');
    t.assert(iDelta >= 0, 'output PDF contains even page 4 text "Delta Page Four"');
    t.assert(iAlpha === -1, 'output PDF does NOT contain odd page 1 "Alpha Page One"');
    t.assert(iCharlie === -1, 'output PDF does NOT contain odd page 3 "Charlie Page Three"');
    t.assert(iBravo >= 0 && iDelta > iBravo, 'even pages kept in order (Bravo before Delta)');
  }
}
