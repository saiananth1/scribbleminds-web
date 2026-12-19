// Corpus upload audit for /app/crop-pdf-pages/ and /pdf-tools/crop-pdf-pages/.
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4321';
const CORPUS = new URL('../../pdf-edge-corpus/files/', import.meta.url).pathname;
const OUT = new URL('.', import.meta.url).pathname;
await mkdir(OUT, { recursive: true });

const fixtures = [
  'simple-3p.pdf', 'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf',
  'acroform.pdf', 'attachment.pdf', 'scanned.pdf', 'one-page.pdf', 'twelve-pages.pdf',
  'sixty-pages.pdf', 'blank-mixed.pdf', 'corrupt.pdf', 'zero-byte.pdf', 'not-a-pdf.pdf', 'protected.pdf',
];

const report = { route: {}, fixtures: {}, console: [], pageErrors: [], failedRequests: [] };

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();

page.on('pageerror', (err) => report.pageErrors.push(String(err)));
page.on('console', (msg) => {
  if (msg.type() === 'error') report.console.push(`[${msg.location().url}] ${msg.text()}`);
});
page.on('requestfailed', (req) => {
  const failure = req.failure()?.errorText ?? '';
  if (!/ERR_ABORTED/.test(failure)) report.failedRequests.push(`${req.url()} :: ${failure}`);
});

async function upload(name) {
  await page.goto(`${BASE}/app/crop-pdf-pages/`, { waitUntil: 'networkidle' });
  await page.locator('[data-picker]').setInputFiles(`${CORPUS}/${name}`);
  try {
    await page.waitForFunction(() => {
      const err = document.querySelector('[data-error]')?.textContent?.trim();
      const st = document.querySelector('[data-status]')?.textContent?.trim();
      const rows = document.querySelectorAll('[data-list] > li').length;
      return Boolean(err) || rows > 0 || (st && !/Opening PDF/.test(st));
    }, { timeout: 20000 });
  } catch {
    // fall through: record observed state below
  }
  await page.waitForTimeout(600);
  const state = await page.evaluate(() => {
    const q = (sel) => document.querySelector(sel);
    return {
      status: q('[data-status]')?.textContent?.trim() ?? '',
      error: q('[data-error]')?.textContent?.trim() ?? '',
      rows: document.querySelectorAll('[data-list] > li').length,
      controlsHidden: q('[data-controls]')?.hidden ?? null,
      runDisabled: q('[data-run]')?.disabled ?? null,
      checked: document.querySelectorAll('[data-list] input[type=checkbox]:checked').length,
      scopeRadios: [...document.querySelectorAll('[data-crop-scope]')].map(r => ({ v: r.value, c: r.checked, d: r.disabled })),
      zoom: q('[data-zoom]')?.textContent?.trim() ?? '',
      summary: q('[data-crop-summary]')?.textContent?.trim() ?? '',
      previewStatus: q('[data-preview-status]')?.textContent?.trim() ?? '',
    };
  });
  report.fixtures[name] = state;
  if (['simple-3p.pdf', 'rotated.pdf', 'protected.pdf', 'corrupt.pdf'].includes(name)) {
    await page.screenshot({ path: `${OUT}corpus-${name.replace('.pdf', '')}.png`, fullPage: false });
  }
  return state;
}

for (const name of fixtures) await upload(name);
await browser.close();
await writeFile(`${OUT}01-corpus.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
