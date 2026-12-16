import fs from 'node:fs';
import path from 'node:path';

function writePdf(filePath, pagesText) {
  const objects = [];
  const add = (body) => { objects.push(body); return objects.length; };
  const pageIds = [], contentIds = [];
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
  objects.forEach((body, i) => { offsets.push(Buffer.byteLength(out)); out += `${i + 1} 0 obj\n${body}\nendobj\n`; });
  const xrefPos = Buffer.byteLength(out);
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, out);
}

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/PDF to Word/i.test(h || ''), `heading mentions PDF to Word: ${h}`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose PDF/i.test(body0), 'Choose PDF control present');
  t.assert(/10 MB/i.test(body0), '10 MB limit note present');
  const chooseEnabled = await t.page.getByRole('button', { name: /Choose PDF/i }).first().isEnabled().catch(() => false);
  t.assert(chooseEnabled, 'Choose PDF button enabled');

  // Own realistic custom input (not Try sample - there is none on this tool)
  const unique = 'HarborLedger QA7741 Total7741';
  const pdfPath = path.join(process.cwd(), '.scratch', 'fixtures', 'custom-pdf-to-word-qa7741.pdf');
  writePdf(pdfPath, [unique]);
  t.note(`custom pdf: ${pdfPath} bytes=${fs.statSync(pdfPath).size} unique=${unique}`);
  t.assert(fs.readFileSync(pdfPath).subarray(0, 5).toString() === '%PDF-', 'custom PDF has %PDF- magic');

  await t.uploadFirst([pdfPath]);
  // Wait for workspace/selection to reflect MY file
  let selection = '';
  for (let i = 0; i < 20; i++) {
    selection = await t.page.locator('[data-selection]').first().textContent().catch(() => '');
    if (selection && selection.includes('custom-pdf-to-word-qa7741.pdf')) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`selection: ${selection}`);
  t.assert(selection.includes('custom-pdf-to-word-qa7741.pdf'), `selection shows custom filename: ${selection}`);
  t.assert(/uploads only when you choose Upload/i.test(selection), 'selection explains explicit upload');

  const workspaceVisible = await t.page.locator('[data-workspace]').first().isVisible().catch(() => false);
  t.assert(workspaceVisible, 'workspace visible after selecting PDF');

  // Primary customer action
  await t.clickButton(/Upload and convert/i);
  t.note('clicked Upload and convert');

  // Poll for terminal state: success download OR error/unavailable. Avoid waitSettled false-positive.
  let state = null;
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    state = await t.page.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const txt = (el) => el ? (el.textContent || '').trim() : '';
      const dl = q('[data-download]');
      const result = q('[data-result]');
      return {
        status: txt(q('[data-status]')),
        error: txt(q('[data-error]')),
        errorSummaryHidden: q('[data-error-summary]') ? q('[data-error-summary]').hidden : null,
        resultHidden: result ? result.hidden : null,
        resultNote: txt(q('[data-result-note]')),
        downloadText: txt(dl),
        downloadHref: dl ? (dl.getAttribute('href') || '') : '',
        retryHidden: q('[data-retry]') ? q('[data-retry]').hidden : null,
        retryText: txt(q('[data-retry]')),
        bodySnippet: (document.body?.innerText || '').slice(0, 2000),
      };
    }).catch(() => null);
    if (state) {
      const succeeded = state.resultHidden === false && state.downloadHref;
      const failedTerminal = /Conversion failed/i.test(state.status || '') && (state.error || state.errorSummaryHidden === false);
      const unavailable = /not configured|unavailable|busy/i.test(`${state.error} ${state.status} ${state.bodySnippet}`);
      if (succeeded) break;
      if (failedTerminal && unavailable) break;
      if (failedTerminal) break;
    }
    await t.page.waitForTimeout(700);
  }
  t.note(`terminal state: ${JSON.stringify(state)}`);

  const succeeded = state && state.resultHidden === false && state.downloadHref;
  if (succeeded) {
    t.assert(/docx/i.test(state.downloadText || state.downloadHref), `download link is docx: ${state.downloadText} href=${state.downloadHref}`);
    t.assert(/finished|ready/i.test(`${state.status} ${state.resultNote}`), `success status/note: ${state.status} / ${state.resultNote}`);
    const clicked = await t.clickDownloadLink(/Download Word file/i);
    t.assert(clicked, 'clicked Download Word file link');
    await t.page.waitForTimeout(1200);
    const dl = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(dl)}`);
    t.assert(dl.length > 0, 'download captured');
    if (dl.length) {
      t.assert(dl.every((d) => d.bytes > 0), 'docx download non-empty');
      t.assert(dl.every((d) => d.magic === 'zip'), `docx is zip/OOXML magic: ${dl.map((d) => d.magic).join(',')}`);
      t.assert(dl.some((d) => /\.docx$/i.test(d.name)), `download name .docx: ${dl.map((d) => d.name).join(',')}`);
    }
    return;
  }

  // Expected in this dev server: Office conversion service not configured
  const evidence = `${state?.error || ''} | status=${state?.status || ''}`;
  const isUnavailable = /not configured|unavailable|busy|temporarily unavailable/i.test(evidence);
  t.assert(isUnavailable, `conversion reports unavailable/not-configured (exact evidence): ${evidence}`);
  t.assert(state && state.resultHidden !== false, 'no fake result/download offered on unavailable');
  // retry should be offered for retryable unconfigured case (kept upload), if present note it
  t.note(`retryHidden=${state?.retryHidden} retryText=${state?.retryText} downloads=${t.downloads.length}`);
  t.assert(t.downloads.length === 0, 'no download produced when unavailable');
  if (isUnavailable) {
    t.blocked(`Office conversion service not configured/unavailable in dev server; on-page evidence: "${evidence.trim()}" after uploading custom-pdf-to-word-qa7741.pdf (${unique}) and clicking Upload and convert`);
  }
}
