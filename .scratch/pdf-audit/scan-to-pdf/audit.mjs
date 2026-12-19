import { chromium } from '@playwright/test';
import { mkdir, readFile, writeFile, copyFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument, PDFName } from 'pdf-lib';
import sharp from 'sharp';
import crypto from 'node:crypto';

const BASE = process.env.BASE ?? 'http://127.0.0.1:4361';
const ROOT = process.cwd();
const SCRATCH = path.join(ROOT, '.scratch/pdf-audit/scan-to-pdf');
const GEN = path.join(SCRATCH, 'generated');
const SHOTS = path.join(SCRATCH, 'screenshots');
const F = (n) => path.join(ROOT, 'tests/fixtures/image-tools', n);
const CORPUS = (n) => path.join(ROOT, '.scratch/pdf-edge-corpus/files', n);
const PUBLIC = '/pdf-tools/scan-to-pdf/';
const APP = '/app/scan-to-pdf/';

const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : ` :: ${detail}`}`);
}

function watch(page) {
  const issues = { consoleErrors: [], pageErrors: [], failedRequests: [] };
  page.on('console', (msg) => {
    if (msg.type() === 'error') issues.consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => issues.pageErrors.push(err.message));
  page.on('requestfailed', (req) => issues.failedRequests.push(`${req.url()} ${req.failure()?.errorText}`));
  return issues;
}

async function settle(page, ms = 150) {
  await page.waitForTimeout(ms);
}

async function addFiles(page, files) {
  await page.locator('input[data-picker]').setInputFiles(files);
  await settle(page);
}

async function payload(filePath, name = path.basename(filePath)) {
  const ext = path.extname(name).toLowerCase();
  return { name, mimeType: ext === '.png' ? 'image/png' : 'image/jpeg', buffer: await readFile(filePath) };
}

async function pickViaButton(page, name, files, index = 0) {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name, exact: true }).nth(index).click(),
  ]);
  await chooser.setFiles(files);
  await settle(page);
}

function embeddedImageSizes(pdf) {
  return pdf.getPages().map((page) => {
    const resources = page.node.Resources();
    const xobj = resources?.lookup(PDFName.of('XObject'));
    if (!xobj) return null;
    for (const [name] of xobj.entries()) {
      const stream = xobj.lookup(name);
      const dict = stream?.dict;
      if (!dict) continue;
      if (String(dict.lookup(PDFName.of('Subtype'))) !== '/Image') continue;
      return [dict.lookup(PDFName.of('Width')).asNumber(), dict.lookup(PDFName.of('Height')).asNumber()];
    }
    return null;
  });
}

async function runAndDownload(page) {
  await page.locator('[data-run]').click();
  await page.locator('[data-results]:not([hidden])').waitFor({ timeout: 90000 });
  const link = page.locator('[data-downloads] a[download]').first();
  await link.waitFor({ timeout: 30000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  const bytes = await readFile(await download.path());
  const pdf = await PDFDocument.load(bytes);
  return {
    filename: download.suggestedFilename(),
    size: bytes.length,
    pageCount: pdf.getPageCount(),
    pageDims: pdf.getPages().map((p) => [round(p.getWidth()), round(p.getHeight())]),
    imageDims: embeddedImageSizes(pdf),
  };
}

const round = (n) => Math.round(n * 100) / 100;
const dimsClose = (actual, expected, tol = 0.75) =>
  actual.length === expected.length &&
  actual.every((d, i) => Math.abs(d[0] - expected[i][0]) <= tol && Math.abs(d[1] - expected[i][1]) <= tol);
const dimsText = (d) => d.map(([w, h]) => `${w}x${h}`).join(', ');

async function rowCaptions(page) {
  return page.evaluate(() => [...document.querySelectorAll('[data-list] > li:not(.pdf-add-card-item)')].map((li) => {
    for (const span of li.querySelectorAll(':scope > span')) {
      if (span.hasAttribute('data-grip') || span.classList.contains('pdf-scale-badge') || span.classList.contains('pdf-hint')) continue;
      return span.textContent.trim();
    }
    return null;
  }));
}

async function checkNoOverflow(page, label) {
  const info = await page.evaluate(() => {
    const iw = window.innerWidth;
    const sw = document.documentElement.scrollWidth;
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > iw + 1 && getComputedStyle(el).visibility !== 'hidden') {
        offenders.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ').slice(0, 3).join('.')} right=${Math.round(r.right)}`);
      }
    }
    return { iw, sw, body: document.body.scrollWidth, offenders: offenders.slice(0, 10) };
  });
  check(label, info.sw <= info.iw, JSON.stringify(info));
}

