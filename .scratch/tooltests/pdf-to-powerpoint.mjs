import fs from 'node:fs';
import path from 'node:path';

// Minimal valid PDF generator (same structure as harness fixtures, but with
// our own unique marker text so placeholder/default output cannot pass).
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

async function pollTerminal(t, maxSec = 70) {
  let kind = 'timeout', status = '', err = '', body = '', dlVisible = false;
  for (let i = 0; i < maxSec; i++) {
    await t.page.waitForTimeout(1000);
    const s = await t.page.evaluate(() => {
      const status = document.querySelector('[data-status]')?.textContent?.trim() || '';
      const errEl = document.querySelector('[data-error]');
      const err = errEl ? (errEl.textContent || '').trim() : '';
      const result = document.querySelector('[data-result]');
      const dl = document.querySelector('[data-download]');
      const dlVisible = !!result && !result.hidden && !!dl && !!dl.getAttribute('href');
      return { status, err, dlVisible, body: document.body.textContent || '' };
    }).catch(() => ({ status: '', err: '', dlVisible: false, body: '' }));
    status = s.status; err = s.err; body = s.body || ''; dlVisible = s.dlVisible;
    if (s.dlVisible) { kind = 'download'; break; }
    if (s.err && (/Conversion failed\./i.test(s.status) || /not configured|busy|unavailable|no file was produced/i.test(s.err))) { kind = 'error'; break; }
    if (/Conversion finished\./i.test(s.status)) { kind = 'finished-no-download'; break; }
  }
  return { kind, status, err, body, dlVisible };
}

