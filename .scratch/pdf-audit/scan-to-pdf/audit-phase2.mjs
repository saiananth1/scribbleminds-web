import { chromium } from '@playwright/test';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';

const BASE = process.env.BASE ?? 'http://127.0.0.1:4361';
const ROOT = process.cwd();
const SCRATCH = path.join(ROOT, '.scratch/pdf-audit/scan-to-pdf');
const GEN = path.join(SCRATCH, 'generated');
const SHOTS = path.join(SCRATCH, 'screenshots');
const F = (n) => path.join(ROOT, 'tests/fixtures/image-tools', n);
const PUBLIC = '/pdf-tools/scan-to-pdf/';
const APP = '/app/scan-to-pdf/';

const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : ` :: ${detail}`}`);
}
const round = (n) => Math.round(n * 100) / 100;

function watch(page) {
  const issues = { consoleErrors: [], pageErrors: [], failedRequests: [] };
  page.on('console', (m) => { if (m.type() === 'error') issues.consoleErrors.push(m.text()); });
  page.on('pageerror', (e) => issues.pageErrors.push(e.message));
  page.on('requestfailed', (r) => issues.failedRequests.push(`${r.url()} ${r.failure()?.errorText}`));
  return issues;
}
const settle = (page, ms = 200) => page.waitForTimeout(ms);
async function addFiles(page, files) {
  await page.locator('input[data-picker]').setInputFiles(files);
  await settle(page);
}
async function pickViaButton(page, name, files, index = 0) {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name, exact: true }).nth(index).click(),
  ]);
  await chooser.setFiles(files);
  await settle(page);
}
async function rowCaptions(page) {
  return page.evaluate(() => [...document.querySelectorAll('[data-list] > li:not(.pdf-add-card-item)')].map((li) => {
    for (const span of li.querySelectorAll(':scope > span')) {
      if (span.hasAttribute('data-grip') || span.classList.contains('pdf-scale-badge') || span.classList.contains('pdf-hint')) continue;
      return span.textContent.trim();
    }
    return null;
  }));
}
async function runAndDownload(page) {
  await page.locator('[data-run]').click();
  await page.locator('[data-results]:not([hidden])').waitFor({ timeout: 90000 });
  const link = page.locator('[data-downloads] a[download]').first();
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const bytes = await readFile(await download.path());
  const pdf = await PDFDocument.load(bytes);
  return {
    filename: download.suggestedFilename(),
    pageCount: pdf.getPageCount(),
    pageDims: pdf.getPages().map((p) => [round(p.getWidth()), round(p.getHeight())]),
  };
}

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const rgb = F('rgb.jpg');
const scene = F('scene.png');
const oriented = F('oriented.jpg');

// ---------------------------------------------------------- clear-selection reachability
{
  const page = await context.newPage();
  const issues = watch(page);
  await page.goto(BASE + PUBLIC);
  const empty = await page.locator('[data-clear]').evaluate((el) => ({ hidden: el.hidden, box: el.getBoundingClientRect().toJSON() }));
  check('clear: hidden with no files', empty.hidden === true, JSON.stringify(empty));
  await addFiles(page, [rgb]);
  const withFiles = await page.locator('[data-clear]').evaluate((el) => {
    const hero = el.closest('.hero-controls');
    return {
      hidden: el.hidden,
      heroDisplay: hero ? getComputedStyle(hero).display : null,
      box: el.getBoundingClientRect().toJSON(),
    };
  });
  check('BUG clear: button is reachable with files selected', withFiles.hidden === false && withFiles.heroDisplay !== 'none' && withFiles.box.width > 0, JSON.stringify(withFiles));
  await page.screenshot({ path: path.join(SHOTS, 'clear-selection-unreachable.png'), fullPage: true });
  check('console: no errors in clear scenario', issues.consoleErrors.length === 0 && issues.pageErrors.length === 0, JSON.stringify(issues));
  await page.close();
}

// ---------------------------------------------------------- margins on A4/Letter vs Fit
{
  const page = await context.newPage();
  await page.goto(BASE + PUBLIC);
  await addFiles(page, [rgb]);
  const sizes = {};
  for (const [paper, margin] of [['a4', 'none'], ['a4', 'small'], ['a4', 'large'], ['letter', 'none'], ['letter', 'large'], ['fit', 'none'], ['fit', 'small'], ['fit', 'large']]) {
    await page.locator('[data-paper]').selectOption(paper);
    await page.locator('[data-fit-margin]').selectOption(margin);
    const out = await runAndDownload(page);
    sizes[`${paper}/${margin}`] = out.pageDims[0];
  }
  console.log('margin matrix sizes:', JSON.stringify(sizes));
  check('margins: fit none/small/large differ', JSON.stringify(sizes['fit/none']) !== JSON.stringify(sizes['fit/small']) && JSON.stringify(sizes['fit/small']) !== JSON.stringify(sizes['fit/large']), JSON.stringify(sizes));
  check('BUG margins: a4 margins have an effect', JSON.stringify(sizes['a4/none']) !== JSON.stringify(sizes['a4/large']) && JSON.stringify(sizes['a4/none']) !== JSON.stringify(sizes['a4/small']), JSON.stringify(sizes));
  check('BUG margins: letter margins have an effect', JSON.stringify(sizes['letter/none']) !== JSON.stringify(sizes['letter/large']), JSON.stringify(sizes));
  await page.close();
}

// ---------------------------------------------------------- preview navigation and list interplay
{
  const page = await context.newPage();
  const issues = watch(page);
  await page.goto(BASE + PUBLIC);
  await addFiles(page, [rgb, scene, oriented]);
  await page.waitForTimeout(800);
  check('preview: one sheet per image', await page.locator('[data-preview-drawer] [data-page-index]').count() === 3, String(await page.locator('[data-preview-drawer] [data-page-index]').count()));
  await page.getByRole('button', { name: 'Preview scene.png' }).click();
  await page.waitForTimeout(500);
  check('preview: row preview selects page 2', (await page.locator('[data-list] > li').nth(1).getAttribute('data-current')) !== null);
  check('preview: status names scene.png', (await page.locator('[data-preview-status]').textContent()).includes('scene.png'), await page.locator('[data-preview-status]').textContent());
  await page.getByRole('button', { name: 'Move scene.png up' }).click();
  await page.waitForTimeout(300);
  check('preview: follows moved image', (await page.locator('[data-list] > li').nth(0).getAttribute('data-current')) !== null);
  await page.getByRole('button', { name: 'Remove oriented.jpg' }).click();
  await page.waitForTimeout(300);
  check('preview: sheets shrink after remove', await page.locator('[data-preview-drawer] [data-page-index]').count() === 2);
  await page.getByRole('button', { name: 'Remove scene.png' }).click();
  await page.getByRole('button', { name: 'Remove rgb.jpg' }).click();
  await page.waitForTimeout(300);
  check('preview: cleared when list empties', await page.locator('[data-preview-drawer] [data-page-index]').count() === 0);
  check('console: no errors in preview scenario', issues.consoleErrors.length === 0 && issues.pageErrors.length === 0, JSON.stringify(issues));
  await page.close();
}

// ---------------------------------------------------------- add-card, start over, export menu
{
  const page = await context.newPage();
  const issues = watch(page);
  await page.goto(BASE + PUBLIC);
  await addFiles(page, [rgb]);
  await pickViaButton(page, '+ Add images', [scene]);
  check('add card: appends image', (await rowCaptions(page)).length === 2, JSON.stringify(await rowCaptions(page)));
  await runAndDownload(page);
  await page.getByRole('button', { name: 'Export As' }).click();
  check('export menu: opens with two image formats', await page.locator('[data-compress-export-menu]').isVisible() && await page.locator('[data-compress-export-menu] [role=menuitem]').count() === 2);
  await page.keyboard.press('Escape');
  check('export menu: Escape closes', await page.locator('[data-compress-export-menu]').isHidden());
  await page.getByRole('button', { name: 'Start over' }).click();
  await settle(page);
  check('start over: clears list', (await rowCaptions(page)).length === 0);
  check('start over: resets paper to A4', await page.locator('[data-paper]').inputValue() === 'a4');
  check('start over: clears results', await page.locator('[data-results]').isHidden());
  check('console: no errors in add/start-over scenario', issues.consoleErrors.length === 0 && issues.pageErrors.length === 0, JSON.stringify(issues));
  await page.close();
}

// ---------------------------------------------------------- app route camera + preview
{
  const page = await context.newPage();
  const issues = watch(page);
  await page.goto(BASE + APP);
  await addFiles(page, [rgb]);
  check('app: toolbar Use camera visible with files', await page.getByRole('button', { name: 'Use camera', exact: true }).isVisible());
  await pickViaButton(page, 'Use camera', [scene]);
  check('app: camera adds image', (await rowCaptions(page)).length === 2, JSON.stringify(await rowCaptions(page)));
  check('app: preview drawer hidden by default', await page.locator('[data-preview-drawer]').isHidden());
  await page.getByRole('button', { name: 'Preview rgb.jpg' }).click();
  await page.waitForTimeout(600);
  check('app: preview opens from row', await page.locator('[data-preview-drawer]').isVisible());
  await page.locator('[data-preview-drawer] canvas').first().waitFor({ timeout: 15000 });
  check('app: preview canvas labelled', (await page.locator('[data-preview-drawer] canvas').first().getAttribute('aria-label')) === 'Preview of rgb.jpg');
  const out = await runAndDownload(page);
  check('app: camera+preview run page count', out.pageCount === 2, String(out.pageCount));
  check('console: no errors in app camera scenario', issues.consoleErrors.length === 0 && issues.pageErrors.length === 0, JSON.stringify(issues));
  await page.close();
}

// ---------------------------------------------------------- drop a PDF
{
  const page = await context.newPage();
  const issues = watch(page);
  await page.goto(BASE + PUBLIC);
  const pdfB64 = (await readFile(path.join(ROOT, '.scratch/pdf-edge-corpus/files/one-page.pdf'))).toString('base64');
  await page.evaluate((b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], 'one-page.pdf', { type: 'application/pdf' }));
    document.querySelector('[data-drop]').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, pdfB64);
  await settle(page);
  check('drop pdf: rejected with image error', (await page.locator('[data-error]').textContent()) === 'one-page.pdf must be a nonempty JPEG or PNG no larger than 10 MB. Export HEIC photos as JPEG first.', await page.locator('[data-error]').textContent());
  check('drop pdf: no rows added', (await rowCaptions(page)).length === 0);
  check('console: no errors in drop scenario', issues.consoleErrors.length === 0 && issues.pageErrors.length === 0, JSON.stringify(issues));
  await page.close();
}

await browser.close();
const failed = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed; ${failed.length} failed`);
for (const f of failed) console.log(`- ${f.name} :: ${f.detail}`);