async function shot(page, name) {
  await page.screenshot({ path: path.join(SHOTS, name), fullPage: true });
}

// ---------------------------------------------------------------- setup
await mkdir(GEN, { recursive: true });
await mkdir(SHOTS, { recursive: true });

const rgb = F('rgb.jpg');
const scene = F('scene.png');
const oriented = F('oriented.jpg');
for (const [src, dest] of [[rgb, 'photo.jpeg'], [rgb, 'PHOTO.JPG'], [scene, 'scene.PNG']]) {
  await copyFile(src, path.join(GEN, dest));
}
for (let i = 1; i <= 31; i += 1) await copyFile(rgb, path.join(GEN, `img-${String(i).padStart(2, '0')}.jpg`));
await writeFile(path.join(GEN, 'empty.png'), '');
await writeFile(path.join(GEN, 'corrupt.png'), 'this is not an image');
await writeFile(path.join(GEN, 'corrupt.jpg'), 'this is not an image either');
await sharp({ create: { width: 9000, height: 100, channels: 3, background: '#ffffff' } }).png().toFile(path.join(GEN, 'wide-9000.png'));
await sharp(crypto.randomBytes(2000 * 2000 * 3), { raw: { width: 2000, height: 2000, channels: 3 } }).png().toFile(path.join(GEN, 'noise-12mb.png'));
await sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#cc3333' } }).jpeg({ quality: 92 }).toFile(path.join(GEN, 'large-3000x2000.jpg'));

const browser = await chromium.launch();
const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const mobile = await browser.newContext({
  viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3, acceptDownloads: true,
});

// ---------------------------------------------------------------- scenario: formats
{
  const page = await desktop.newPage();
  const issues = watch(page);
  await page.goto(BASE + PUBLIC);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));

  check('public: page loads with workspace', await page.locator('[data-pdf-workspace]').count() === 1);
  check('public: choose enabled', await page.locator('[data-choose]').isEnabled());
  check('public: camera button present', await page.getByRole('button', { name: 'Use camera', exact: true }).count() >= 1);
  check('public: capture attr on camera input', await page.locator('input[data-camera]').getAttribute('capture') === 'environment');

  // jpg, jpeg, uppercase ext, no extension (mime only), png
  await addFiles(page, [
    await payload(rgb),
    await payload(path.join(GEN, 'photo.jpeg')),
    await payload(path.join(GEN, 'PHOTO.JPG')),
    { name: 'photo-no-extension', mimeType: 'image/jpeg', buffer: await readFile(rgb) },
    await payload(scene),
    await payload(path.join(GEN, 'scene.PNG')),
  ]);
  check('formats: 6 accepted images listed', (await rowCaptions(page)).length === 6, JSON.stringify(await rowCaptions(page)));
  check('formats: status counts 6', (await page.locator('[data-status]').textContent()).includes('6 images selected'));
  await shot(page, 'public-desktop-images.png');
  const out = await runAndDownload(page);
  check('formats: filename scan.pdf', out.filename === 'scan.pdf', out.filename);
  check('formats: page count equals photo count', out.pageCount === 6, String(out.pageCount));
  check('formats: image order/aspects preserved', JSON.stringify(out.imageDims) === JSON.stringify([[48, 24], [48, 24], [48, 24], [48, 24], [120, 80], [120, 80]]), JSON.stringify(out.imageDims));
  await shot(page, 'public-desktop-result.png');

  check('console: no errors in formats scenario', issues.consoleErrors.length === 0 && issues.pageErrors.length === 0, JSON.stringify(issues));
  await page.close();
}

