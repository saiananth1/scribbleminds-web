import fs from 'node:fs';
import path from 'node:path';

function writePdf(filePath, pagesText) {
  const objects = [];
  const add = (body) => { objects.push(body); return objects.length; };
  const pageIds = []; const contentIds = []; let nextId = 4;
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
  let out = '%PDF-1.4\n'; const offsets = [0];
  objects.forEach((body, i) => { offsets.push(Buffer.byteLength(out)); out += `${i + 1} 0 obj\n${body}\nendobj\n`; });
  const xrefPos = Buffer.byteLength(out);
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  fs.writeFileSync(filePath, out);
}

export default async function run(t) {
  const apiTraffic = [];
  t.page.on('request', (req) => {
    if (req.url().includes('/api/office-jobs')) apiTraffic.push(`${req.method()} ${new URL(req.url()).pathname}`);
  });

  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading=${heading}`);
  t.assert(/Convert PDF to Excel/i.test(heading), `page loads with heading 'Convert PDF to Excel' (got: ${heading.trim()})`);

  // Primary controls present before any file is chosen.
  const chooseBtn = t.page.getByRole('button', { name: 'Choose PDF' });
  t.assert(await chooseBtn.count() >= 1, 'Choose PDF button present');
  t.assert(await chooseBtn.first().isEnabled().catch(() => false), 'Choose PDF button enabled');
  const bodyBefore = (await t.page.locator('body').innerText()).slice(0, 8000);
  t.assert(/PDF \(.pdf\) · 1 file · 10 MB/i.test(bodyBefore), 'format hint shows PDF · 1 file · 10 MB');
  const wsHiddenBefore = await t.page.locator('[data-pdf-to-excel-workspace]').evaluate((el) => el.hidden).catch(() => null);
  t.assert(wsHiddenBefore === true, 'conversion workspace hidden before file selection');
  t.assert(await t.page.locator('input[type="file"][accept*=".pdf"]').count() >= 1, 'PDF file input present');

  // OWN realistic custom input (not Try sample): a Q4 sales-ledger PDF with a unique marker line.
  const marker = 'Q4 Sales Ledger 7741 Zenith amounts 9182';
  const customName = `custom-pdf-to-excel-qa7741-${Date.now()}.pdf`;
  const customPath = path.join(t.fixtures, customName);
  writePdf(customPath, [marker, 'Product Units Total ZenithWidget 42 1250']);
  t.assert(fs.existsSync(customPath) && fs.statSync(customPath).size > 200, `custom PDF generated (${customPath}, ${fs.existsSync(customPath) ? fs.statSync(customPath).size : 0} bytes)`);
  const headOk = fs.readFileSync(customPath).subarray(0, 5).toString() === '%PDF-';
  t.assert(headOk, 'custom PDF has valid %PDF- magic');

  apiTraffic.length = 0;
  await t.uploadFirst([customName]);
  await t.page.waitForTimeout(1000);

  const wsVisible = await t.page.locator('[data-pdf-to-excel-workspace]').evaluate((el) => !el.hidden && el.offsetParent !== null).catch(() => false);
  t.assert(wsVisible, 'conversion workspace visible after selecting custom PDF');
  const selection = await t.page.locator('[data-selection]').innerText().catch(() => '');
  t.note(`selection=${selection}`);
  t.assert(selection.includes(customName), `selection names uploaded file ${customName}`);
  const disclosure = await t.page.locator('[data-pdf-to-excel-workspace] [data-disclosure]').innerText().catch(() => '');
  t.note(`disclosure=${disclosure.replace(/\s+/g, ' ').trim()}`);
  t.assert(/uploads your file/i.test(disclosure) && /temporarily/i.test(disclosure), 'disclosure states upload + temporary retention');
  t.assert(apiTraffic.length === 0, `no upload sent on selection alone (apiTraffic before Upload click: ${JSON.stringify(apiTraffic)})`);
  const uploadBtn = t.page.getByRole('button', { name: 'Upload and convert', exact: true });
  t.assert(await uploadBtn.count() >= 1 && await uploadBtn.first().isVisible().catch(() => false), 'Upload and convert button visible');

  // Run the primary action the way a customer would. The shared dev server
  // caps concurrent office jobs (2); a 503 "busy" reply before any job is
  // created is transient, so re-click Upload a few times like a customer.
  let statusText = '', errorText = '', resultVisible = false, retryVisible = false, downloadCount = 0, downloadHref = '';
  let outcome = 'timeout';
  for (let attempt = 0; attempt < 8 && outcome !== 'success' && outcome !== 'unavailable'; attempt++) {
    const btn = t.page.getByRole('button', { name: 'Upload and convert', exact: true });
    if (await btn.count() && await btn.first().isVisible().catch(() => false)) await btn.first().click();
    else if (attempt > 0) break;
    for (let i = 0; i < 45; i++) {
      await t.page.waitForTimeout(1000);
      statusText = await t.page.locator('[data-status]').innerText().catch(() => '');
      errorText = await t.page.locator('[data-error]').innerText().catch(() => '');
      resultVisible = await t.page.locator('[data-result]').evaluate((el) => !el.hidden).catch(() => false);
      retryVisible = await t.page.getByRole('button', { name: 'Retry conversion', exact: true }).evaluate((el) => !el.hidden && el.offsetParent !== null).catch(() => false);
      downloadCount = await t.page.getByRole('link', { name: /Download Excel file/i }).count();
      if (downloadCount) downloadHref = await t.page.getByRole('link', { name: /Download Excel file/i }).first().getAttribute('href').catch(() => '') || 'x';
      if (resultVisible || (downloadCount > 0 && downloadHref)) { outcome = 'success'; break; }
      if (/not configured|misconfigured|provider could not|unavailable because/i.test(errorText)) { outcome = 'unavailable'; break; }
      if (/busy right now|Try again in a moment|Failed to fetch/i.test(errorText)) { outcome = 'busy'; break; }
      if (/Conversion failed/i.test(statusText) && errorText) { outcome = 'failed'; break; }
    }
    t.note(`attempt=${attempt} outcome=${outcome} error=${errorText.trim()} status=${statusText.trim()}`);
    if (outcome === 'busy' || outcome === 'failed') { outcome = 'timeout'; await t.page.waitForTimeout(4000); continue; }
  }
  if (/busy right now|Failed to fetch/i.test(errorText)) outcome = 'busy';
  t.note(`outcome=${outcome} status=${statusText} error=${errorText} resultVisible=${resultVisible} retryVisible=${retryVisible} downloadCount=${downloadCount} apiTraffic=${JSON.stringify(apiTraffic)}`);
  t.assert(apiTraffic.length > 0, `Upload click sent office-jobs API traffic: ${JSON.stringify(apiTraffic)}`);

  if (outcome === 'success') {
    t.assert(resultVisible, 'result section visible after conversion');
    t.assert(downloadCount >= 1, 'Download Excel file link present');
    const clicked = await t.clickDownloadLink(/Download Excel file/i);
    t.assert(clicked, 'download link clickable');
    const saved = await t.saveDownloads();
    t.note(`saved=${JSON.stringify(saved)}`);
    t.assert(saved.length > 0 && saved.every((d) => d.bytes > 0), 'download captured and non-empty');
    // xlsx is a ZIP package: magic must be PK (harness magicOf -> 'zip')
    t.assert(saved.length > 0 && saved.every((d) => d.magic === 'zip'), `download magic is zip/xlsx PK (got: ${saved.map((d) => d.magic).join(',')})`);
    t.assert(saved.length > 0 && saved.every((d) => /\.xlsx$/i.test(d.name)), `download is .xlsx (got: ${saved.map((d) => d.name).join(',')})`);
    return;
  }

  if (outcome === 'unavailable') {
    // Service not configured in this dev environment: verify honest-unavailable behaviour, then BLOCKED.
    t.assert(/not configured|unavailable/i.test(errorText), `unavailable notice shown verbatim: ${errorText.trim()}`);
    t.assert(retryVisible, 'Retry conversion offered for retryable unavailable job');
    t.assert(downloadCount === 0, 'no fake download link offered when unconfigured');
    t.assert(/Conversion failed/i.test(statusText), `status reports Conversion failed (got: ${statusText})`);
    t.note(`UNAVAILABLE_EVIDENCE error="${errorText.trim()}" status="${statusText.trim()}"`);
    t.blocked(`environment: Office conversion service not configured in dev server — page after Upload and convert showed: "${errorText.trim()}" (status: "${statusText.trim()}"), Retry offered, no download link; page/controls/disclosure verified`);
    return;
  }

  if (outcome === 'busy') {
    t.assert(/busy right now|Failed to fetch/i.test(errorText), `service reports busy/unavailable verbatim: ${errorText.trim()}`);
    t.assert(downloadCount === 0, 'no fake download link offered when service busy');
    t.note(`BUSY_EVIDENCE error="${errorText.trim()}" status="${statusText.trim()}" after repeated Upload attempts`);
    t.blocked(`environment: Office conversion service unavailable in dev server — after repeated Upload attempts page showed: "${errorText.trim()}" (status: "${statusText.trim()}"), no download; page/controls/disclosure verified`);
    return;
  }

  // Generic failed / timeout: record evidence; if message indicates unconfigured/unavailable treat as blocked, else fail.
  const combined = `${errorText} ${statusText}`;
  t.assert(false, `conversion did not succeed or report unavailable within poll: outcome=${outcome} error=${errorText} status=${statusText}`);
  if (/not configured|unavailable|busy/i.test(combined)) {
    t.blocked(`environment: Office conversion service not configured/unavailable — "${combined.trim()}"`);
  }
}