export default async function run(t) {
  const marker = 'BoardDeck7741QuarterlySummary';
  await t.goto();
  await t.page.waitForTimeout(1200);

  const heading = (await t.heading() || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/pdf/i.test(heading) && /powerpoint/i.test(heading), `heading mentions PDF to PowerPoint: "${heading}"`);

  const initialText = (await t.page.evaluate(() => document.body.textContent || '').catch(() => '')).replace(/\s+/g, ' ');
  t.note(`initial text snippet: ${initialText.slice(0, 400)}`);
  t.assert(/Choose PDF/.test(initialText), 'Choose PDF control present on load');
  t.assert(/PDF \(.pdf\)/.test(initialText) || /10 MB/.test(initialText), 'PDF format/limit hint present');
  t.assert(/not configured on this server yet/i.test(initialText), 'limitations disclose converter-not-configured state on page');

  const fileInputCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputCount > 0, `file input present (count=${fileInputCount})`);
  const accept = fileInputCount ? await t.page.locator('input[type="file"]').first().getAttribute('accept') : null;
  t.note(`file accept: ${accept}`);
  t.assert(!accept || /pdf/i.test(accept), 'file input accepts PDF');

  const customName = 'custom-pdf-to-powerpoint-7741.pdf';
  const customPath = path.join(t.fixtures, customName);
  writePdf(customPath, [
    `${marker} Quarterly Board Summary`,
    'Revenue grew in Q3 7741 slides for PowerPoint export',
  ]);
  const customBytes = fs.statSync(customPath).size;
  t.assert(customBytes > 200 && fs.readFileSync(customPath).subarray(0, 5).toString() === '%PDF-', `custom PDF generated valid magic (${customBytes} bytes)`);

  await t.uploadFirst(customPath);
  await t.page.waitForTimeout(800);

  const workspace = t.page.locator('[data-pdf-to-powerpoint-workspace]');
  let workspaceVisible = false;
  try { await workspace.waitFor({ state: 'visible', timeout: 10000 }); workspaceVisible = true; } catch {}
  t.assert(workspaceVisible, 'converter workspace visible after uploading custom PDF');

  const selectionText = await t.page.evaluate(() => document.querySelector('[data-selection]')?.textContent?.trim() || '').catch(() => '');
  t.note(`selection: ${selectionText}`);
  t.assert(selectionText.includes(customName), `selection shows our custom filename: "${selectionText}"`);

  const disclosureText = await t.page.evaluate(() => document.querySelector('[data-disclosure]')?.textContent?.trim() || '').catch(() => '');
  t.assert(/uploads your file to Scribbleminds/i.test(disclosureText), `upload disclosure visible: "${disclosureText.slice(0, 160)}"`);

  await t.clickButton('Upload and convert');
  t.note('clicked Upload and convert (attempt 1)');
  let term = await pollTerminal(t, 70);
  t.note(`attempt1 kind=${term.kind} status="${term.status}" error="${term.err.slice(0, 300)}"`);

  // A busy/503 response is transient: a real customer would retry the upload once.
  if (term.kind === 'error' && /busy|try again in a moment|503/i.test(term.err)) {
    await t.page.waitForTimeout(3000);
    const uploadBtn = t.page.getByRole('button', { name: 'Upload and convert' });
    const canRetry = (await uploadBtn.count()) > 0 && await uploadBtn.first().isVisible().catch(() => false) && await uploadBtn.first().isEnabled().catch(() => false);
    t.note(`busy retry possible via Upload button: ${canRetry}`);
    if (canRetry) {
      await t.clickButton('Upload and convert');
      t.note('clicked Upload and convert (attempt 2 after busy)');
      term = await pollTerminal(t, 70);
      t.note(`attempt2 kind=${term.kind} status="${term.status}" error="${term.err.slice(0, 300)}"`);
    }
  }

  if (term.kind === 'download') {
    t.assert(true, 'download result appeared after Upload and convert');
    const clicked = await t.clickDownloadLink(/Download PowerPoint/i);
    t.assert(clicked, 'Download PowerPoint link clicked');
    const saved = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(saved)}`);
    t.assert(saved.length > 0, 'download captured via harness');
    t.assert(saved.every((d) => d.bytes > 0), `download non-empty: ${JSON.stringify(saved)}`);
    t.assert(saved.some((d) => d.magic === 'zip'), `download is a PPTX zip package: ${JSON.stringify(saved)}`);
    t.assert(saved.some((/\.pptx$/i.test(d.name))), `download filename is .pptx: ${saved.map((d) => d.name).join(',')}`);
    return;
  }

  const combined = `${term.err} ${term.status}`;
  const isUnavailable = /not configured|busy right now|unavailable|no file was produced|provider-unconfigured|try again in a moment/i.test(combined);
  t.assert(isUnavailable, `unavailable/not-configured terminal message shown: "${combined.slice(0, 250)}"`);

  const recovery = await t.page.evaluate(() => {
    const r = document.querySelector('[data-retry]');
    const u = document.querySelector('[data-upload]');
    return {
      retryVisible: !!r && !r.hidden,
      uploadVisible: !!u && !u.hidden && !u.disabled,
    };
  }).catch(() => ({ retryVisible: false, uploadVisible: false }));
  t.note(`recovery: ${JSON.stringify(recovery)}`);
  t.assert(recovery.retryVisible || recovery.uploadVisible, 'Retry conversion or Upload-and-convert-again offered after unavailable terminal');

  const downloadVisible = await t.page.evaluate(() => {
    const result = document.querySelector('[data-result]');
    const dl = document.querySelector('[data-download]');
    return !!result && !result.hidden && !!dl && !!dl.getAttribute('href');
  }).catch(() => false);
  t.assert(!downloadVisible, 'no fake download offered when service unavailable');

  const saved0 = await t.saveDownloads();
  t.assert(saved0.length === 0, `no download captured while unavailable: ${JSON.stringify(saved0)}`);

  if (isUnavailable && term.kind !== 'timeout') {
    t.blocked(`Office conversion service not configured/unavailable on dev server: terminal status="${term.status}" error="${term.err.slice(0, 250)}" after uploading custom ${customName} (${customBytes} bytes) and clicking Upload and convert; heading="${heading}", no download offered, recovery=${JSON.stringify(recovery)}`);
  } else {
    t.assert(false, `no terminal download or unavailable message within poll window; status="${term.status}" error="${term.err.slice(0, 200)}"`);
  }
}
