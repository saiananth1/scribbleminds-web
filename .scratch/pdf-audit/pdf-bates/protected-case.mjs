// Focused repro: protected.pdf -> pdf-bates download is encrypted and cannot be
// reopened with the original password.
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { readFile } from 'node:fs/promises';

const ROOT = '/Users/sai/Documents/Scribbleminds';
const OUT = path.join(ROOT, '.scratch/pdf-audit/pdf-bates');
const SHOTS = path.join(OUT, 'shots');
const DL = path.join(OUT, 'downloads');
await mkdir(SHOTS, { recursive: true });
const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files');
const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4361';

async function tryOpen(file, password) {
  const bytes = new Uint8Array(await readFile(file));
  const task = getDocument({ data: bytes, password, useSystemFonts: true });
  try {
    const doc = await task.promise;
    const texts = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      texts.push(tc.items.map((it) => it.str).join(''));
    }
    await task.destroy();
    return { ok: true, pages: doc.numPages, texts };
  } catch (e) {
    await task.destroy().catch(() => {});
    return { ok: false, error: `${e.name}: ${e.message}` };
  }
}

const browser = await chromium.launch();
for (const [route, url] of Object.entries({ app: '/app/pdf-bates/', landing: '/pdf-tools/pdf-bates/' })) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const logs = { consoleErrors: [], pageErrors: [], requestFailed: [] };
  page.on('console', (m) => { if (m.type() === 'error') logs.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => logs.pageErrors.push(e.message));
  page.on('requestfailed', (r) => logs.requestFailed.push(`${r.url()} ${r.failure()?.errorText}`));
  await page.goto(BASE + url, { waitUntil: 'networkidle' });
  await page.locator('input[type=file][data-wb-file]').setInputFiles(path.join(CORPUS, 'protected.pdf'));
  await page.waitForTimeout(2500);
  const afterUpload = {
    papers: await page.locator('[data-wb-preview] .preview-paper').count(),
    preview: (await page.locator('[data-wb-preview]').innerText().catch(() => '')).trim().slice(0, 200),
    status: (await page.locator('[data-wb-status]').innerText().catch(() => '')).trim(),
  };
  await page.locator('[data-wb-run]').click();
  await page.waitForFunction(() => {
    const err = document.querySelector('[data-wb-error]');
    const errShown = Boolean(err && !err.hidden && err.textContent.trim());
    const dl = document.querySelector('[data-wb-actions] a[download]');
    return errShown || Boolean(dl);
  }, null, { timeout: 60000 });
  await page.waitForTimeout(300);
  const afterRun = {
    error: (await page.locator('[data-wb-error]').innerText().catch(() => '')).trim(),
    meta: (await page.locator('[data-wb-meta]').innerText().catch(() => '')).trim(),
    download: await page.locator('[data-wb-actions] a[download]').first().getAttribute('download').catch(() => null),
  };
  const shot = path.join(SHOTS, `protected-${route}.png`);
  await page.screenshot({ path: shot, fullPage: true });
  let saved = null;
  const link = page.locator('[data-wb-actions] a[download]').first();
  if (await link.count()) {
    const dest = path.join(DL, `repro-protected-${route}.pdf`);
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    await download.saveAs(dest);
    saved = dest;
  }
  console.log(JSON.stringify({ route, afterUpload, afterRun, shot, saved, logs }, null, 1));
  if (saved) {
    console.log(' reopen no password:', JSON.stringify(await tryOpen(saved, undefined)));
    console.log(' reopen password secret:', JSON.stringify(await tryOpen(saved, 'secret')));
    console.log(' reopen empty password:', JSON.stringify(await tryOpen(saved, '')));
  }
  await page.close();
}
console.log(' input protected.pdf password secret:', JSON.stringify(await tryOpen(path.join(CORPUS, 'protected.pdf'), 'secret')));
await browser.close();
