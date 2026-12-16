import { chromium } from 'playwright';
const out = '.scratch/workflow-audits/jpg-to-tiff';
const b = await chromium.launch({ headless: true });
const p = await b.newPage({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
await p.goto('https://cloudconvert.com/jpg-to-tiff', { waitUntil: 'domcontentloaded', timeout: 30000 });
await p.waitForTimeout(3000);
await p.locator('input[type=file]').setInputFiles('tests/fixtures/image-tools/rgb.jpg');
await p.waitForTimeout(4000);
// options control?
const opts = p.getByRole('button', { name: /options/i });
console.log('options buttons:', await opts.count());
if (await opts.count()) { await opts.first().click(); await p.waitForTimeout(2000);
  await p.screenshot({ path: `${out}/09-competitor-options.png` });
  console.log('--- options panel ---'); console.log((await p.locator('body').innerText()).slice(0, 2500)); }
const conv = p.getByRole('button', { name: /^convert$/i });
console.log('exact convert count:', await conv.count());
await conv.first().click();
await p.waitForTimeout(8000);
await p.screenshot({ path: `${out}/10-competitor-processing.png` });
console.log('--- after convert ---'); console.log((await p.locator('body').innerText()).slice(0, 2000));
const dl = p.getByRole('button', { name: /download/i }).or(p.getByRole('link', { name: /download/i }));
console.log('download controls:', await dl.count());
if (await dl.count()) {
  try {
    const [d] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), dl.first().click()]);
    console.log('competitor download OK:', d.suggestedFilename());
  } catch (e) { console.log('download click result:', String(e).slice(0,200)); await p.screenshot({ path: `${out}/11-competitor-result.png` }); console.log((await p.locator('body').innerText()).slice(0,1500)); }
}
await b.close();
