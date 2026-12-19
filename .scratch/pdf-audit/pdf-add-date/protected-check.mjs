// Focused reproduction: locked PDF input on pdf-add-date.
// Run: node .scratch/pdf-audit/pdf-add-date/protected-check.mjs
import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const ROOT = '/Users/sai/Documents/Scribbleminds';
const BASE = 'http://127.0.0.1:4361';
const OUT = path.join(ROOT, '.scratch/pdf-audit/pdf-add-date');
const SHOTS = path.join(OUT, 'shots');
const DL = path.join(OUT, 'downloads-fresh');
const INPUT = path.join(ROOT, '.scratch/pdf-edge-corpus/files/protected.pdf');

async function tryOpen(file, password) {
  const bytes = await readFile(file);
  try {
    const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, ...(password ? { password } : {}) });
    const doc = await task.promise;
    const n = doc.numPages;
    await task.destroy();
    return { ok: true, pages: n };
  } catch (e) {
    return { ok: false, name: e?.name, message: e?.message };
  }
}

const result = { input: {}, routes: {}, console: [] };
for (const pw of [undefined, 'secret', 'password', 'owner']) result.input[String(pw)] = await tryOpen(INPUT, pw);

const browser = await chromium.launch();
for (const [route, url] of Object.entries({ app: '/app/pdf-add-date/', landing: '/pdf-tools/pdf-add-date/' })) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const logs = { consoleErrors: [], pageErrors: [], requestFailed: [] };
  page.on('console', (m) => { if (m.type() === 'error') logs.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => logs.pageErrors.push(e.message));
  page.on('requestfailed', (r) => logs.requestFailed.push(`${r.url()} ${r.failure()?.errorText}`));
  await page.goto(BASE + url, { waitUntil: 'networkidle' });
  await page.locator('input[type=file][data-wb-file]').setInputFiles(INPUT);
  await page.waitForTimeout(6000);
  const preview = await page.evaluate(() => ({
    papers: document.querySelectorAll('[data-wb-preview] .preview-paper').length,
    error: document.querySelector('[data-wb-error]')?.textContent?.trim() ?? '',
    errorHidden: document.querySelector('[data-wb-error]')?.hidden ?? null,
    meta: document.querySelector('[data-generic-meta]')?.textContent ?? '',
  }));
  await page.screenshot({ path: path.join(SHOTS, `protected-${route}-preview.png`), fullPage: true });
  await page.locator('[data-wb-run]').click();
  await page.waitForTimeout(6000);
  const after = await page.evaluate(() => ({
    error: document.querySelector('[data-wb-error]')?.textContent?.trim() ?? '',
    errorHidden: document.querySelector('[data-wb-error]')?.hidden ?? null,
    meta: document.querySelector('[data-wb-meta]')?.textContent?.trim() ?? '',
    links: [...document.querySelectorAll('[data-wb-actions] a[download]')].map((a) => a.getAttribute('download')),
  }));
  await page.screenshot({ path: path.join(SHOTS, `protected-${route}-result.png`), fullPage: true });
  const entry = { preview, after, logs, output: null };
  if (after.links.length) {
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 30000 }),
      page.locator('[data-wb-actions] a[download]').first().click(),
    ]);
    const dest = path.join(DL, `protected-${route}-repro.pdf`);
    await download.saveAs(dest);
    entry.output = {
      dest: path.relative(ROOT, dest),
      suggested: download.suggestedFilename(),
      bytes: (await readFile(dest)).length,
      hasEncryptDict: (await readFile(dest)).toString('latin1').includes('/Encrypt'),
      opensWith: {},
    };
    for (const pw of [undefined, 'secret', 'password', 'owner']) entry.output.opensWith[String(pw)] = await tryOpen(dest, pw);
  }
  result.routes[route] = entry;
  result.console.push({ route, ...logs });
  await page.close();
}
await browser.close();
await writeFile(path.join(OUT, 'protected-check.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
