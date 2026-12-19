import path from 'node:path';
import { launch, newPage, pick, waitReady, sheetReady, here, BASE } from './sub-lib.mjs';

const browser = await launch();
const { context, page } = await newPage(browser);
await page.goto(BASE + '/app/pdf-annotator/', { waitUntil: 'domcontentloaded' });
await pick(page, path.join(here, 'sub-two-page.pdf'));
await waitReady(page);
await sheetReady(page);
for (let i = 0; i < 4; i += 1) await page.getByRole('button', { name: 'Zoom in' }).click();
const stage = page.locator('[data-stage]');
const box = await stage.boundingBox();
console.log('stage box', JSON.stringify(box), await stage.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, sl: el.scrollLeft })));
await page.getByLabel('Hand', { exact: true }).check();
// Drag inside the visible viewport only.
const startX = box.x + box.width * 0.7;
const startY = Math.min(box.y + 400, 700);
await page.mouse.move(startX, startY);
await page.mouse.down();
for (let i = 1; i <= 10; i += 1) await page.mouse.move(startX - i * 20, startY - i * 10);
await page.mouse.up();
console.log('after drag', await page.evaluate(() => ({ y: Math.round(window.scrollY), x: Math.round(window.scrollX) })), await stage.evaluate((el) => ({ sl: el.scrollLeft, st: el.scrollTop })));
await context.close();
await browser.close();