// ---------------------------------------------------------------- scenario: paper/orientation/margin matrix
{
  const page = await desktop.newPage();
  const issues = watch(page);
  await page.goto(BASE + PUBLIC);
  await addFiles(page, [rgb, scene, oriented]);

  const cases = [
    { paper: 'a4', orientation: 'portrait', margin: 'none', expected: [[595.28, 841.89], [595.28, 841.89], [595.28, 841.89]] },
    { paper: 'a4', orientation: 'landscape', margin: 'none', expected: [[841.89, 595.28], [841.89, 595.28], [841.89, 595.28]] },
    { paper: 'letter', orientation: 'portrait', margin: 'none', expected: [[612, 792], [612, 792], [612, 792]] },
    { paper: 'letter', orientation: 'landscape', margin: 'none', expected: [[792, 612], [792, 612], [792, 612]] },
    { paper: 'fit', orientation: 'portrait', margin: 'none', expected: [[612, 306], [612, 408], [396, 792]] },
    { paper: 'fit', orientation: 'landscape', margin: 'none', expected: [[792, 396], [792, 528], [306, 612]] },
    { paper: 'fit', orientation: 'landscape', margin: 'small', expected: [[828, 432], [828, 564], [342, 648]] },
    { paper: 'fit', orientation: 'landscape', margin: 'large', expected: [[864, 468], [864, 600], [378, 684]] },
    { paper: 'a4', orientation: 'portrait', margin: 'large', expected: [[595.28, 841.89], [595.28, 841.89], [595.28, 841.89]] },
  ];
  for (const [i, c] of cases.entries()) {
    await page.locator('[data-paper]').selectOption(c.paper);
    await page.locator('[data-orientation]').selectOption(c.orientation);
    await page.locator('[data-fit-margin]').selectOption(c.margin);
    const out = await runAndDownload(page);
    check(`matrix ${i + 1} (${c.paper}/${c.orientation}/${c.margin}): page count`, out.pageCount === 3, String(out.pageCount));
    check(`matrix ${i + 1} (${c.paper}/${c.orientation}/${c.margin}): page size`, dimsClose(out.pageDims, c.expected), `expected ${dimsText(c.expected)} got ${dimsText(out.pageDims)}`);
    check(`matrix ${i + 1}: embedded photo order`, JSON.stringify(out.imageDims) === JSON.stringify([[48, 24], [120, 80], [24, 48]]), JSON.stringify(out.imageDims));
    // changing a control after a result must clear the stale download
    await page.locator('[data-paper]').selectOption(c.paper === 'a4' ? 'letter' : 'a4');
    check(`matrix ${i + 1}: result cleared when a setting changes`, await page.locator('[data-results]').isHidden());
    await page.locator('[data-paper]').selectOption(c.paper);
  }
  check('console: no errors in matrix scenario', issues.consoleErrors.length === 0 && issues.pageErrors.length === 0, JSON.stringify(issues));
  await page.close();
}

