// Full conversion + refusal probe for excel-to-pdf.
// Usage: node probe-convert.mjs [desktop|mobile|landing]...
import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:4361';
const ROOT = new URL('./', import.meta.url).pathname;
const FIX = '/Users/sai/Documents/Scribbleminds/tests/fixtures/office';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
await mkdir(`${ROOT}downloads`, { recursive: true });
await mkdir(`${ROOT}shots`, { recursive: true });

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const scenarios = (process.argv.slice(2).length ? process.argv.slice(2) : ['desktop', 'mobile', 'landing']);
const VIEWPORTS = {
  desktop: { width: 1440, height: 1000 },
  mobile: { width: 390, height: 844 },
  landing: { width: 1440, height: 1000 },
};
const entries = [];

async function readPdf(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  const pdf = await task.promise;
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const content = await (await pdf.getPage(i)).getTextContent();
    pages.push(content.items.flatMap((item) => ('str' in item && item.str.trim() ? [item.str] : [])).join(' '));
  }
  await task.destroy();
  return pages;
}

function attachLogging(page, log) {
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') log.console.push(`[${msg.type()}] ${msg.text()}`);
  });
  page.on('pageerror', (err) => log.pageErrors.push(String(err)));
  page.on('requestfailed', (req) => log.failedRequests.push(`${req.method()} ${req.url()} :: ${req.failure()?.errorText}`));
  page.on('response', (res) => { if (res.status() >= 400) log.httpErrors.push(`${res.status()} ${res.url()}`); });
  page.on('request', (req) => { if (req.url().includes('/api/') || req.method() === 'POST') log.posts.push(`${req.method()} ${req.url()}`); });
}

async function choose(page, name, buffer, mimeType) {
  await page.locator('input[type=file]').setInputFiles({ name, mimeType, buffer });
}

// The stale dev server on hand does not serve the two big engine assets; feed
// them straight from node_modules so the browser-side engine can boot.
const WASM_DIR = '/Users/sai/Documents/Scribbleminds/node_modules/@matbee/libreoffice-converter/wasm';
async function stubEngineAssets(page) {
  await page.route('**/office-wasm/soffice.wasm', (route) => route.fulfill({ path: `${WASM_DIR}/soffice.wasm`, contentType: 'application/wasm' }));
  await page.route('**/office-wasm/soffice.data', (route) => route.fulfill({ path: `${WASM_DIR}/soffice.data`, contentType: 'application/octet-stream' }));
}

const browser = await chromium.launch({ channel: 'chrome' });
async function dropFile(page, name, buffer, mimeType) {
  const dt = await page.evaluateHandle(({ name, mimeType, bytes }) => {
    const data = new DataTransfer();
    data.items.add(new File([Uint8Array.from(bytes)], name, { type: mimeType }));
    return data;
  }, { name, mimeType, bytes: [...buffer] });
  await page.dispatchEvent('[data-drop-zone]', 'drop', { dataTransfer: dt });
}

