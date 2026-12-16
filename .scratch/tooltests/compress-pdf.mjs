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
    const stream = `BT /F1 22 Tf 56 760 Td (${safe}) Tj ET`;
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
  t.assert(/Compress PDF/i.test(heading), `heading is Compress PDF: ${heading}`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body0 snippet: ${body0.slice(0, 800).replace(/\n+/g, ' | ')}`);
  t.assert(/Choose PDF/i.test(body0), 'page shows Choose PDF upload control');
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, `file input present (found ${fileCount})`);

  // PRIMARY real use case with OWN realistic input: custom 3-page QA report PDF,
  // distinct from harness sample.pdf (2 pages). Marker 7741.
  const customName = 'custom-compress-qa-7741.pdf';
  const customPath = path.join(t.fixtures, customName);
  const inBytes = writePdf(customPath, [
    'Compress QA Report 7741 Page One',
    'Compress QA Report 7741 Page Two',
    'Compress QA Report 7741 Page Three',
  ]);
  t.note(`custom pdf: ${customPath} bytes=${inBytes}`);
  t.assert(inBytes > 500, `custom pdf plausible size (${inBytes})`);
  const hdr = fs.readFileSync(customPath).subarray(0, 4).toString();
  t.assert(hdr === '%PDF', `custom input is a real PDF (magic ${hdr})`);

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(700);

  const body1 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after upload snippet: ${body1.slice(0, 900).replace(/\n+/g, ' | ')}`);
  t.assert(body1.includes(customName), 'uploaded filename shown in workspace');

  // Custom setting: Moderate (vs default Basic) - strength radiogroup appears after upload
  let moderateChecked = false;
  for (let i = 0; i < 40; i++) {
    const hasGroup = await t.page.getByRole('radiogroup', { name: /strength/i }).count().catch(() => 0);
    const hasMod = await t.page.getByRole('radio', { name: /Moderate/ }).count().catch(() => 0);
    if (hasGroup >= 1 && hasMod >= 1) break;
    await t.page.waitForTimeout(500);
  }
  const groupCount = await t.page.getByRole('radiogroup', { name: /strength/i }).count().catch(() => 0);
  t.assert(groupCount >= 1, `strength radiogroup visible after upload (count ${groupCount})`);
  try {
    await t.page.getByRole('radio', { name: /Moderate/ }).check({ timeout: 10000 });
    moderateChecked = await t.page.getByRole('radio', { name: /Moderate/ }).isChecked().catch(() => false);
  } catch (e) {
    t.note(`check Moderate failed: ${String(e.message || e).slice(0, 200)}`);
  }
  t.note(`moderate checked: ${moderateChecked}`);
  t.assert(moderateChecked, 'custom Moderate strength selected (not default Basic)');

  // Wait for estimate reflecting our file/Moderate before running (avoid waitSettled false-positive)
  let estimateText = '';
  for (let i = 0; i < 60; i++) {
    estimateText = await t.page.locator('[data-compress-estimate]').innerText().catch(() => '');
    if (/~/.test(estimateText) && /approximate/i.test(estimateText)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`estimate: ${estimateText}`);
  t.assert(/~/.test(estimateText), `compress estimate shows ~ size (got "${estimateText.slice(0, 200)}")`);
  t.assert(/approximate/i.test(estimateText), 'estimate labelled approximate');

  // Run the way a customer would: click primary Compress PDF button
  let clicked = false;
  try {
    await t.page.getByRole('button', { name: 'Compress PDF', exact: true }).first().click({ timeout: 10000 });
    clicked = true;
  } catch (e) {
    t.note(`exact Compress PDF click failed: ${String(e.message || e).slice(0, 200)}`);
    try { await t.clickButton(/Compress PDF/i); clicked = true; } catch (e2) { t.note(`clickButton failed: ${String(e2.message || e2).slice(0, 200)}`); }
  }
  t.assert(clicked, 'clicked Compress PDF primary button');

  // Poll until result reflects OUR custom input (custom filename in Done card + Download PDF link)
  let hasDownload = false;
  let resultText = '';
  let summaryText = '';
  let lastErr = '';
  for (let i = 0; i < 180; i++) {
    const snap = await t.page.evaluate(() => {
      const links = [...document.querySelectorAll('a')];
      const dl = links.some((a) => /Download PDF/.test(a.textContent || '') || /Download PDF/.test(a.getAttribute('aria-label') || ''));
      const res = document.querySelector('[data-compress-result]');
      const sum = document.querySelector('[data-result-summary]');
      const errEl = document.querySelector('[role="alert"]');
      return {
        dl,
        res: res ? (res.textContent || '').trim() : '',
        sum: sum ? (sum.textContent || '').trim() : '',
        body: document.body ? document.body.innerText : '',
        err: errEl ? (errEl.textContent || '').trim() : '',
      };
    }).catch(() => ({ dl: false, res: '', sum: '', body: '', err: '' }));
    hasDownload = !!snap.dl;
    resultText = snap.res || '';
    summaryText = snap.sum || '';
    lastErr = snap.err || '';
    const combined = `${resultText}\n${summaryText}\n${snap.body}`;
    if (hasDownload && /custom-compress-qa-7741-compressed\.pdf/.test(combined) && /Done/.test(combined)) break;
    if (lastErr && /could not be processed|error/i.test(lastErr) && i > 10 && !hasDownload) {
      // keep polling a bit in case of transient, but note
      t.note(`error while polling iter ${i}: ${lastErr.slice(0, 200)}`);
    }
    await t.page.waitForTimeout(500);
  }
  const body2 = await t.page.locator('body').innerText().catch(() => '');
  const combined2 = `${resultText}\n${summaryText}`;
  t.note(`hasDownload=${hasDownload} resultText="${resultText.slice(0, 600)}" summary="${summaryText.slice(0, 300)}" err="${lastErr.slice(0, 200)}"`);
  t.note(`body after run snippet: ${body2.slice(0, 900).replace(/\n+/g, ' | ')}`);
  t.assert(hasDownload, 'Download PDF link present after Moderate compress of custom file');
  t.assert(/Done/.test(combined2) || /Done/.test(body2), 'result Done card present');
  t.assert(/custom-compress-qa-7741-compressed\.pdf/.test(`${combined2}\n${body2}`), 'result shows custom-compressed filename (reflects OUR input, not sample)');
  t.assert(!/\bNaN\b/.test(`${combined2}\n${body2}`), 'no NaN in result summary');
  // delta like (+123%) or (-12%) in Done card / summary
  const deltaRe = /\([+-]?\d+%\)/;
  t.assert(deltaRe.test(combined2) || deltaRe.test(body2), `result shows measured delta percent (combined="${combined2.slice(0, 200)}")`);

  const errText = await t.errorText().catch(() => '');
  t.note(`errorText: "${errText.slice(0, 200)}"`);
  // alert may contain old empty; only fail if visible compress error and no download
  t.assert(!(errText && !hasDownload), `no blocking tool error (got "${errText.slice(0, 200)}")`);

  const clickedDl = await t.clickDownloadLink(/Download PDF/);
  t.note(`clickDownloadLink returned: ${clickedDl}`);
  await t.page.waitForTimeout(1200);
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1, `download captured via harness (${saved.length} file(s))`);
  if (saved.length >= 1) {
    const first = saved[0];
    t.assert(first.bytes > 0, `download non-empty bytes=${first.bytes}`);
    t.assert(first.magic === 'pdf', `download magic is pdf (got ${first.magic})`);
    t.assert(first.name === 'custom-compress-qa-7741-compressed.pdf', `download filename is custom stem-compressed (got ${first.name})`);
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', t.slug, first.name);
    t.assert(fs.existsSync(dlPath), `download file exists on disk: ${dlPath}`);
    if (fs.existsSync(dlPath)) {
      const buf = fs.readFileSync(dlPath);
      t.assert(buf.subarray(0, 4).toString() === '%PDF', 'download starts with %PDF header');
      t.assert(buf.toString('latin1').includes('%%EOF'), 'download contains %%EOF (complete PDF)');
      t.note(`download bytes=${buf.length} input bytes=${inBytes} header=${buf.subarray(0, 8).toString()}`);
    }
  }
}