// ---------------------------------------------------------------- scenario: reorder / remove / rotate / add more / drag
{
  const page = await desktop.newPage();
  const issues = watch(page);
  await page.goto(BASE + PUBLIC);
  await addFiles(page, [rgb, scene, oriented]);
  let captions = await rowCaptions(page);
  check('reorder: initial order', JSON.stringify(captions) === JSON.stringify(['1. rgb.jpg', '2. scene.png', '3. oriented.jpg']), JSON.stringify(captions));
  check('reorder: Move up disabled on first row', await page.locator('[data-list] > li:not(.pdf-add-card-item)').first().locator('[data-move-up]').isDisabled());
  check('reorder: Move down disabled on last row', await page.locator('[data-list] > li:not(.pdf-add-card-item)').last().locator('[data-move-down]').isDisabled());

  await page.getByRole('button', { name: 'Move scene.png up' }).click();
  captions = await rowCaptions(page);
  check('reorder: move up reorders list', JSON.stringify(captions) === JSON.stringify(['1. scene.png', '2. rgb.jpg', '3. oriented.jpg']), JSON.stringify(captions));
  check('reorder: move status announced', (await page.locator('[data-status]').textContent()).includes('moved to position 1'));

  await page.getByRole('button', { name: 'Rotate scene.png right' }).click();
  check('rotate: row shows +90°', (await rowCaptions(page))[0].includes('+90°'), JSON.stringify(await rowCaptions(page)));

  await page.getByRole('button', { name: 'Remove rgb.jpg' }).click();
  captions = await rowCaptions(page);
  check('remove: middle row removed, order kept', JSON.stringify(captions) === JSON.stringify(['1. scene.png · +90°', '2. oriented.jpg']), JSON.stringify(captions));
  check('remove: status announced', (await page.locator('[data-status]').textContent()).includes('rgb.jpg removed'));

  await page.locator('[data-paper]').selectOption('fit');
  let out = await runAndDownload(page);
  check('reorder: rotated+reordered page count', out.pageCount === 2, String(out.pageCount));
  check('reorder: rotated+reordered page sizes', dimsClose(out.pageDims, [[528, 792], [396, 792]]), dimsText(out.pageDims));
  check('reorder: rotated+reordered embedded photos', JSON.stringify(out.imageDims) === JSON.stringify([[80, 120], [24, 48]]), JSON.stringify(out.imageDims));

  // add more files appends
  await pickViaButton(page, 'Add more files', [rgb]);
  captions = await rowCaptions(page);
  check('add more: appends at end', JSON.stringify(captions) === JSON.stringify(['1. scene.png · +90°', '2. oriented.jpg', '3. rgb.jpg']), JSON.stringify(captions));

  // drag reorder: first row dropped on last row
  await page.evaluate(() => {
    const rows = [...document.querySelectorAll('[data-list] > li:not(.pdf-add-card-item)')];
    const dt = new DataTransfer();
    rows[0].dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
    rows[2].dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    rows[2].dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  });
  await settle(page);
  captions = await rowCaptions(page);
  check('drag reorder: first moved to last', JSON.stringify(captions) === JSON.stringify(['1. oriented.jpg', '2. rgb.jpg', '3. scene.png · +90°']), JSON.stringify(captions));
  out = await runAndDownload(page);
  check('drag reorder: output order follows list', JSON.stringify(out.imageDims) === JSON.stringify([[24, 48], [48, 24], [80, 120]]), JSON.stringify(out.imageDims));

  // remove all
  for (const name of ['oriented.jpg', 'rgb.jpg', 'scene.png']) {
    await page.getByRole('button', { name: `Remove ${name}` }).click();
  }
  check('remove all: controls hidden again', await page.locator('[data-controls]').isHidden());
  check('remove all: results cleared', await page.locator('[data-results]').isHidden());
  check('console: no errors in reorder scenario', issues.consoleErrors.length === 0 && issues.pageErrors.length === 0, JSON.stringify(issues));
  await page.close();
}

// ---------------------------------------------------------------- scenario: limits
{
  const page = await desktop.newPage();
  const issues = watch(page);
  await page.goto(BASE + PUBLIC);
  await addFiles(page, [rgb, scene]);
  const thirtyOne = Array.from({ length: 31 }, (_, i) => path.join(GEN, `img-${String(i + 1).padStart(2, '0')}.jpg`));
  await addFiles(page, thirtyOne);
  check('limit 31: exact error', (await page.locator('[data-error]').textContent()) === 'Choose up to 30 images and keep their combined size within 50 MB.', await page.locator('[data-error]').textContent());
  check('limit 31: prior selection retained', (await rowCaptions(page)).length === 2, String((await rowCaptions(page)).length));

  await addFiles(page, [path.join(GEN, 'noise-12mb.png')]);
  check('limit >10MB: error names file', (await page.locator('[data-error]').textContent()).startsWith('noise-12mb.png must be a nonempty JPEG or PNG'), await page.locator('[data-error]').textContent());
  check('limit >10MB: prior selection retained', (await rowCaptions(page)).length === 2);

  // exactly 30 images can be processed
  await page.goto(BASE + PUBLIC);
  await addFiles(page, thirtyOne.slice(0, 30));
  const rows = (await rowCaptions(page)).length;
  check('limit 30: 30 images accepted', rows === 30, String(rows));
  const out = await runAndDownload(page);
  check('limit 30: output has 30 pages', out.pageCount === 30, String(out.pageCount));
  check('console: no errors in limits scenario', issues.consoleErrors.length === 0 && issues.pageErrors.length === 0, JSON.stringify(issues));
  await page.close();
}

