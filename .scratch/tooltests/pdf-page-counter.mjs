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
  const { page } = t;

  await t.goto();
  await page.waitForTimeout(800);

  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: "${heading}"`);
  t.assert(/PDF Page Counter/i.test(heading), `heading is PDF Page Counter (got: "${heading}")`);

  const fileCount = await page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file upload control present (count=${fileCount})`);

  // Primary action button (registry action: "PDF Page Counter")
  let btnCount = 0;
  try { btnCount = await page.getByRole('button', { name: /PDF Page Counter/i }).count(); } catch {}
  t.assert(btnCount > 0, `primary action button present (count=${btnCount})`);

  const body0 = await page.locator('body').innerText().catch(() => '');
  t.assert(/Choose PDF|Drop|PDF Page Counter/i.test(body0), 'page shows Choose PDF / tool copy');

  async function snapshot() {
    const out = await t.outputText().catch(() => '');
    const body = await page.evaluate(() => document.body?.innerText || '').catch(() => '');
    const meta = await page.evaluate(() => document.querySelector('[data-wb-meta]')?.textContent?.trim() || '').catch(() => '');
    const rows = await page.evaluate(() => {
      const trs = [...document.querySelectorAll('[data-wb-output] table tr')];
      return trs.map((tr) => [...tr.querySelectorAll('th,td')].map((c) => (c.textContent || '').trim()));
    }).catch(() => []);
    const label = await page.evaluate(() => document.querySelector('[data-wb-file-label]')?.textContent?.trim() || '').catch(() => '');
    const err = await t.errorText().catch(() => '');
    return { out, body, combined: `${out}\n${body}\n${meta}\n${JSON.stringify(rows)}`, meta, rows, label, err };
  }

  async function pollFor(predicate, label, timeoutMs = 45000) {
    const deadline = Date.now() + timeoutMs;
    let snap = await snapshot();
    while (Date.now() < deadline) {
      snap = await snapshot();
      if (snap.err) break;
      if (predicate(snap)) break;
      await page.waitForTimeout(500);
    }
    t.note(`${label}: meta="${snap.meta}" rows=${JSON.stringify(snap.rows)} label="${snap.label}" err="${snap.err}" out[:400]="${(snap.out || '').replace(/\s+/g, ' ').slice(0, 400)}"`);
    return snap;
  }

  // --- PRIMARY custom use case: our OWN 3-page A4 portrait PDF ---
  // Distinct from Try-sample (2 pages) and sample2.pdf (1 page), so a pass
  // cannot be a placeholder/default count.
  const customPath = path.join(t.fixtures, 'custom-page-counter-qa.pdf');
  writePdf(customPath, [
    'QA cover page for page counter',
    'QA middle page with quarterly sales',
    'QA final page summary',
  ]);
  t.note(`wrote custom 3-page PDF: ${customPath} bytes=${fs.statSync(customPath).size}`);

  await t.uploadFirst([customPath]);
  await page.waitForTimeout(600);
  let snap = await snapshot();
  t.note(`file label after custom upload: "${snap.label}"`);
  t.assert(/custom-page-counter-qa\.pdf/.test(snap.label), `file label shows custom PDF (got: "${snap.label}")`);

  // Run the way a customer would
  try {
    await t.clickButton(/PDF Page Counter/i);
    t.note('clicked primary PDF Page Counter button');
  } catch (e) {
    t.note(`primary button click failed (may auto-run): ${String(e).slice(0, 200)}`);
  }

  snap = await pollFor(
    (s) => /3 page\(s\)/.test(s.meta) && s.rows.some((r) => r.join('|') === 'Pages|3'),
    'poll custom 3-page result'
  );

  t.assert(!snap.err, `no tool error for custom PDF${snap.err ? ': ' + snap.err : ''}`);
  t.assert(/3 page\(s\)/.test(snap.meta), `meta reports 3 page(s) for custom PDF (got: "${snap.meta}")`);
  t.assert(snap.rows.some((r) => r.join('|') === 'Metric|Count'), `output header row Metric|Count: ${JSON.stringify(snap.rows)}`);
  t.assert(snap.rows.some((r) => r.join('|') === 'Pages|3'), `output row Pages|3: ${JSON.stringify(snap.rows)}`);
  t.assert(snap.rows.some((r) => r.join('|') === 'Portrait|3'), `output row Portrait|3 (595x842 is portrait): ${JSON.stringify(snap.rows)}`);
  t.assert(snap.rows.some((r) => r.join('|') === 'Landscape|0'), `output row Landscape|0: ${JSON.stringify(snap.rows)}`);
  t.assert(snap.rows.some((r) => r.join('|') === 'First page size|A4'), `output row First page size|A4: ${JSON.stringify(snap.rows)}`);

  // --- Differentiation: upload a different fixture (sample2.pdf, 1 page) ---
  // Proves the count is computed from the uploaded file, not hardcoded/sample.
  await t.uploadFirst(['sample2.pdf']);
  await page.waitForTimeout(600);
  snap = await snapshot();
  t.note(`file label after sample2 upload: "${snap.label}"`);
  t.assert(/sample2\.pdf/.test(snap.label), `file label shows sample2.pdf (got: "${snap.label}")`);

  try {
    await t.clickButton(/PDF Page Counter/i);
    t.note('clicked primary button for sample2.pdf');
  } catch (e) {
    t.note(`primary button click failed for sample2 (may auto-run): ${String(e).slice(0, 200)}`);
  }

  snap = await pollFor(
    (s) => /1 page\(s\)/.test(s.meta) && s.rows.some((r) => r.join('|') === 'Pages|1'),
    'poll sample2 1-page result'
  );

  t.assert(!snap.err, `no tool error for sample2.pdf${snap.err ? ': ' + snap.err : ''}`);
  t.assert(/1 page\(s\)/.test(snap.meta), `meta reports 1 page(s) for sample2.pdf (got: "${snap.meta}")`);
  t.assert(snap.rows.some((r) => r.join('|') === 'Pages|1'), `output row Pages|1 for sample2: ${JSON.stringify(snap.rows)}`);
  t.assert(snap.rows.some((r) => r.join('|') === 'Portrait|1'), `output row Portrait|1 for sample2: ${JSON.stringify(snap.rows)}`);
  t.assert(snap.rows.some((r) => r.join('|') === 'Landscape|0'), `output row Landscape|0 for sample2: ${JSON.stringify(snap.rows)}`);
  t.assert(snap.rows.some((r) => r.join('|') === 'First page size|A4'), `output row First page size|A4 for sample2: ${JSON.stringify(snap.rows)}`);

  // Report tool: no download expected. If one appears, it must be a valid non-empty PDF.
  const dls = await t.saveDownloads().catch(() => []);
  if (dls && dls.length) {
    t.note(`downloads captured: ${JSON.stringify(dls)}`);
    t.assert(dls.every((d) => d.bytes > 0 && d.magic === 'pdf'), 'any captured download is non-empty PDF');
  } else {
    t.note('no download expected for page-counter report; verified via output rows');
  }
}
