import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';
import { PDFDocument } from 'pdf-lib';

const BASE = 'http://127.0.0.1:4361';
const ROOT = '/Users/sai/Documents/Scribbleminds';
const FIX = path.join(ROOT, 'tests/fixtures/image-tools');
const OUT = path.join(ROOT, '.scratch/pdf-audit/images-to-pdf');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const logs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`[console.${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
page.on('requestfailed', (r) => logs.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText}`));

const captions = () => page.locator('[data-list] > li span').evaluateAll((els) => els.map((e) => e.textContent).filter((t) => /^\d+\. /.test(t ?? '')));

async function add(names) {
  await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file][data-picker]').setInputFiles(names.map((n) => path.join(FIX, n)));
  await page.waitForTimeout(1200);
}

async function createAndVerify(label) {
  await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
  const link = page.getByRole('link', { name: /Download PDF/ });
  await link.waitFor({ timeout: 240000 });
  const dlPromise = page.waitForEvent('download', { timeout: 240000 });
  await link.click();
  const dl = await dlPromise;
  const saved = path.join(OUT, `${label}.pdf`);
  await dl.saveAs(saved);
  const pdf = await PDFDocument.load(fs.readFileSync(saved));
  const pages = pdf.getPages();
  const info = pages.map((p, i) => {
    const xo = p.node.Resources()?.lookup(pdf.context.obj('XObject'));
    return { i: i + 1, w: Math.round(p.getWidth()), h: Math.round(p.getHeight()), xobjects: xo ? xo.keys().length : 0 };
  });
  return { name: dl.suggestedFilename(), pages: pages.length, info, size: fs.statSync(saved).size };
}

// ---------- 1. Reorder / rotate / remove / margins ----------
const eleven = ['rgb.jpg', 'scene.png', 'red-and-transparent.bmp', 'rgba.gif', 'rgba.webp', 'still.heic', 'phone-size.heic', 'rgba.tiff', 'gray.tiff', 'two-pages.tiff', 'oriented.jpg'];
await add(eleven);
console.log('captions before:', JSON.stringify(await captions()));
const row1 = page.locator('[data-list] > li').nth(0);
await row1.getByRole('button', { name: /Move .* down/ }).click();
await page.waitForTimeout(300);
console.log('after move-down status:', await page.locator('[data-status]').textContent());
console.log('captions after move:', JSON.stringify(await captions()));
await page.locator('[data-list] > li').nth(0).getByRole('button', { name: /Rotate .* right/ }).click();
await page.waitForTimeout(300);
console.log('caption after rotate:', (await captions())[0]);
const removedName = (await captions())[1];
await page.locator('[data-list] > li').nth(1).getByRole('button', { name: /^Remove / }).click();
await page.waitForTimeout(400);
console.log('removed:', removedName, '| status:', await page.locator('[data-status]').textContent());
console.log('captions after remove:', JSON.stringify(await captions()));

// margins small + fit
await page.getByLabel('Paper size').selectOption('fit');
await page.getByLabel('Margins').selectOption('small');
const result = await createAndVerify('fit-small-10');
console.log('RESULT fit-small:', JSON.stringify({ name: result.name, pages: result.pages, size: result.size }));
console.log('page info:', JSON.stringify(result.info));

// ---------- 2. A4 landscape ----------
await add(['scene.png', 'rgb.jpg']);
await page.getByLabel('Paper size').selectOption('a4');
await page.getByRole('combobox', { name: 'Orientation' }).selectOption('landscape');
await page.getByLabel('Margins').selectOption('large'); // should be ignored on A4
const a4 = await createAndVerify('a4-landscape-2');
console.log('RESULT a4-landscape:', JSON.stringify({ pages: a4.pages, info: a4.info }));

// ---------- 3. Letter portrait ----------
await add(['scene.png']);
await page.getByLabel('Paper size').selectOption('letter');
const letter = await createAndVerify('letter-1');
console.log('RESULT letter:', JSON.stringify({ pages: letter.pages, info: letter.info }));

console.log('LOGS:', JSON.stringify(logs, null, 2));
await browser.close();
