// Exercise every visible control in the excel-to-pdf app workspace once.
// Usage: VP=mobile node probe-workspace-controls.mjs
import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const BASE = process.env.BASE || 'http://127.0.0.1:4321';
const VP = process.env.VP === 'mobile' ? 'mobile' : 'desktop';
const viewport = VP === 'mobile' ? { width: 390, height: 844 } : { width: 1440, height: 1000 };
const ROOT = new URL('./', import.meta.url).pathname;
await mkdir(`${ROOT}downloads`, { recursive: true });
await mkdir(`${ROOT}shots`, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport, acceptDownloads: true });
const page = await context.newPage();
page.setDefaultTimeout(60000);
const log = { console: [], pageErrors: [], failedRequests: [], httpErrors: [] };
page.on('console', (m) => { if (m.type() === 'error') log.console.push(m.text()); });
page.on('pageerror', (e) => log.pageErrors.push(String(e)));
page.on('requestfailed', (r) => log.failedRequests.push(`${r.method()} ${r.url()} :: ${r.failure()?.errorText}`));
page.on('response', (r) => { if (r.status() >= 400) log.httpErrors.push(`${r.status()} ${r.url()}`); });

const steps = [];
const step = (name, result) => { steps.push({ name, result }); console.log(`${name}: ${typeof result === 'string' ? result : JSON.stringify(result)}`); };
const attempt = async (name, fn) => {
  try { step(name, await fn()); } catch (e) { step(name, `ERROR ${String(e).split('\n')[0]}`); await page.screenshot({ path: `${ROOT}shots/${VP}-fail-${name.replace(/\W+/g, '-')}.png`, fullPage: true }).catch(() => {}); }
};
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const budget = await readFile('/Users/sai/Documents/Scribbleminds/tests/fixtures/office/budget.xlsx');
const selectFile = () => page.locator('input[type=file]').setInputFiles({ name: 'budget.xlsx', mimeType: XLSX, buffer: budget });
async function dropFile(name, buffer, mimeType) {
  const dt = await page.evaluateHandle(({ name, mimeType, bytes }) => {
    const data = new DataTransfer();
    data.items.add(new File([Uint8Array.from(bytes)], name, { type: mimeType }));
    return data;
  }, { name, mimeType, bytes: [...buffer] });
  await page.dispatchEvent('[data-drop-zone]', 'drop', { dataTransfer: dt });
}
const zoomLabel = () => page.locator('.preview-zoom-label').first().innerText();
const waitResult = () => page.getByRole('link', { name: /Download PDF budget\.pdf/ }).waitFor({ timeout: 240000 });
const dumpMenu = async () => page.evaluate(() => [...document.querySelectorAll('[role=menuitem]')].filter((el) => !el.closest('[hidden]') && el.getBoundingClientRect().width > 0).map((el) => (el.textContent || '').trim().replace(/\s+/g, ' ')));
const layoutCheck = () => page.evaluate(() => {
  const doc = document.documentElement;
  const main = document.querySelector('main') || document.body;
  const clipped = [...main.querySelectorAll('button, a, h1, h2, h3, p, span, label')].filter((el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && s.visibility !== 'hidden' && s.display !== 'none' && (r.right > window.innerWidth + 1 || r.left < -1);
  }).slice(0, 10).map((el) => `${el.tagName.toLowerCase()} "${(el.textContent || '').trim().slice(0, 40)}" right=${Math.round(el.getBoundingClientRect().right)}`);
  return { overflowX: doc.scrollWidth > window.innerWidth, scrollWidth: doc.scrollWidth, innerWidth: window.innerWidth, clipped };
});

await page.goto(`${BASE}/app/excel-to-pdf/`, { waitUntil: 'networkidle' });
await page.evaluate(() => document.querySelector('astro-dev-toolbar')?.remove());
step('initial layout', await layoutCheck());

await attempt('drop budget.xlsx on drop zone', async () => { await dropFile('budget.xlsx', budget, XLSX); await page.waitForSelector('[data-generic-workspace]:not([hidden])'); return 'workspace opened'; });
step('selected layout', await layoutCheck());
step('zoom initial', await zoomLabel());

