import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const base = 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const outDir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-to-html';
const dlDir = path.join(outDir, 'downloads');
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, permissions: ['clipboard-read', 'clipboard-write'] });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push('console: ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => logs.push('requestfailed: ' + r.url() + ' ' + (r.failure()?.errorText ?? '')));
const notes = [];
const note = (s) => { notes.push(s); console.log(s); };
const dl = async (label) => {
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 6000 }).catch(() => null), label()]);
  if (!d) return null;
  const p = path.join(dlDir, 'controls--' + d.suggestedFilename());
  await d.saveAs(p);
  const buf = fs.readFileSync(p);
  return { name: d.suggestedFilename(), bytes: buf.length, magic: buf.subarray(0, 8).toString('hex') };
};

await page.goto(base + '/app/pdf-to-html/', { waitUntil: 'networkidle' });
await page.locator('input[type="file"]').setInputFiles(corpus + '/simple-3p.pdf');
await page.locator('[data-zoom-label]').waitFor({ state: 'visible', timeout: 15000 });
await page.waitForTimeout(600);

const zoom = () => page.locator('[data-zoom-label]').innerText();
note('zoom initial: ' + await zoom());
await page.getByRole('button', { name: 'Zoom in' }).click();
await page.waitForTimeout(300);
note('zoom after +: ' + await zoom());
await page.getByRole('button', { name: 'Zoom out' }).click();
await page.waitForTimeout(300);
note('zoom after −: ' + await zoom());
await page.getByRole('button', { name: 'Fit to width' }).click();
await page.waitForTimeout(300);
note('zoom after Fit: ' + await zoom());
for (let i = 0; i < 12; i++) {
  const b = page.getByRole('button', { name: 'Zoom in' });
  if (!(await b.isEnabled())) break;
  await b.click();
}
await page.waitForTimeout(500);
note('zoom after max +: ' + await zoom());
const overflowAfterZoom = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
note('overflow after max zoom: ' + JSON.stringify(overflowAfterZoom));
for (let i = 0; i < 30; i++) {
  const b = page.getByRole('button', { name: 'Zoom out' });
  if (!(await b.isEnabled())) break;
  await b.click();
}
await page.waitForTimeout(500);
note('zoom after min −: ' + await zoom());
await page.getByRole('button', { name: 'Fit to width' }).click();
await page.waitForTimeout(300);

// Upload again resets
await page.getByRole('button', { name: 'Upload again' }).click();
await page.waitForTimeout(500);
const afterReset = await page.evaluate(() => ({
  fileValue: document.querySelector('input[type="file"]')?.value ?? null,
  previews: document.querySelectorAll('.preview-page').length,
  convertBtn: [...document.querySelectorAll('button')].some((b) => /Convert to HTML/.test(b.innerText)),
}));
note('after Upload again: ' + JSON.stringify(afterReset));

// Re-upload and convert
await page.locator('input[type="file"]').setInputFiles(corpus + '/simple-3p.pdf');
await page.getByRole('button', { name: /Convert to HTML/i }).first().waitFor({ state: 'visible', timeout: 15000 });
await page.getByRole('button', { name: /Convert to HTML/i }).first().click();
await page.locator('[data-wb-output] pre').waitFor({ state: 'visible', timeout: 20000 });
const outputText = await page.locator('[data-wb-output]').innerText();

// Copy output
await page.getByRole('button', { name: /Copy output/i }).click();
await page.waitForTimeout(400);
const clip = await page.evaluate(() => navigator.clipboard.readText().catch((e) => 'CLIP-ERR ' + e.message));
note('copy matches output: ' + (clip === outputText) + (clip === outputText ? '' : ' clipHead=' + JSON.stringify(String(clip).slice(0, 120)) + ' outHead=' + JSON.stringify(outputText.slice(0, 120))));

// Export preview as jpg/png (only when the result row exposes it)
const exportBtn = page.getByRole('button', { name: /Export As/i });
if (await exportBtn.isVisible().catch(() => false)) {
  await exportBtn.click();
  await page.waitForTimeout(200);
  const menuVisible = await page.getByRole('menuitem', { name: /Image \(\.jpg\)/ }).isVisible().catch(() => false);
  note('export menu visible: ' + menuVisible);
  const jpg = await dl(() => page.getByRole('menuitem', { name: /Image \(\.jpg\)/ }).click());
  note('export jpg: ' + JSON.stringify(jpg));
  if (await exportBtn.isVisible().catch(() => false)) {
    await exportBtn.click();
    await page.waitForTimeout(200);
    const png = await dl(() => page.getByRole('menuitem', { name: /Image \(\.png\)/ }).click());
    note('export png: ' + JSON.stringify(png));
  }
} else {
  note('Export As hidden for HTML-text result (not applicable)');
}

// Print result if present
const printBtn = page.getByRole('button', { name: /Print result/i });
if (await printBtn.isVisible().catch(() => false)) {
  await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
  await printBtn.click();
  await page.waitForTimeout(400);
  note('print invoked: ' + await page.evaluate(() => window.__printed));
}
// Delete result if present
const delBtn = page.getByRole('button', { name: /Delete result/i });
if (await delBtn.isVisible().catch(() => false)) {
  await delBtn.click();
  await page.waitForTimeout(500);
  note('after Delete result outputLen: ' + (await page.locator('[data-wb-output]').innerText().catch(() => '')).length);
}

// Error recovery: corrupt then a good file
await page.goto(base + '/app/pdf-to-html/', { waitUntil: 'networkidle' });
await page.locator('input[type="file"]').setInputFiles(corpus + '/corrupt.pdf');
await page.getByRole('button', { name: /Convert to HTML/i }).first().waitFor({ state: 'visible', timeout: 15000 });
await page.getByRole('button', { name: /Convert to HTML/i }).first().click();
await page.locator('[data-wb-error]').waitFor({ state: 'visible', timeout: 15000 });
note('corrupt error: ' + JSON.stringify((await page.locator('[data-wb-error]').innerText()).trim()));
await page.locator('input[type="file"]').setInputFiles(corpus + '/one-page.pdf');
await page.waitForTimeout(1200);
await page.getByRole('button', { name: /Convert to HTML/i }).first().click();
await page.locator('[data-wb-output] pre').waitFor({ state: 'visible', timeout: 20000 });
note('recovered after corrupt: ' + (await page.locator('[data-wb-output]').innerText()).includes('Single page'));

// Reset tool returns to the picker
const resetBtn = page.getByRole('button', { name: /Reset tool/i });
if (await resetBtn.isVisible().catch(() => false)) {
  await resetBtn.click();
  await page.waitForTimeout(600);
  note('after Reset tool: previews=' + await page.locator('.preview-page').count() + ' outputLen=' + (await page.locator('[data-wb-output]').innerText().catch(() => '')).length + ' pickerVisible=' + await page.locator('input[type="file"]').isVisible().catch(() => false));
}

note('LOGS: ' + (logs.length ? logs.join('\n') : '(none)'));
fs.writeFileSync(path.join(outDir, 'controls-notes.txt'), notes.join('\n'));
await page.screenshot({ path: path.join(outDir, 'controls-end.png'), fullPage: true });
await browser.close();