for (const scenario of scenarios) {
  const vp = VIEWPORTS[scenario];
  const context = await browser.newContext({ viewport: vp, acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  await stubEngineAssets(page);
  const log = { console: [], pageErrors: [], failedRequests: [], httpErrors: [], posts: [] };
  attachLogging(page, log);
  const entry = { scenario, viewport: vp, steps: [], log };
  entries.push(entry);
  const step = (name, detail) => { entry.steps.push({ name, detail }); console.log(`[${scenario}] ${name}: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`); };

  try {
    if (scenario === 'landing') {
      await page.goto(`${BASE}/pdf-tools/excel-to-pdf/`, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());
      step('goto', page.url());
      await choose(page, 'budget.xlsx', await readFile(`${FIX}/budget.xlsx`), XLSX_MIME);
      step('chose budget.xlsx', await page.locator('[data-selection]').innerText().catch(() => 'no selection'));
      await page.getByRole('button', { name: 'Convert Excel to PDF', exact: true }).click();
      const link = page.getByRole('link', { name: 'Download PDF budget.pdf', exact: true });
      await link.waitFor({ timeout: 240000 });
      step('download link visible', true);
      const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
      const path = `${ROOT}downloads/${scenario}-budget.pdf`;
      await download.saveAs(path);
      const pages = await readPdf(await readFile(path));
      step('pdf verification', { filename: download.suggestedFilename(), pageCount: pages.length, text: pages.join(' | ').slice(0, 500) });
      await page.screenshot({ path: `${ROOT}shots/${scenario}-after-convert.png`, fullPage: true });
    } else {
      await page.goto(`${BASE}/app/excel-to-pdf/`, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());
      step('goto', page.url());
      step('crossOriginIsolated', await page.evaluate(() => self.crossOriginIsolated));

      // Invalid inputs first (fast paths), then the real conversion.
      const wrongType = [
        ['ledger.ods', await readFile(`${FIX}/ledger.ods`)],
        ['corrupt.pdf', await readFile(`${CORPUS}/corrupt.pdf`)],
        ['zero-byte.pdf', await readFile(`${CORPUS}/zero-byte.pdf`)],
        ['not-a-pdf.pdf', await readFile(`${CORPUS}/not-a-pdf.pdf`)],
        ['simple-3p.pdf', await readFile(`${CORPUS}/simple-3p.pdf`)],
      ];
      for (const [name, buffer] of wrongType) {
        await choose(page, name, buffer, 'application/octet-stream');
        const msg = (await page.locator('[data-group-error]').innerText()).trim();
        const err = (await page.locator('[data-error]').innerText()).trim();
        step(`refuse ${name}`, { groupError: msg, summaryError: err });
        await page.locator('[data-clear]').click().catch(() => {});
      }
      // zero-byte with xlsx name -> empty message
      await choose(page, 'zero-byte.xlsx', Buffer.alloc(0), XLSX_MIME);
      step('refuse zero-byte.xlsx', { groupError: (await page.locator('[data-group-error]').innerText()).trim(), summaryError: (await page.locator('[data-error]').innerText()).trim() });
      await page.locator('[data-clear]').click().catch(() => {});

      // corrupt bytes named .xlsx -> processor invalid message after Convert
      await choose(page, 'fake.xlsx', await readFile(`${CORPUS}/corrupt.pdf`), XLSX_MIME);
      await page.getByRole('button', { name: 'Convert Excel to PDF', exact: true }).click();
      await page.locator('[data-error]').filter({ hasText: /./ }).waitFor({ timeout: 30000 }).catch(() => {});
      step('convert fake.xlsx', { summaryError: (await page.locator('[data-error]').innerText()).trim(), resultsHidden: await page.locator('[data-results]').isHidden() });
      await page.locator('[data-clear]').click().catch(() => {});

      // Real fixture: exercise Choose Excel, Clear selection and the drop zone.
      const budget = await readFile(`${FIX}/budget.xlsx`);
      const picker = page.waitForEvent('filechooser');
      await page.getByRole('button', { name: 'Choose Excel', exact: true }).click();
      await (await picker).setFiles({ name: 'budget.xlsx', mimeType: XLSX_MIME, buffer: budget });
      step('chose budget.xlsx via Choose Excel', {
        selection: (await page.locator('[data-selection]').innerText()).trim(),
        runDisabled: await page.locator('[data-run]').isDisabled(),
        runLabel: (await page.locator('[data-run]').innerText()).trim(),
      });
      await page.locator('[data-clear]').click();
      step('clear selection', {
        selectionHidden: await page.locator('[data-selection]').isHidden(),
        workspaceHidden: await page.locator('[data-generic-workspace]').isHidden(),
      });
      await dropFile(page, 'budget.xlsx', budget, XLSX_MIME);
      step('dropped budget.xlsx on drop zone', {
        selection: (await page.locator('[data-selection]').innerText()).trim(),
        runDisabled: await page.locator('[data-run]').isDisabled(),
      });
      await page.screenshot({ path: `${ROOT}shots/${scenario}-selected.png`, fullPage: true });
      await page.locator('[data-run]').click();
      const link = page.getByRole('link', { name: 'Download PDF budget.pdf', exact: true });
      await link.waitFor({ timeout: 240000 });
      step('download link visible', true);
      await page.screenshot({ path: `${ROOT}shots/${scenario}-after-convert.png`, fullPage: true });
      const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
      const path = `${ROOT}downloads/${scenario}-budget.pdf`;
      await download.saveAs(path);
      const pages = await readPdf(await readFile(path));
      step('pdf verification', { filename: download.suggestedFilename(), pageCount: pages.length, pages: pages.map((p) => p.slice(0, 300)) });
      // Start over
      const startOver = page.getByRole('button', { name: 'Start over', exact: true });
      if (await startOver.isVisible().catch(() => false)) {
        await startOver.click();
        step('start over', {
          selectionHidden: await page.locator('[data-selection]').isHidden(),
          resultsHidden: await page.locator('[data-results]').isHidden(),
          status: (await page.locator('[data-status]').innerText()).trim(),
        });
      } else {
        step('start over', 'NOT VISIBLE');
      }
    }
  } catch (error) {
    step('ERROR', String(error).slice(0, 1000));
    await page.screenshot({ path: `${ROOT}shots/${scenario}-error.png`, fullPage: true }).catch(() => {});
  }
  entry.log = log;
  await context.close();
}
await browser.close();
await writeFile(`${ROOT}convert-report-${scenarios.join("-")}.json`, JSON.stringify(entries, null, 2));
console.log('\nSaved convert-report.json');
