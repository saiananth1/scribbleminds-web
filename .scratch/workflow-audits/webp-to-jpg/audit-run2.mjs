import { chromium } from 'playwright';
import fs from 'node:fs';
const out = '.scratch/workflow-audits/webp-to-jpg';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
await page.goto('http://127.0.0.1:4321/image-tools/webp-to-jpg/', { waitUntil: 'networkidle' });
await page.waitForTimeout(1000);
// --- still: download ---
let p = page.locator('input[type=file][data-file]');
await p.setInputFiles(['tests/fixtures/image-tools/rgba.webp']);
await page.waitForTimeout(800);
await page.locator('[data-run]').click();
await page.locator('text=Your image is ready to download').waitFor({ timeout: 15000 });
const [dl] = await Promise.all([
  page.waitForEvent('download', { timeout: 15000 }),
  page.locator('text=Download image').first().click(),
]);
const fpath = await dl.path();
const suggested = dl.suggestedFilename();
console.log('STILL download:', suggested);
const buf = fs.readFileSync(fpath);
fs.copyFileSync(fpath, `${out}/ours-rgba.jpg`);
console.log('still bytes:', buf.length, 'magic:', buf.subarray(0,3).toString('hex'));
// clear / upload-again for animation case
await page.locator('[data-upload-again]').first().click().catch(()=>{});
await page.waitForTimeout(800);
await page.locator('input[type=file][data-file]').setInputFiles(['tests/fixtures/image-tools/motion.webp']);
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/ours-animated-selected.png` });
await page.locator('[data-run]').click();
await page.locator('text=Your image is ready to download').waitFor({ timeout: 15000 });
console.log('ANIM result text:', await page.locator('text=motion.jpg').first().textContent().catch(()=>'(no motion name)'));
const [dl2] = await Promise.all([
  page.waitForEvent('download', { timeout: 15000 }),
  page.locator('text=Download image').first().click(),
]);
const buf2 = fs.readFileSync(await dl2.path());
fs.copyFileSync(await dl2.path(), `${out}/ours-motion-firstframe.jpg`);
console.log('ANIM download:', dl2.suggestedFilename(), 'bytes:', buf2.length);
// invalid file: try forcing a .txt via JS (accept restricts picker, setInputFiles bypasses)
await page.locator('[data-upload-again]').first().click().catch(()=>{});
await page.waitForTimeout(600);
fs.writeFileSync(`${out}/not-an-image.txt`, 'hello, not an image');
await page.locator('input[type=file][data-file]').setInputFiles([`${out}/not-an-image.txt`]);
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/ours-invalid.png` });
console.log('INVALID body has error:', /could not be read|valid file|unsupported|error/i.test(await page.locator('body').innerText()));
console.log('INVALID snippet:', (await page.locator('body').innerText()).slice(0, 600));
// app page
await page.goto('http://127.0.0.1:4321/app/webp-to-jpg/', { waitUntil: 'networkidle' });
await page.waitForTimeout(1000);
await page.screenshot({ path: `${out}/ours-app.png`, fullPage: true });
console.log('app title:', await page.title());
await browser.close();