await attempt('Zoom in', async () => { await page.locator('[data-zoom-in]').first().click(); return await zoomLabel(); });
await attempt('Zoom out', async () => { await page.locator('[data-zoom-out]').first().click(); return await zoomLabel(); });
await attempt('Fit to width', async () => { await page.locator('[data-zoom-fit]').first().click(); return await zoomLabel(); });
await attempt('Notes tab', async () => { await page.getByRole('tab', { name: 'Notes', exact: true }).click(); return await page.locator('[role=tab][aria-selected=true]').innerText().catch(() => 'no aria-selected tab'); });
await attempt('Budget tab', async () => { await page.getByRole('tab', { name: 'Budget', exact: true }).click(); return 'clicked'; });
await attempt('Upload again', async () => {
  const chooserPromise = page.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null);
  await page.getByRole('button', { name: 'Upload again' }).click();
  const chooser = await chooserPromise;
  if (!chooser) return { noChooser: true, workspaceHidden: await page.locator('[data-generic-workspace]').isHidden() };
  await chooser.setFiles({ name: 'budget.xlsx', mimeType: XLSX, buffer: budget });
  return 'file chooser reopened; budget.xlsx set';
});
await page.waitForSelector('[data-generic-workspace]:not([hidden])');

await attempt('Convert Excel to PDF (#1)', async () => { await page.locator('[data-run]').click(); await waitResult(); return 'download link appeared'; });
await attempt('post-convert layout', async () => { const l = await layoutCheck(); await page.screenshot({ path: `${ROOT}shots/${VP}-converted.png`, fullPage: true }); return l; });
await attempt('Download PDF', async () => {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: /Download PDF budget\.pdf/ }).click()]);
  await download.saveAs(`${ROOT}downloads/${VP}-controls-budget.pdf`);
  return { suggestedFilename: download.suggestedFilename(), saved: `${ROOT}downloads/${VP}-controls-budget.pdf` };
});
await attempt('Download options menu', async () => { await page.getByRole('button', { name: /Download options/ }).click(); const items = await dumpMenu(); await page.keyboard.press('Escape'); return items; });
await attempt('Export As menu', async () => { await page.getByRole('button', { name: 'Export As', exact: true }).click(); const items = await dumpMenu(); await page.keyboard.press('Escape'); return items; });
await attempt('Print result', async () => { await page.getByRole('button', { name: /Print result/ }).click(); await page.waitForTimeout(500); return { url: page.url(), stillSamePage: page.url().includes('/app/excel-to-pdf/') }; });
await attempt('Delete result', async () => { await page.getByRole('button', { name: /Delete result/ }).click(); await page.waitForTimeout(300); return { resultsHidden: await page.locator('[data-results]').isHidden() }; });
await attempt('controls after delete', async () => page.evaluate(() => {
  const visible = (el) => { const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
  return [...document.querySelectorAll('button, a[href]')].filter(visible).map((el) => (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40));
}));
await attempt('Reset tool after delete', async () => { await page.getByRole('button', { name: 'Reset tool' }).click({ timeout: 5000 }); return 'clicked'; });
await attempt('Start over after delete', async () => { await page.getByRole('button', { name: 'Start over', exact: true }).click({ timeout: 5000 }); return 'clicked'; });

await selectFile();
await page.waitForSelector('[data-generic-workspace]:not([hidden])');
await attempt('Convert Excel to PDF (#2)', async () => { await page.locator('[data-run]').click(); await waitResult(); return 'download link appeared'; });
await attempt('Show more', async () => {
  const before = await page.locator('.compress-continue-list a').count();
  await page.getByRole('button', { name: 'Show more', exact: true }).click();
  const after = await page.locator('.compress-continue-list a').count();
  return { before, after, toggleText: await page.locator('.compress-continue-toggle').innerText() };
});
await attempt('Start over', async () => { await page.getByRole('button', { name: 'Start over', exact: true }).click(); return { resultsHidden: await page.locator('[data-results]').isHidden(), status: (await page.locator('[data-status]').innerText()).trim() }; });
await attempt('Reset tool', async () => { await page.getByRole('button', { name: 'Reset tool' }).click(); await page.waitForTimeout(300); return { dropZoneVisible: await page.locator('[data-drop-zone]').isVisible(), workspaceHidden: await page.locator('[data-generic-workspace]').isHidden() }; });

await selectFile();
await page.waitForSelector('[data-generic-workspace]:not([hidden])');
await attempt('Convert Excel to PDF (#3)', async () => { await page.locator('[data-run]').click(); await waitResult(); return 'download link appeared'; });
await attempt('Continue in Merge', async () => { await page.getByRole('link', { name: /Continue in Merge/ }).click(); await page.waitForLoadState('domcontentloaded'); return { url: page.url() }; });

await writeFile(`${ROOT}workspace-controls-${VP}.json`, JSON.stringify({ VP, viewport, steps, log }, null, 2));
await context.close();
await browser.close();
