import { chromium } from 'playwright';
const out = '.scratch/workflow-audits/jpg-to-tiff';
const b = await chromium.launch({ headless: true });
const p = await b.newPage({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
await p.goto('https://cloudconvert.com/jpg-to-tiff', { waitUntil: 'domcontentloaded', timeout: 30000 });
await p.waitForTimeout(3000);
await p.locator('input[type=file]').setInputFiles('tests/fixtures/image-tools/rgb.jpg');
await p.waitForTimeout(4000);
// dismiss options if open; click the last Convert button (bottom bar)
const convs = p.getByRole('button', { name: /convert/i });
console.log('convert-ish buttons:', await convs.count());
for (let i = 0; i < await convs.count(); i++) console.log(i, JSON.stringify((await convs.nth(i).textContent())?.trim().slice(0,40)));
await convs.last().click();
await p.waitForTimeout(9000);
await p.screenshot({ path: `${out}/10-competitor-processing.png` });
console.log('--- after convert ---'); console.log((await p.locator('body').innerText()).slice(0, 1800));
const dl = p.locator('a,button').filter({ hasText: /download/i });
console.log('download controls:', await dl.count());
for (let i = 0; i < Math.min(3, await dl.count()); i++) console.log('dl', i, JSON.stringify((await dl.nth(i).textContent())?.trim().slice(0,60)));
if (await dl.count()) {
  try {
    const [d] = await Promise.all([p.waitForEvent('download', { timeout: 25000 }), dl.first().click()]);
    const buf = Buffer.concat(await (async () => { const cs=[]; const st = await d.createReadStream(); for await (const c of st) cs.push(c); return cs; })());
    console.log('competitor download OK:', d.suggestedFilename(), buf.length, 'bytes, magic:', buf.subarray(0,4));
  } catch (e) { console.log('download blocked/gated:', String(e).slice(0,250)); await p.screenshot({ path: `${out}/11-competitor-result.png` }); }
}
await b.close();
