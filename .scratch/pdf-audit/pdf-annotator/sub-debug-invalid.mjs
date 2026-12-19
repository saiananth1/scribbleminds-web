import path from 'node:path';
import { launch, newPage, pick, waitReady, sheetReady, here, BASE } from './sub-lib.mjs';

const browser = await launch();
const { context, page, issues } = await newPage(browser);
await page.goto(BASE + '/app/pdf-annotator/', { waitUntil: 'domcontentloaded' });
await pick(page, path.join(here, 'sub-two-page.pdf'));
await waitReady(page);
await sheetReady(page);

const state = async (label) => {
  const busy = await page.locator('[data-save]').textContent();
  const err = await page.locator('[data-error]').textContent();
  const status = await page.locator('[data-status]').textContent();
  const resultHidden = await page.locator('[data-result]').evaluate((el) => el.hidden);
  console.log(label, JSON.stringify({ busy, err, status, resultHidden }));
};

await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
await page.waitForTimeout(1500);
await state('after empty save');
await page.getByLabel('Note', { exact: true }).check();
const box = await page.locator('[data-overlay]').boundingBox();
await page.locator('[data-overlay]').click({ position: { x: box.width * 0.5, y: box.height * 0.5 } });
await page.waitForTimeout(300);
await state('after note place');
await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
await page.waitForTimeout(1500);
await state('after empty-note save');
await page.locator('[data-note]').fill('A'.repeat(600));
await page.waitForTimeout(300);
await state('after 600 fill');
const val = await page.locator('[data-note]').inputValue();
console.log('noteInput length', val.length, 'inline editor count', await page.locator('[data-inline-editor]').count());
await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
await page.waitForTimeout(1500);
await state('after long-note save');
console.log('issues', JSON.stringify(issues));
await context.close();
await browser.close();
