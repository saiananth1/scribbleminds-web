import path from 'node:path';
import { launch, newPage, pick, waitReady, sheetReady, here, BASE } from './sub-lib.mjs';

const browser = await launch();
const { context, page } = await newPage(browser);
await page.goto(BASE + '/app/pdf-annotator/', { waitUntil: 'domcontentloaded' });
await pick(page, path.join(here, 'sub-two-page.pdf'));
await waitReady(page);
await sheetReady(page);
for (let i = 0; i < 4; i += 1) await page.getByRole('button', { name: 'Zoom in' }).click();
console.log('zoom', await page.locator('[data-zoom]').textContent());
const stage = page.locator('[data-stage]');
const box = await stage.boundingBox();
console.log('stage', JSON.stringify(box), await stage.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, sh: el.scrollHeight, ch: el.clientHeight, sl: el.scrollLeft, st: el.scrollTop })));
await page.getByLabel('Hand', { exact: true }).check();
console.log('before', await page.evaluate(() => ({ y: window.scrollY, x: window.scrollX })));
await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.5);
await page.mouse.down();
for (let i = 1; i <= 10; i += 1) {
  await page.mouse.move(box.x + box.width * 0.7 - i * 20, box.y + box.height * 0.5 - i * 6);
  console.log(
    'step',
    i,
    await page.evaluate(() => ({ y: Math.round(window.scrollY), x: Math.round(window.scrollX) })),
    await stage.evaluate((el) => ({ sl: el.scrollLeft, st: el.scrollTop })),
  );
}
await page.mouse.up();
console.log('after', await page.evaluate(() => ({ y: window.scrollY, x: window.scrollX })), await stage.evaluate((el) => ({ sl: el.scrollLeft, st: el.scrollTop })));
await context.close();
await browser.close();
