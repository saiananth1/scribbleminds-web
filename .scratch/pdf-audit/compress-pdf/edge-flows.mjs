import fs from 'node:fs';
import path from 'node:path';
import { OUT, launch, open, readUi, saveJson, selectFile, settle } from './harness.mjs';

const browser = await launch();
const results = {};
const photo = path.join(OUT, 'fixtures/photo-3p.pdf');

// 1. Rapid level switching: the final estimate must match the final level.
{
  const { page, logs } = await open(browser);
  await selectFile(page, photo);
  await settle(page, 60000);
  await page.check('input[name="level"][value="strong"]');
  await page.check('input[name="level"][value="moderate"]');
  await page.waitForTimeout(2500);
  results.rapidSwitch = {
    checked: await page.evaluate(() => document.querySelector('input[name="level"]:checked')?.value),
    estimate: (await readUi(page)).estimate,
    logs,
  };
  await page.close();
}

// 2. Reset while compressing: must abort cleanly and not publish a result.
{
  const { page, logs } = await open(browser);
  await selectFile(page, path.join(OUT, 'fixtures/near-limit-9.9mb.pdf'));
  await settle(page, 90000);
  await page.click('[data-run]');
  await page.waitForTimeout(150);
  const reset = page.getByRole('button', { name: 'Reset tool' });
  await reset.click();
  await page.waitForTimeout(3000);
  results.resetDuringRun = {
    ui: await readUi(page),
    workspaceVisible: await page.locator('[data-generic-workspace]').isVisible().catch(() => false),
    logs,
  };
  await page.screenshot({ path: path.join(OUT, 'reset-during-run.png'), fullPage: true });
  await page.close();
}

// 3. Two PDFs dropped at once on a single-file tool.
{
  const { page, logs } = await open(browser);
  const bytes = [...fs.readFileSync('.scratch/pdf-edge-corpus/files/simple-3p.pdf')];
  const dt = await page.evaluateHandle((data) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([new Uint8Array(data)], 'one.pdf', { type: 'application/pdf' }));
    transfer.items.add(new File([new Uint8Array(data)], 'two.pdf', { type: 'application/pdf' }));
    return transfer;
  }, bytes);
  await page.dispatchEvent('[data-drop-zone]', 'drop', { dataTransfer: dt });
  await page.waitForTimeout(1000);
  results.multiDrop = { ui: await readUi(page), logs };
  await page.screenshot({ path: path.join(OUT, 'multi-drop.png'), fullPage: true });
  await page.close();
}

// 4. Error-state layout at mobile with corrupt and oversize inputs.
for (const [label, file] of [['corrupt', '.scratch/pdf-edge-corpus/files/corrupt.pdf'], ['oversize', path.join(OUT, 'fixtures/oversize-11mb.pdf')]]) {
  const { page, logs } = await open(browser, { viewport: { width: 390, height: 844 } });
  await selectFile(page, file);
  await settle(page, 60000).catch(() => {});
  if (await page.locator('[data-run]').isVisible().catch(() => false)) await page.click('[data-run]').catch(() => {});
  await page.waitForTimeout(800);
  results[`mobileError-${label}`] = {
    ui: await readUi(page),
    overflowX: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    logs,
  };
  await page.screenshot({ path: path.join(OUT, `mobile-error-${label}.png`), fullPage: true });
  await page.close();
}

await browser.close();
saveJson('edge-flow-results.json', results);
console.log(JSON.stringify(results, null, 2));
