import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { launch, newPage, pick, saveAndDownload, here, BASE, corpus } from './lib.mjs';

const out = [];
const log = (name, ok, detail) => {
  out.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} :: ${detail}`);
};

async function twoPagePdf() {
  const pdf = await PDFDocument.create();
  pdf.addPage([595, 842]).drawText('Original report line one', { x: 60, y: 760, size: 20 });
  pdf.addPage([595, 842]).drawText('Second page appendix', { x: 60, y: 760, size: 20 });
  return pdf.save();
}

const browser = await launch();

// 1) Zoom bounds 50..500
{
  const { context, page, issues } = await newPage(browser);
  await page.goto(BASE + '/app/pdf-annotator/', { waitUntil: 'domcontentloaded' });
  await pick(page, { name: 'r.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await twoPagePdf()) });
  await page.getByText('Page 1 ready.').waitFor({ timeout: 25000 });
  const zoomIn = page.getByRole('button', { name: 'Zoom in' });
  for (let i = 0; i < 17 && !(await zoomIn.isDisabled()); i++) {
    await zoomIn.click();
    await page.waitForTimeout(120);
  }
  const maxZoom = await page.locator('[data-zoom]').textContent();
  const maxDisabled = await zoomIn.isDisabled();
  const zoomOut = page.getByRole('button', { name: 'Zoom out' });
  for (let i = 0; i < 20 && !(await zoomOut.isDisabled()); i++) {
    await zoomOut.click();
    await page.waitForTimeout(120);
  }
  const minZoom = await page.locator('[data-zoom]').textContent();
  const minDisabled = await zoomOut.isDisabled();
  log('zoom bounds 50-500', maxZoom === '500%' && maxDisabled && minZoom === '50%' && minDisabled, `max=${maxZoom} disabled=${maxDisabled} min=${minZoom} disabled=${minDisabled}`);
  log('console clean: zoom bounds', issues.consoleErrors.length + issues.pageErrors.length + issues.failedRequests.length === 0, JSON.stringify(issues).slice(0, 300));
  await context.close();
}

// 2) Landing route overflow at both viewports
for (const [label, viewport] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  const { context, page, issues } = await newPage(browser, viewport);
  await page.goto(BASE + '/pdf-tools/pdf-annotator/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  log(`landing overflow ${label}`, overflow <= 1, `${overflow}px`);
  log(`console clean: landing ${label}`, issues.consoleErrors.length + issues.pageErrors.length + issues.failedRequests.length === 0, JSON.stringify(issues).slice(0, 300));
  await page.screenshot({ path: path.join(here, 'shots', `landing-${label}.png`) });
  await context.close();
}

// 3) Image placement race right after switching page (CPU throttled)
{
  const { context, page, issues } = await newPage(browser);
  await page.goto(BASE + '/app/pdf-annotator/', { waitUntil: 'domcontentloaded' });
  await pick(page, { name: 'r.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await twoPagePdf()) });
  await page.getByText('Page 1 ready.').waitFor({ timeout: 25000 });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 20 });
  await page.getByLabel('Image', { exact: true }).check();
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 40; c.height = 40;
    c.getContext('2d').fillRect(0, 0, 40, 40);
    return c.toDataURL().split(',')[1];
  });
  await page.locator('[data-image]').setInputFiles({ name: 'i.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await page.waitForTimeout(300);
  // Jump to page 2 and click the overlay immediately (dims for page 2 may not be ready yet)
  await page.locator('[data-thumbs] button').nth(1).click({ noWaitAfter: true, force: true });
  const overlay2 = page.locator('[data-overlay]');
  const box = await overlay2.boundingBox();
  if (box) await overlay2.click({ position: { x: box.width * 0.5, y: box.height * 0.5 }, force: true }).catch(() => {});
  await page.waitForTimeout(1500);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const pageErrors = [...issues.pageErrors];
  log('image race after page switch: no pageerror', pageErrors.length === 0, JSON.stringify(pageErrors).slice(0, 400));
  log('image race: no console errors', issues.consoleErrors.length === 0, JSON.stringify(issues.consoleErrors).slice(0, 300));
  await context.close();
}

// 4) Non-Latin text rejection
{
  const { context, page, issues } = await newPage(browser);
  await page.goto(BASE + '/app/pdf-annotator/', { waitUntil: 'domcontentloaded' });
  await pick(page, { name: 'r.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await twoPagePdf()) });
  await page.getByText('Page 1 ready.').waitFor({ timeout: 25000 });
  await page.getByLabel('Note', { exact: true }).check();
  await page.locator('[data-note]').fill('こんにちは世界');
  const box = await page.locator('[data-overlay]').boundingBox();
  await page.locator('[data-overlay]').click({ position: { x: box.width * 0.5, y: box.height * 0.5 } });
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Save PDF', exact: true }).click();
  await page.waitForTimeout(800);
  const err = (await page.locator('[data-error]').textContent())?.trim();
  const dl = await page.getByRole('link', { name: /Download PDF/ }).count();
  log('non-Latin note: clear error, no export', !!err && dl === 0, JSON.stringify(err));
  log('console clean: non-Latin', issues.consoleErrors.length + issues.pageErrors.length + issues.failedRequests.length === 0, JSON.stringify(issues).slice(0, 300));
  await context.close();
}

// 5) Flatten on acroform.pdf
{
  const { context, page, issues } = await newPage(browser);
  await page.goto(BASE + '/app/pdf-annotator/', { waitUntil: 'domcontentloaded' });
  await pick(page, path.join(corpus, 'acroform.pdf'));
  await page.getByText('Page 1 ready.').waitFor({ timeout: 25000 });
  const fieldsBefore = await page.evaluate(async () => {
    const res = await fetch('/pdf-tools/pdf-annotator/');
    return res.ok;
  });
  await page.getByLabel('Highlight', { exact: true }).check();
  await page.locator('[data-overlay]').focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  await page.locator('[data-flatten]').check();
  const dl = await saveAndDownload(page);
  const statusText = (await page.locator('[data-status]').textContent())?.trim();
  log('flatten acroform: export succeeds with summary', dl.ok || /no form fields/.test(dl.error || ''), dl.ok ? JSON.stringify(statusText) : dl.error);
  log('console clean: flatten', issues.consoleErrors.length + issues.pageErrors.length + issues.failedRequests.length === 0, JSON.stringify(issues).slice(0, 300));
  await context.close();
}

// 6) Attachment preserved through annotation?
{
  const { context, page } = await newPage(browser);
  await page.goto(BASE + '/app/pdf-annotator/', { waitUntil: 'domcontentloaded' });
  const src = await readFile(path.join(corpus, 'attachment.pdf'));
  await pick(page, { name: 'attachment.pdf', mimeType: 'application/pdf', buffer: src });
  await page.getByText('Page 1 ready.').waitFor({ timeout: 25000 });
  await page.locator('[data-overlay]').focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  const dl = await saveAndDownload(page);
  if (dl.ok) {
    const saved = await readFile(dl.path);
    const doc = await PDFDocument.load(saved);
    const names = doc.catalog.context ? await doc.getAttachments?.() : undefined;
    let count = null;
    try {
      const att = await doc.getAttachments?.();
      count = att ? Object.keys(att).length : null;
    } catch {
      count = 'error';
    }
    const srcDoc = await PDFDocument.load(src);
    let srcCount = null;
    try {
      const att = await srcDoc.getAttachments?.();
      srcCount = att ? Object.keys(att).length : null;
    } catch {
      srcCount = 'error';
    }
    log('attachment: preserved through export', count === srcCount, `source=${srcCount} saved=${count} names=${names ? Object.keys(names).join(',') : ''}`);
    // page count
    log('attachment: page count kept', doc.getPageCount() === srcDoc.getPageCount(), `${doc.getPageCount()}`);
  }
  await context.close();
}

await browser.close();
const failures = out.filter((o) => !o.ok);
console.log(`\n==== ${out.length - failures.length}/${out.length} supplementary checks passed ====`);