// ---------------------------------------------------------------- scenario: invalid inputs
{
  const page = await desktop.newPage();
  const issues = watch(page);
  await page.goto(BASE + PUBLIC);
  await addFiles(page, [rgb]);
  const expectedInvalid = (name) => `${name} must be a nonempty JPEG or PNG no larger than 10 MB. Export HEIC photos as JPEG first.`;
  const invalids = [
    ['rgba.webp', F('rgba.webp')],
    ['still.heic', F('still.heic')],
    ['rgba.tiff', F('rgba.tiff')],
    ['rgba.gif', F('rgba.gif')],
    ['one-page.pdf', CORPUS('one-page.pdf')],
    ['corrupt.pdf', CORPUS('corrupt.pdf')],
    ['zero-byte.pdf', CORPUS('zero-byte.pdf')],
    ['empty.png', path.join(GEN, 'empty.png')],
  ];
  for (const [name, file] of invalids) {
    await addFiles(page, [file]);
    check(`invalid ${name}: exact error`, (await page.locator('[data-error]').textContent()) === expectedInvalid(name), await page.locator('[data-error]').textContent());
    check(`invalid ${name}: selection unchanged`, (await rowCaptions(page)).length === 1);
    check(`invalid ${name}: no results`, await page.locator('[data-results]').isHidden());
  }
  await shot(page, 'public-desktop-invalid.png');

  // corrupt still image passes the picker then fails at run time
  await addFiles(page, [path.join(GEN, 'corrupt.png')]);
  await page.locator('[data-run]').click();
  await page.locator('[data-error]:not(:empty)').waitFor({ timeout: 30000 });
  check('corrupt png: run-time error', (await page.locator('[data-error]').textContent()) === 'Use a valid still JPEG or PNG. Export other photo formats such as HEIC as JPEG first.', await page.locator('[data-error]').textContent());
  check('corrupt png: no download', await page.locator('[data-results]').isHidden());

  // animated PNG
  await page.goto(BASE + PUBLIC);
  await addFiles(page, [F('motion-apng.png')]);
  await page.locator('[data-run]').click();
  await page.locator('[data-error]:not(:empty)').waitFor({ timeout: 30000 });
  check('animated png: exact error', (await page.locator('[data-error]').textContent()) === 'Choose a still PNG. Animated PNGs are unsupported.', await page.locator('[data-error]').textContent());

  // oversized dimensions
  await page.goto(BASE + PUBLIC);
  await addFiles(page, [path.join(GEN, 'wide-9000.png')]);
  await page.locator('[data-run]').click();
  await page.locator('[data-error]:not(:empty)').waitFor({ timeout: 30000 });
  check('oversized image: exact error', (await page.locator('[data-error]').textContent()) === 'An image exceeds 24 megapixels or 8,192 pixels on one side. Resize it and try again.', await page.locator('[data-error]').textContent());

  // valid again after errors
  await page.goto(BASE + PUBLIC);
  await addFiles(page, [scene]);
  const out = await runAndDownload(page);
  check('invalid inputs: page still usable afterwards', out.pageCount === 1, String(out.pageCount));
  check('console: no errors in invalid scenario', issues.consoleErrors.length === 0 && issues.pageErrors.length === 0, JSON.stringify(issues));
  await page.close();
}

// ---------------------------------------------------------------- scenario: camera / drop / preview
{
  const page = await desktop.newPage();
  const issues = watch(page);
  await page.goto(BASE + PUBLIC);

  await pickViaButton(page, 'Use camera', [rgb]);
  check('camera: chosen photo added', (await rowCaptions(page)).length === 1, JSON.stringify(await rowCaptions(page)));

  let chooser;
  [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Use camera', exact: true }).first().click(),
  ]);
  await chooser.setFiles([]);
  await settle(page);
  check('camera: cancel with no files shows fallback', (await page.locator('[data-error]').textContent()) === 'No photo was added. If the camera did not open, take a JPEG photo in your camera app and add it with Choose images.', await page.locator('[data-error]').textContent());

  // camera producing an unsupported format
  await pickViaButton(page, 'Use camera', [F('rgba.webp')]);
  check('camera: unsupported format rejected', (await page.locator('[data-error]').textContent()).startsWith('rgba.webp must be a nonempty JPEG or PNG'), await page.locator('[data-error]').textContent());

  // drop path
  await page.goto(BASE + PUBLIC);
  const dropped = (await readFile(scene)).toString('base64');
  await page.evaluate((b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], 'dropped.png', { type: 'image/png' }));
    document.querySelector('[data-drop]').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, dropped);
  await settle(page);
  check('drop: image added', (await rowCaptions(page)).length === 1, JSON.stringify(await rowCaptions(page)));

  // preview drawer
  await page.waitForTimeout(500);
  check('preview: drawer open after add on public route', await page.locator('[data-preview-drawer]').isVisible());
  await page.locator('[data-preview-drawer] canvas').first().waitFor({ timeout: 15000 });
  check('preview: canvas labelled', (await page.locator('[data-preview-drawer] canvas').first().getAttribute('aria-label')) === 'Preview of dropped.png', await page.locator('[data-preview-drawer] canvas').first().getAttribute('aria-label'));
  const zoomBefore = await page.locator('[data-preview-drawer] [data-zoom]').textContent();
  await page.locator('[data-preview-drawer] [data-zoom-in]').click();
  const zoomAfter = await page.locator('[data-preview-drawer] [data-zoom]').textContent();
  check('preview: zoom in changes percentage', zoomBefore === '100%' && zoomAfter === '125%', `${zoomBefore} -> ${zoomAfter}`);
  await page.locator('[data-preview-drawer] [data-zoom-fit]').click();
  check('preview: fit width does not throw', true);
  await page.locator('[data-preview-drawer] [data-close-preview]').click();
  check('preview: close hides drawer', await page.locator('[data-preview-drawer]').isHidden());
  check('console: no errors in camera/drop/preview scenario', issues.consoleErrors.length === 0 && issues.pageErrors.length === 0, JSON.stringify(issues));
  await page.close();
}

