import fs from 'node:fs';
import path from 'node:path';
import { launch, open, selectFile, readUi, convert, verifyPdf, FIXTURES, OUT, saveJson, shot } from './harness.mjs';

const browser = await launch();
const { context, page, logs } = await open(browser);
const report = {};
const fixture = path.join(FIXTURES, 'rich-western.html');

await selectFile(page, fixture);
await page.waitForTimeout(900);
report.workspace = await readUi(page);

// Preview zoom controls.
const zoomLabel = () => page.locator('.preview-zoom-label').first().textContent();
report.zoom = { initial: await zoomLabel() };
for (const step of ['in', 'in', 'out', 'fit']) {
  const selector = step === 'in' ? '[data-zoom-in]' : step === 'out' ? '[data-zoom-out]' : '[data-zoom-fit]';
  await page.locator(selector).first().click();
  await page.waitForTimeout(150);
  report.zoom[step] = await zoomLabel();
}

// Convert.
const conversion = await convert(page, { savePath: path.join(OUT, 'controls-main.pdf') });
report.convert = conversion.ui;
report.download = conversion.download;
report.verified = conversion.download ? await verifyPdf(conversion.download.path) : null;
await shot(page, 'controls-result-desktop.png');

// Download options menu (chevron).
const chevron = page.locator('[data-compress-download-split] button, [aria-label^="Download options"]').first();
await chevron.click();
await page.waitForTimeout(200);
report.downloadMenuOpen = await page.evaluate(() => {
  const menu = document.querySelector('[data-compress-download-menu]');
  return { hidden: menu?.hidden, items: [...(menu?.querySelectorAll('button') ?? [])].map((b) => b.textContent.trim()) };
});
{
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    page.locator('[data-compress-download-menu] button').first().click(),
  ]);
  const target = path.join(OUT, 'controls-menu-download.pdf');
  await download.saveAs(target);
  report.downloadMenu = { suggestedFilename: download.suggestedFilename(), failure: await download.failure() };
}

// Export As menu: jpg and png.
for (const format of ['jpg', 'png']) {
  const trigger = page.getByRole('button', { name: 'Export As' });
  await trigger.click();
  await page.waitForTimeout(150);
  const menu = page.locator('[data-compress-export-menu]');
  const label = format === 'jpg' ? 'Image (.jpg)' : 'Image (.png)';
  const item = menu.getByRole('menuitem', { name: label }).or(menu.locator('button', { hasText: label }));
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 60000 }),
    item.first().click(),
  ]);
  const target = path.join(OUT, `controls-export.${format}`);
  await download.saveAs(target);
  const bytes = fs.readFileSync(target);
  report[`export-${format}`] = {
    suggestedFilename: download.suggestedFilename(),
    failure: await download.failure(),
    size: bytes.length,
    magic: [...bytes.subarray(0, 4)].map((b) => b.toString(16).padStart(2, '0')).join(' '),
  };
}

// Print icon button.
{
  const print = page.locator('[aria-label^="Print result"]').first();
  await print.click();
  const started = Date.now();
  let status = '';
  while (Date.now() - started < 15000) {
    status = (await page.locator('[data-status]').textContent())?.trim() ?? '';
    if (/Print dialog requested|could not be printed|preparing/i.test(status) && !/Preparing print preview/.test(status)) break;
    await page.waitForTimeout(300);
  }
  report.print = { status, error: await page.locator('[data-error-summary] [data-error]').textContent() };
}

// Delete result.
await page.locator('[aria-label="Delete result"]').first().click();
await page.waitForTimeout(500);
report.delete = await readUi(page);
await shot(page, 'controls-after-delete.png');

// Start over (fresh run, then explicit Start over button).
await selectFile(page, fixture);
await page.waitForTimeout(700);
const second = await convert(page, { savePath: path.join(OUT, 'controls-second.pdf') });
report.secondConvert = { ok: Boolean(second.download), filename: second.download?.suggestedFilename };
await page.locator('.result-reset button', { hasText: 'Start over' }).click();
await page.waitForTimeout(400);
report.startOver = await readUi(page);

// Upload again re-opens the picker.
await selectFile(page, fixture);
await page.waitForTimeout(700);
{
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser', { timeout: 10000 }),
    page.getByRole('button', { name: 'Upload again' }).click(),
  ]);
  report.uploadAgain = { opened: true, multiple: chooser.isMultiple() };
  await chooser.setFiles(path.join(FIXTURES, 'title-only.html'));
  await page.waitForTimeout(600);
  report.afterUploadAgain = await readUi(page);
}

report.logs = logs;
saveJson('controls-results.json', report);
console.log(JSON.stringify({
  zoom: report.zoom,
  convert: { error: report.convert?.error, resultsHidden: report.convert?.resultsHidden, filename: report.download?.suggestedFilename },
  verified: report.verified && { pageCount: report.verified.pageCount, sizes: report.verified.sizes, text: report.verified.text.slice(0, 300) },
  downloadMenuOpen: report.downloadMenuOpen,
  downloadMenu: report.downloadMenu,
  exportJpg: report['export-jpg'],
  exportPng: report['export-png'],
  print: report.print,
  delete: { resultsHidden: report.delete?.resultsHidden, status: report.delete?.status, selectedFiles: report.delete?.selectedFiles },
  secondConvert: report.secondConvert,
  startOver: { resultsHidden: report.startOver?.resultsHidden, status: report.startOver?.status, selectedFiles: report.startOver?.selectedFiles },
  uploadAgain: report.uploadAgain,
  afterUploadAgain: { selectedFiles: report.afterUploadAgain?.selectedFiles, workspaceVisible: report.afterUploadAgain?.workspaceVisible },
  logs: report.logs,
}, null, 2));
await context.close();
await browser.close();
