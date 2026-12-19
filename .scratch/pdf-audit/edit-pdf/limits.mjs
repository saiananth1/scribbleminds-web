import { chromium } from 'playwright';
import fs from 'node:fs';
import { PDFDocument, StandardFonts } from 'pdf-lib';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:4321';
const FIX = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/edit-pdf';

// extra fixtures
const big = `${OUT}/over-10mb.pdf`;
fs.writeFileSync(big, Buffer.concat([fs.readFileSync(`${FIX}/simple-3p.pdf`), Buffer.alloc(10 * 1024 * 1024)]));
const bigPng = `${OUT}/over-5mb.png`;
fs.writeFileSync(bigPng, Buffer.concat([fs.readFileSync(`${OUT}/logo.png`), Buffer.alloc(6 * 1024 * 1024)]));
const txtAsImage = `${OUT}/not-an-image.txt`;
fs.writeFileSync(txtAsImage, 'hello');
const many = `${OUT}/101-pages.pdf`;
{
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < 101; i++) doc.addPage([612, 792]).drawText(`Page ${i + 1}`, { x: 40, y: 700, size: 24, font });
  fs.writeFileSync(many, await doc.save());
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const logs = [];
page.on('pageerror', (e) => logs.push(`PAGEERROR: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') logs.push(`CONSOLE: ${m.text()}`); });
page.on('requestfailed', (r) => logs.push(`REQFAIL: ${r.url()} ${r.failure()?.errorText}`));
const results = [];
function check(name, ok, detail = '') { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' :: ' + detail : ''}`); }
const err = async (sel = '[data-error]') => (await page.locator(sel).textContent())?.trim() ?? '';

await page.goto(`${BASE}/app/edit-pdf/`);
await page.waitForSelector('[data-picker]', { state: 'attached' });

await page.setInputFiles('[data-picker]', big);
await page.waitForTimeout(800);
check('L1 >10MB PDF rejected', /no larger than 10 MB/.test(await err('[data-pick-error]')), await err('[data-pick-error]'));

await page.setInputFiles('[data-picker]', many);
await page.waitForFunction(() => /100 pages/.test(document.querySelector('[data-pick-error]')?.textContent ?? ''), null, { timeout: 30000 }).catch(() => {});
check('L2 101-page PDF rejected', /100 pages/.test(await err('[data-pick-error]')), await err('[data-pick-error]'));
// wait for the aborted job to settle before the next upload
await page.waitForFunction(() => !document.querySelector('[data-save]')?.disabled, null, { timeout: 30000 }).catch(() => {});

// open a good file for the image checks
await page.setInputFiles('[data-picker]', `${FIX}/simple-3p.pdf`);
await page.waitForSelector('[data-workspace]:not([hidden])', { timeout: 20000 });
await page.waitForTimeout(500);
await page.locator('input[data-kind][value="image"]').check({ force: true });
await page.setInputFiles('[data-image-picker]', txtAsImage);
await page.waitForTimeout(400);
check('L3 non-image rejected', /must be a PNG or JPEG/.test(await err()), await err());
await page.setInputFiles('[data-image-picker]', bigPng);
await page.waitForTimeout(400);
check('L4 >5MB image rejected', /no larger than 5 MB/.test(await err()), await err());

// unsupported-character text is rejected at save
await page.locator('input[data-kind][value="text"]').check({ force: true });
await page.fill('[data-text]', 'Hello ✓');
const ob = await page.locator('[data-overlay]').boundingBox();
await page.mouse.click(ob.x + ob.width * 0.2, ob.y + ob.height * 0.2);
await page.waitForTimeout(200);
await page.click('[data-save]');
await page.waitForTimeout(800);
check('L5 non-Latin text blocked at save', /outside the Latin font|Latin text/.test(await err()), await err());

// save with zero edits
await page.reload();
await page.waitForSelector('[data-picker]', { state: 'attached' });
await page.setInputFiles('[data-picker]', `${FIX}/simple-3p.pdf`);
await page.waitForSelector('[data-workspace]:not([hidden])', { timeout: 20000 });
await page.waitForTimeout(500);
await page.click('[data-save]');
await page.waitForTimeout(800);
check('L6 save with no edits blocked', /Add at least one/.test(await err()), await err());

console.log('\nLOGS:\n' + (logs.join('\n') || '(none)'));
fs.writeFileSync(`${OUT}/limits-results.json`, JSON.stringify(results, null, 2));
fs.writeFileSync(`${OUT}/limits-logs.txt`, logs.join('\n'));
await browser.close();
