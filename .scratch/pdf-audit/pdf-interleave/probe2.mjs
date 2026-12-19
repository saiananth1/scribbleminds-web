// Probe special inputs for pdf-interleave.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CORPUS = path.resolve(HERE, '../../pdf-edge-corpus/files');
const BASE = 'http://127.0.0.1:4361';
const fx = (n) => path.join(CORPUS, n);

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => { if (!r.url().startsWith('data:')) errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`); });

const open = async () => {
  await page.goto(`${BASE}/app/pdf-interleave/`, { waitUntil: 'domcontentloaded' });
  await page.locator('#wb-pdf-interleave-file').waitFor({ state: 'attached' });
};
const setFiles = (names) => page.locator('#wb-pdf-interleave-file').setInputFiles(names.map(fx));
const run = () => page.locator('[data-wb-run]').click();

const outcome = async () => {
  const link = page.locator('[data-wb-actions] a[download]');
  const err = page.locator('[data-wb-error]');
  const end = Date.now() + 60000;
  while (Date.now() < end) {
    if (await link.isVisible().catch(() => false)) return { kind: 'download', name: await link.getAttribute('download'), meta: await page.locator('[data-wb-meta]').textContent() };
    if (await err.isVisible().catch(() => false)) return { kind: 'error', text: await err.textContent(), status: await page.locator('[data-wb-status]').textContent() };
    await page.waitForTimeout(150);
  }
  return { kind: 'timeout', status: await page.locator('[data-wb-status]').textContent() };
};

for (const [label, names] of [
  ['protected second', ['simple-3p.pdf', 'protected.pdf']],
  ['protected first', ['protected.pdf', 'simple-3p.pdf']],
  ['corrupt among valid', ['simple-3p.pdf', 'corrupt.pdf']],
  ['zero-byte among valid', ['simple-3p.pdf', 'zero-byte.pdf']],
  ['not-a-pdf among valid', ['simple-3p.pdf', 'not-a-pdf.pdf']],
  ['one file', ['simple-3p.pdf']],
  ['three files', ['simple-3p.pdf', 'one-page.pdf', 'twelve-pages.pdf']],
  ['same file twice', ['simple-3p.pdf', 'simple-3p.pdf']],
]) {
  await open();
  await setFiles(names);
  await page.waitForTimeout(300);
  await run();
  const res = await outcome();
  console.log(`\n### ${label}:`, JSON.stringify(res));
  if (res.kind === 'download') {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-wb-actions] a[download]').click()]);
    const p = await dl.path();
    const bytes = await readFile(p);
    console.log('   bytes:', bytes.length, 'header:', bytes.subarray(0, 5).toString());
    await page.screenshot({ path: path.join(HERE, `shots/probe-${label.replaceAll(' ', '-')}.png`), fullPage: true });
  } else {
    await page.screenshot({ path: path.join(HERE, `shots/probe-${label.replaceAll(' ', '-')}.png`), fullPage: true });
  }
}
console.log('\nerrors:', errors);
await browser.close();