// ---------------------------------------------------------------- scenario: app route
{
  const page = await desktop.newPage();
  const issues = watch(page);
  await page.goto(BASE + APP);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  check('app: workspace present', await page.locator('[data-pdf-workspace]').count() === 1);
  check('app: Reset tool control present', await page.getByRole('button', { name: 'Reset tool' }).count() >= 1);
  await addFiles(page, [rgb, scene]);
  check('app: two images listed', (await rowCaptions(page)).length === 2);
  await page.locator('[data-paper]').selectOption('letter');
  await page.locator('[data-orientation]').selectOption('landscape');
  let out = await runAndDownload(page);
  check('app: letter landscape page size', dimsClose(out.pageDims, [[792, 612], [792, 612]]), dimsText(out.pageDims));
  check('app: page count', out.pageCount === 2);
  await shot(page, 'app-desktop-result.png');
  await page.getByRole('button', { name: 'Reset tool' }).first().click();
  await settle(page, 300);
  check('app: reset clears list', (await rowCaptions(page)).length === 0);
  check('app: reset restores A4', await page.locator('[data-paper]').inputValue() === 'a4');
  check('app: reset restores portrait', await page.locator('[data-orientation]').inputValue() === 'portrait');
  check('app: reset restores margins none', await page.locator('[data-fit-margin]').inputValue() === 'none');
  check('app: reset clears results', await page.locator('[data-results]').isHidden());
  check('console: no errors in app scenario', issues.consoleErrors.length === 0 && issues.pageErrors.length === 0, JSON.stringify(issues));
  await page.close();
}

// ---------------------------------------------------------------- scenario: layout desktop/mobile, public/app
for (const [ctxName, context] of [['desktop', desktop], ['mobile', mobile]]) {
  for (const [routeName, route] of [['public', PUBLIC], ['app', APP]]) {
    const page = await context.newPage();
    const issues = watch(page);
    await page.goto(BASE + route);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await checkNoOverflow(page, `layout ${ctxName}/${routeName}: no overflow initially`);
    await addFiles(page, [rgb, scene, oriented]);
    await checkNoOverflow(page, `layout ${ctxName}/${routeName}: no overflow with images`);
    const out = await runAndDownload(page);
    check(`layout ${ctxName}/${routeName}: run works`, out.pageCount === 3, String(out.pageCount));
    await checkNoOverflow(page, `layout ${ctxName}/${routeName}: no overflow with results`);
    await shot(page, `${routeName}-${ctxName}-result.png`);
    check(`console: no errors in layout ${ctxName}/${routeName}`, issues.consoleErrors.length === 0 && issues.pageErrors.length === 0, JSON.stringify(issues));
    await page.close();
  }
}

await browser.close();

const failed = checks.filter((c) => !c.ok);
await writeFile(path.join(SCRATCH, 'audit-results.json'), JSON.stringify({ checks, failed: failed.length }, null, 2));
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed; ${failed.length} failed`);
if (failed.length) {
  console.log('FAILURES:');
  for (const f of failed) console.log(`- ${f.name} :: ${f.detail}`);
}
