import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4363';
const FIX = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/edit-pdf';

const files = [
  'simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf',
  'acroform.pdf', 'attachment.pdf', 'scanned.pdf', 'twelve-pages.pdf',
  'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf', 'protected.pdf',
  'blank-mixed.pdf', 'one-page.pdf', 'sixty-pages.pdf',
];

const browser = await chromium.launch();
const report = [];
for (const name of files) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const logs = [];
  page.on('pageerror', (e) => logs.push(`PAGEERROR: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`CONSOLE: ${m.text()}`); });
  page.on('requestfailed', (r) => logs.push(`REQFAIL: ${r.url()} ${r.failure()?.errorText}`));
  await page.goto(`${BASE}/app/edit-pdf/`);
  await page.waitForSelector('[data-picker]', { state: 'attached' });
  await page.setInputFiles('[data-picker]', `${FIX}/${name}`);
  // wait for either workspace visible or an error message
  const start = Date.now();
  let state = 'timeout';
  while (Date.now() - start < 20000) {
    const wsHidden = await page.locator('[data-workspace]').isHidden();
    const pickErr = (await page.locator('[data-pick-error]').textContent())?.trim();
    const err = (await page.locator('[data-error]').textContent())?.trim();
    if (!wsHidden) { state = 'opened'; break; }
    if (pickErr || err) { state = `error: ${pickErr || err}`; break; }
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(800);
  const sheets = await page.locator('.edit-sheet[data-page-index]').count();
  const canvases = await page.locator('.edit-sheet canvas').count();
  const previewStatus = (await page.locator('[data-preview-status]').textContent())?.trim();
  const pickErr = (await page.locator('[data-pick-error]').textContent())?.trim();
  const err = (await page.locator('[data-error]').textContent())?.trim();
  const pos = (await page.locator('[data-edit-position]').textContent())?.trim();
  await page.screenshot({ path: `${OUT}/corpus-${name.replace(/\.pdf$/, '')}.png`, fullPage: false });
  report.push({ name, state, sheets, canvases, previewStatus, pickErr, err, pos, logs });
  await page.close();
}
await browser.close();
fs.writeFileSync(`${OUT}/corpus-report.json`, JSON.stringify(report, null, 2));
for (const r of report) {
  console.log(`\n== ${r.name} ==\n state=${r.state} sheets=${r.sheets} canvases=${r.canvases} status=${JSON.stringify(r.previewStatus)} pickErr=${JSON.stringify(r.pickErr)} err=${JSON.stringify(r.err)} pos=${JSON.stringify(r.pos)}`);
  for (const l of r.logs) console.log('  ' + l);
}
