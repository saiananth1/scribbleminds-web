import fs from 'node:fs';
import path from 'node:path';
import { OUT, compress, launch, open, readUi, saveJson, selectFile, settle } from './harness.mjs';

const browser = await launch();
const { page, logs } = await open(browser);
const steps = [];
const snap = async (label, extra = {}) => {
  const ui = await readUi(page);
  steps.push({ label, ...ui, ...extra });
  return ui;
};

await page.evaluate(() => {
  window.__printCalls = 0;
  window.print = () => { window.__printCalls += 1; window.dispatchEvent(new Event('afterprint')); };
});

const input = '.scratch/pdf-edge-corpus/files/acroform.pdf';
const multi = '.scratch/pdf-edge-corpus/files/simple-3p.pdf';

await snap('initial');

// Choose PDF through the real file chooser.
{
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('button[data-choose]')]);
  await chooser.setFiles(input);
  await settle(page);
  await snap('selected acroform', { meta: await page.locator('[data-generic-meta]').innerText().catch(() => '') });
}

// Zoom controls.
for (const name of ['Zoom in', 'Zoom in', 'Zoom out', 'Fit to width']) {
  await page.getByRole('button', { name }).click();
  await page.waitForTimeout(150);
  const zoom = await page.evaluate(() => [...document.querySelectorAll('button, [role="status"]')].map((el) => el.textContent.trim()).filter((t) => /%|Fit/.test(t)).slice(0, 6));
  steps.push({ label: `click ${name}`, zoom });
}

// Upload again replaces the file.
{
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Upload again' }).click()]);
  await chooser.setFiles(multi);
  await settle(page);
  await snap('upload again with simple-3p', { meta: await page.locator('[data-generic-meta]').innerText().catch(() => '') });
}

// Clear selection only exists in the hero selection list (not shown once the
// workspace takes over for this single-file tool); record its state.
{
  const visible = await page.locator('[data-clear]').isVisible().catch(() => false);
  steps.push({ label: 'clear-selection visibility', visible });
  if (visible) {
    await page.locator('[data-clear]').click();
    await page.waitForTimeout(300);
    await snap('clear selection');
  }
}

// Re-select via drag and drop.
{
  const bytes = [...fs.readFileSync(input)];
  const dataTransfer = await page.evaluateHandle((data) => {
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array(data)], 'acroform.pdf', { type: 'application/pdf' }));
    return dt;
  }, bytes);
  await page.dispatchEvent('[data-drop-zone]', 'drop', { dataTransfer });
  await settle(page);
  await snap('drag-drop acroform');
}

// Each level radio updates the estimate.
for (const level of ['moderate', 'strong', 'basic']) {
  await page.check(`input[name="level"][value="${level}"]`);
  await settle(page);
  await snap(`level ${level}`);
}

// Compress at basic and inspect the result controls.
const first = await compress(page, { level: 'basic', savePath: path.join(OUT, 'controls-first-download.pdf') });
steps.push({ label: 'compress basic', ui: first.ui, download: first.download });

// Try another level returns to settings.
await page.getByRole('button', { name: 'Try another level' }).click();
await page.waitForTimeout(200);
await snap('try another level');

// Recompress at moderate.
const second = await compress(page, { level: 'moderate', savePath: path.join(OUT, 'controls-second-download.pdf') });
steps.push({ label: 'compress moderate after retry', ui: second.ui, download: second.download, resultRows: await page.locator('[data-result-list] > li').count() });

// Download split menu: open, inspect, click the Print item once and the Download item once.
{
  const trigger = page.locator('[data-compress-download-split] button[aria-haspopup="menu"]');
  await trigger.click();
  const items = await page.locator('[data-compress-download-menu] [role="menuitem"]').allInnerTexts();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-compress-download-menu] [role="menuitem"]', { hasText: 'Download PDF' }).click()]);
  await dl.saveAs(path.join(OUT, 'controls-menu-download.pdf'));
  await trigger.click();
  await page.locator('[data-compress-download-menu] [role="menuitem"]', { hasText: 'Print' }).click();
  await page.waitForTimeout(2500);
  steps.push({ label: 'download menu', items, menuDownload: dl.suggestedFilename(), printCalls: await page.evaluate(() => window.__printCalls), status: await page.locator('[data-status]').innerText() });
}

// Print icon button.
{
  await page.evaluate(() => { window.__printCalls = 0; });
  await page.getByRole('button', { name: /^Print result/ }).click();
  await page.waitForTimeout(2500);
  steps.push({ label: 'print icon', printCalls: await page.evaluate(() => window.__printCalls), status: await page.locator('[data-status]').innerText() });
}

// Export As JPG (one page -> single file) and PNG.
for (const [label, ext, save] of [['Image (.jpg)', 'jpg', 'controls-export.jpg'], ['Image (.png)', 'png', 'controls-export.png']]) {
  await page.getByRole('button', { name: 'Export As' }).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: label }).click()]);
  await dl.saveAs(path.join(OUT, save));
  await page.waitForTimeout(300);
  steps.push({ label: `export ${ext}`, suggested: dl.suggestedFilename(), bytes: fs.statSync(path.join(OUT, save)).size, status: await page.locator('[data-status]').innerText() });
}

// Show more / Show less.
{
  const before = await page.locator('[data-compress-continue] li').count();
  await page.getByRole('button', { name: 'Show more' }).click();
  const after = await page.locator('[data-compress-continue] li').count();
  await page.getByRole('button', { name: 'Show less' }).click();
  const collapsed = await page.locator('[data-compress-continue] li').count();
  steps.push({ label: 'show more/less', before, after, collapsed });
}

// Delete result.
await page.getByRole('button', { name: 'Delete result' }).click();
await page.waitForTimeout(500);
await snap('delete result');

// Reset tool from the header (only present while a file is loaded).
{
  const reset = page.getByRole('button', { name: 'Reset tool' });
  const visible = await reset.isVisible().catch(() => false);
  steps.push({ label: 'reset-tool visibility after delete', visible });
  if (visible) {
    await reset.click();
    await page.waitForTimeout(500);
    await snap('reset tool');
  }
}

await page.screenshot({ path: path.join(OUT, 'controls-desktop.png'), fullPage: true });
await browser.close();
saveJson('controls-results.json', { steps, logs });
console.log(JSON.stringify(steps.map(({ label, ...rest }) => ({ label, ...rest })), null, 2).slice(0, 12000));
console.log('LOGS', logs);
