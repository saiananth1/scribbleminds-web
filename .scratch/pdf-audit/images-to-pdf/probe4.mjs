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

const picker = page.locator('input[type=file][data-picker]');
const status = () => page.locator('[data-status]').textContent();
const error = () => page.locator('[data-error]').textContent();
const captions = () => page.locator('[data-list] > li span').evaluateAll((els) => els.map((e) => e.textContent).filter((t) => /^\d+\. /.test(t ?? '')));

async function fresh() { await page.goto(`${BASE}/app/images-to-pdf/`, { waitUntil: 'networkidle' }); }
async function addInputs(paths) { await picker.setInputFiles(paths); await page.waitForTimeout(1000); }

async function waitOutcome(maxS = 240) {
  const t0 = Date.now();
  let last = '';
  for (let i = 0; i < maxS * 2; i++) {
    await page.waitForTimeout(1000);
    const s = (await status())?.trim() ?? '';
    const e = (await error())?.trim() ?? '';
    const link = await page.getByRole('link', { name: /Download PDF/ }).count();
    if (`${s}|${e}` !== last) { console.log(`   +${Math.round((Date.now() - t0) / 1000)}s status=${JSON.stringify(s)} error=${JSON.stringify(e)} link=${link}`); last = `${s}|${e}`; }
    if (link) return { ok: true, seconds: Math.round((Date.now() - t0) / 1000) };
    if (e) return { ok: false, error: e, seconds: Math.round((Date.now() - t0) / 1000) };
  }
  return { ok: false, error: 'timeout' };
}

async function download(label) {
  const link = page.getByRole('link', { name: /Download PDF/ });
  const summary = (await page.locator('[data-result-summary]').textContent())?.trim();
  const dlPromise = page.waitForEvent('download', { timeout: 60000 });
  await link.click();
  const dl = await dlPromise;
  const saved = path.join(OUT, `${label}.pdf`);
  await dl.saveAs(saved);
  const pdf = await PDFDocument.load(fs.readFileSync(saved));
  const pages = pdf.getPages();
  const info = pages.map((p) => {
    const xo = p.node.Resources()?.lookup(pdf.context.obj('XObject'));
    return { w: Math.round(p.getWidth()), h: Math.round(p.getHeight()), xo: xo ? xo.keys().length : 0 };
  });
  console.log(`   DOWNLOAD ${dl.suggestedFilename()} pages=${pages.length} summary=${JSON.stringify(summary)}`);
  console.log(`   PAGE INFO ${JSON.stringify(info)}`);
  return { pages: pages.length, info };
}

// ---------- A. 10 mixed valid images, fit + small margin ----------
console.log('== A. mixed valid (fit, small margin) ==');
await fresh();
const ten = ['rgb.jpg', 'scene.png', 'red-and-transparent.bmp', 'rgba.gif', 'rgba.webp', 'still.heic', 'phone-size.heic', 'rgba.tiff', 'two-pages.tiff', 'oriented.jpg'];
await addInputs(ten.map((n) => path.join(FIX, n)));
console.log('   captions:', JSON.stringify(await captions()));
await page.getByLabel('Paper size').selectOption('fit');
await page.getByLabel('Margins').selectOption('small');
await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
console.log('   outcome:', JSON.stringify(await waitOutcome()));
await download('mix-ten-fit-small');

// ---------- B. A4 landscape ----------
console.log('== B. A4 landscape ==');
await fresh();
await addInputs([path.join(FIX, 'scene.png'), path.join(FIX, 'rgb.jpg')]);
await page.getByLabel('Paper size').selectOption('a4');
await page.getByRole('combobox', { name: 'Orientation' }).selectOption('landscape');
await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
console.log('   outcome:', JSON.stringify(await waitOutcome()));
await download('a4-landscape-two');

// ---------- C. Letter portrait, margin large ignored ----------
console.log('== C. Letter portrait ==');
await fresh();
await addInputs([path.join(FIX, 'scene.png')]);
await page.getByLabel('Paper size').selectOption('letter');
await page.getByLabel('Margins').selectOption('large');
await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
console.log('   outcome:', JSON.stringify(await waitOutcome()));
await download('letter-one');

// ---------- D. Fit landscape + large margin ----------
console.log('== D. fit landscape large margin ==');
await fresh();
await addInputs([path.join(FIX, 'scene.png')]);
await page.getByLabel('Paper size').selectOption('fit');
await page.getByRole('combobox', { name: 'Orientation' }).selectOption('landscape');
await page.getByLabel('Margins').selectOption('large');
await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
console.log('   outcome:', JSON.stringify(await waitOutcome()));
await download('fit-landscape-large');

// ---------- E. invalid at run: animated png, corrupt jpg, corrupt png; then recovery ----------
console.log('== E. animated PNG then recovery ==');
await fresh();
await addInputs([path.join(FIX, 'motion-apng.png'), path.join(FIX, 'scene.png')]);
await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
console.log('   outcome:', JSON.stringify(await waitOutcome(60)));
const badRow = page.locator('[data-list] > li').filter({ hasText: 'motion-apng.png' });
await badRow.getByRole('button', { name: /^Remove / }).click();
await page.waitForTimeout(300);
await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
console.log('   recovery outcome:', JSON.stringify(await waitOutcome(120)));
if (!(await page.getByRole('link', { name: /Download PDF/ }).count())) console.log('   recovery FAILED: no download link');
else await download('apng-recovered');

for (const [label, file] of [['corrupt-jpg', path.join(OUT, 'corrupt.jpg')], ['corrupt-png', path.join(OUT, 'corrupt.png')]]) {
  console.log(`== E2. ${label} ==`);
  await fresh();
  await addInputs([file]);
  await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
  console.log('   outcome:', JSON.stringify(await waitOutcome(60)));
}

// ---------- F. oversized image > 10MB via trailing garbage ----------
console.log('== F. >10MB image ==');
const bigJpg = path.join(OUT, 'big.jpg');
fs.writeFileSync(bigJpg, Buffer.concat([fs.readFileSync(path.join(FIX, 'rgb.jpg')), Buffer.alloc(11 * 1024 * 1024)]));
await fresh();
await addInputs([bigJpg]);
console.log('   error:', JSON.stringify((await error())?.trim()));

// ---------- G. 31 images ----------
console.log('== G. 31 images ==');
await fresh();
await addInputs(Array.from({ length: 31 }, () => path.join(FIX, 'scene.png')));
console.log('   error:', JSON.stringify((await error())?.trim()), 'rows:', await page.locator('[data-list] > li').count());

// ---------- H. duplicate same image ----------
console.log('== H. duplicate ==');
await fresh();
await addInputs([path.join(FIX, 'scene.png'), path.join(FIX, 'scene.png')]);
console.log('   status:', JSON.stringify((await status())?.trim()), 'captions:', JSON.stringify(await captions()));
await page.getByRole('button', { name: 'Create PDF', exact: true }).click();
console.log('   outcome:', JSON.stringify(await waitOutcome(120)));
await download('duplicate-two');

console.log('LOGS:', JSON.stringify(logs, null, 2));
await browser.close();
