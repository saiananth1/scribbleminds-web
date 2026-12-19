import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '.scratch/pdf-edge-corpus/files';
const OUT = '.scratch/pdf-audit/pdf-duplicate';
const FIXTURES = ['simple-3p', 'mixed-sizes', 'rotated', 'images', 'tables', 'acroform', 'attachment', 'scanned', 'one-page', 'twelve-pages', 'sixty-pages', 'blank-mixed', 'protected'];
const REJECTED = ['corrupt', 'zero-byte', 'not-a-pdf'];

const results = [];
function record(name, ok, detail) {
  results.push({ name, ok, detail });
  if (!ok) console.log(`FAIL ${name}: ${detail}`);
}

async function pdfjsTexts(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i += 1) {
      const content = await (await pdf.getPage(i)).getTextContent();
      pages.push(content.items.filter((it) => 'str' in it).map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim());
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

async function inputInfo(name) {
  const bytes = fs.readFileSync(`${CORPUS}/${name}.pdf`);
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    let texts;
    try { texts = await pdfjsTexts(bytes); } catch { texts = null; }
    return {
      bytes,
      pages: doc.getPageCount(),
      sizes: doc.getPages().map((p) => { const s = p.getSize(); return [Math.round(s.width), Math.round(s.height)]; }),
      rotations: doc.getPages().map((p) => p.getRotation().angle),
      texts,
      encrypted: doc.isEncrypted,
    };
  } catch {
    return { bytes, unreadable: true };
  }
}

function newCtx() {
  const logs = [];
  return {
    logs,
    attach(page) {
      page.on('console', (m) => { if (m.type() === 'error') logs.push(`console.error: ${m.text()}`); });
      page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
      page.on('requestfailed', (r) => logs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
    },
  };
}

async function waitOutcome(page, timeout = 120000) {
  return Promise.race([
    page.waitForSelector('[data-wb-error]:not([hidden])', { timeout }).then(() => 'error'),
    page.waitForSelector('[data-wb-meta]:not([hidden])', { timeout }).then(() => 'success'),
  ]).catch(() => 'timeout');
}

async function downloadFrom(page, locator, savePath) {
  const [download] = await Promise.all([page.waitForEvent('download'), locator.click()]);
  if (savePath) await download.saveAs(savePath);
  return download;
}

const browser = await chromium.launch();
const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });

// ── 1. Corpus run on the public route ────────────────────────────────────────
for (const name of FIXTURES) {
  const info = await inputInfo(name);
  const ctx = newCtx();
  const page = await desktop.newPage();
  ctx.attach(page);
  try {
    await page.goto(`${BASE}/pdf-tools/pdf-duplicate/`);
    await page.locator('input[type=file]').setInputFiles(`${CORPUS}/${name}.pdf`);
    await page.waitForTimeout(250);

    if (!info.unreadable) {
      const previewMeta = await page.locator('[data-generic-meta]').textContent();
      record(`${name} preview meta`, /\.pdf/.test(previewMeta ?? ''), `meta=${JSON.stringify(previewMeta)}`);
    }

    await page.locator('[data-wb-run]').click();
    const outcome = await waitOutcome(page);

    if (info.unreadable) {
      record(`${name} rejected`, outcome === 'error', `outcome=${outcome} err=${await page.locator('[data-wb-error]').textContent()}`);
      const links = await page.locator('[data-wb-actions] a').count();
      record(`${name} no download on reject`, links === 0, `links=${links}`);
    } else if (name === 'protected') {
      // Encrypted input: record what actually happens.
      record(`${name} outcome (encrypted input)`, outcome === 'success', `outcome=${outcome} err=${await page.locator('[data-wb-error]').textContent()}`);
      if (outcome === 'success') {
        const meta = await page.locator('[data-wb-meta]').textContent();
        record(`${name} meta`, meta === `Exported ${info.pages * 2} pages.`, `meta=${meta}`);
        const saved = `${OUT}/downloads/${name}-duplicate.pdf`;
        const dl = await downloadFrom(page, page.locator('[data-wb-actions] a').first(), saved);
        record(`${name} filename`, dl.suggestedFilename() === `${name}-duplicate.pdf`, `name=${dl.suggestedFilename()}`);
        const outDoc = await PDFDocument.load(fs.readFileSync(saved), { ignoreEncryption: true });
        record(`${name} output pages`, outDoc.getPageCount() === info.pages * 2, `out=${outDoc.getPageCount()}`);
        await page.screenshot({ path: `${OUT}/shots/protected-desktop-result.png`, fullPage: true });
      }
    } else {
      const expectedMeta = `Exported ${info.pages * 2} pages.`;
      const meta = await page.locator('[data-wb-meta]').textContent();
      record(`${name} outcome`, outcome === 'success', `outcome=${outcome} err=${await page.locator('[data-wb-error]').textContent()}`);
      record(`${name} meta`, meta === expectedMeta, `meta=${JSON.stringify(meta)} expected=${JSON.stringify(expectedMeta)}`);
      record(`${name} stamp title`, (await page.locator('.wb-stamp-title').textContent()) === 'PDF ready', 'stamp title');
      record(`${name} run re-enabled`, await page.locator('[data-wb-run]').isEnabled(), 'run disabled');
      record(`${name} output stage hidden`, await page.locator('[data-wb-output]').isHidden(), 'output stage visible');

      const link = page.locator('[data-wb-actions] a').first();
      record(`${name} download aria-label`, (await link.getAttribute('aria-label')) === `Download ${name}-duplicate.pdf`, `aria=${await link.getAttribute('aria-label')}`);
      const saved = `${OUT}/downloads/${name}-duplicate.pdf`;
      const dl = await downloadFrom(page, link, saved);
      record(`${name} filename`, dl.suggestedFilename() === `${name}-duplicate.pdf`, `name=${dl.suggestedFilename()}`);

      const outBytes = fs.readFileSync(saved);
      const outDoc = await PDFDocument.load(outBytes);
      const sizes = outDoc.getPages().map((p) => { const s = p.getSize(); return [Math.round(s.width), Math.round(s.height)]; });
      const rotations = outDoc.getPages().map((p) => p.getRotation().angle);
      const expectedSizes = info.sizes.flatMap((s) => [s, s]);
      const expectedRotations = info.rotations.flatMap((r) => [r, r]);
      record(`${name} output page count`, outDoc.getPageCount() === info.pages * 2, `out=${outDoc.getPageCount()} expected=${info.pages * 2}`);
      record(`${name} output page sizes`, JSON.stringify(sizes) === JSON.stringify(expectedSizes), `out=${JSON.stringify(sizes)} expected=${JSON.stringify(expectedSizes)}`);
      record(`${name} output rotations`, JSON.stringify(rotations) === JSON.stringify(expectedRotations), `out=${JSON.stringify(rotations)} expected=${JSON.stringify(expectedRotations)}`);

      if (info.texts) {
        let outTexts = null;
        try { outTexts = await pdfjsTexts(outBytes); } catch (e) { record(`${name} output readable by pdfjs`, false, e.message); }
        if (outTexts) {
          const expectedTexts = info.texts.flatMap((t) => [t, t]);
          const mismatches = expectedTexts.map((t, i) => (t === outTexts[i] ? null : i)).filter((i) => i !== null);
          record(`${name} output text order`, mismatches.length === 0, `mismatch pages=${JSON.stringify(mismatches.slice(0, 6))} out=${JSON.stringify(outTexts.slice(0, 4))} expected=${JSON.stringify(expectedTexts.slice(0, 4))}`);
          record(`${name} output text page count`, outTexts.length === info.pages * 2, `out=${outTexts.length}`);
        }
      }
    }
  } catch (e) {
    record(`${name} exception`, false, e.message);
  }
  if (ctx.logs.length) record(`${name} console/pageerror/requestfailed`, false, JSON.stringify(ctx.logs));
  await page.close();
}

// ── 2. Rejected fixtures on both routes ──────────────────────────────────────
for (const route of ['/pdf-tools/pdf-duplicate/', '/app/pdf-duplicate/']) {
  for (const name of REJECTED) {
    const ctx = newCtx();
    const page = await desktop.newPage();
    ctx.attach(page);
    try {
      await page.goto(`${BASE}${route}`);
      await page.locator('input[type=file]').setInputFiles(`${CORPUS}/${name}.pdf`);
      await page.waitForTimeout(250);
      await page.locator('[data-wb-run]').click();
      const outcome = await waitOutcome(page, 60000);
      const err = await page.locator('[data-wb-error]').textContent();
      record(`${name} ${route} rejected`, outcome === 'error' && err === `Could not read "${name}.pdf" as an unlocked PDF.`, `outcome=${outcome} err=${JSON.stringify(err)}`);
      record(`${name} ${route} no download`, (await page.locator('[data-wb-actions] a').count()) === 0, 'download present');
    } catch (e) { record(`${name} ${route} exception`, false, e.message); }
    if (ctx.logs.length) record(`${name} ${route} console/pageerror/requestfailed`, false, JSON.stringify(ctx.logs));
    await page.close();
  }
}

// ── 4. Controls on a successful run ─────────────────────────────────────────
{
  const ctx = newCtx();
  const page = await desktop.newPage();
  ctx.attach(page);
  await page.goto(`${BASE}/pdf-tools/pdf-duplicate/`);
  await page.locator('input[type=file]').setInputFiles(`${CORPUS}/simple-3p.pdf`);
  await page.waitForTimeout(250);
  await page.locator('[data-wb-run]').click();
  await waitOutcome(page);

  const secondary = page.locator('.wb-pdf-result .editor-secondary-row');
  record('controls secondary row visible', await secondary.isVisible(), 'row hidden');
  const exportTrigger = secondary.getByRole('button', { name: 'Export As', exact: true });
  record('controls Export As present', await exportTrigger.isVisible(), 'missing');
  await exportTrigger.click();
  const menu = page.locator('[data-compress-export-menu]');
  record('controls export menu opens', await menu.isVisible(), 'menu hidden');
  record('controls export menu items', JSON.stringify(await menu.locator('[role=menuitem]').allTextContents()) === JSON.stringify(['Image (.jpg)', 'Image (.png)']), `items=${JSON.stringify(await menu.locator('[role=menuitem]').allTextContents())}`);
  await page.keyboard.press('Escape');
  record('controls export menu Escape closes', await menu.isHidden(), 'menu still open');

  // JPG export (6 output pages -> zip)
  await exportTrigger.click();
  const jpgDl = await downloadFrom(page, menu.getByRole('menuitem', { name: 'Image (.jpg)' }), `${OUT}/downloads/simple-3p-duplicate-jpg-pages.zip`);
  record('controls JPG export filename', jpgDl.suggestedFilename() === 'simple-3p-duplicate-jpg-pages.zip', `name=${jpgDl.suggestedFilename()}`);
  await page.waitForFunction(() => /JPG images as a ZIP file/.test(document.querySelector('[data-wb-status]')?.textContent ?? ''), null, { timeout: 30000 }).catch(() => {});
  record('controls JPG export status', /Exported 6 JPG images as a ZIP file\./.test(await page.locator('[data-wb-status]').textContent()), `status=${await page.locator('[data-wb-status]').textContent()}`);

  await exportTrigger.click();
  const pngDl = await downloadFrom(page, menu.getByRole('menuitem', { name: 'Image (.png)' }), `${OUT}/downloads/simple-3p-duplicate-png-pages.zip`);
  record('controls PNG export filename', pngDl.suggestedFilename() === 'simple-3p-duplicate-png-pages.zip', `name=${pngDl.suggestedFilename()}`);

  // Continue links
  const cont = page.locator('[data-compress-continue]');
  record('controls continue nav present', await cont.isVisible(), 'missing');
  const hrefs = await cont.locator('a').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  record('controls continue hrefs', hrefs.length === 5 && hrefs.every((h) => h?.startsWith('/pdf-tools/')), JSON.stringify(hrefs));

  // Upload again opens the picker and a new file invalidates the result
  const chooserPromise = page.waitForEvent('filechooser', { timeout: 20000 }).catch(() => null);
  await page.locator('[data-upload-again]').click();
  const chooser = await chooserPromise;
  record('controls upload again opens picker', Boolean(chooser), 'no filechooser event');
  if (chooser) await chooser.setFiles(`${CORPUS}/one-page.pdf`);
  await page.waitForTimeout(600);
  record('controls new file invalidates result', await page.locator('[data-wb-meta]').isHidden(), 'meta still visible');
  record('controls new file preview', /one-page\.pdf/.test((await page.locator('[data-wb-file-label]').textContent()) ?? ''), `label=${await page.locator('[data-wb-file-label]').textContent()}`);
  if (!(await page.locator('[data-wb-run]').isVisible())) {
    const dump = await page.evaluate(() => ({
      stage: document.querySelector('form[data-workbench-tool]')?.getAttribute('data-wb-stage'),
      label: document.querySelector('[data-wb-file-label]')?.textContent,
      meta: document.querySelector('[data-wb-meta]')?.textContent,
      actions: document.querySelector('[data-wb-actions]')?.innerHTML.slice(0, 300),
      submitRow: getComputedStyle(document.querySelector('.wb-submit-row')).display,
    }));
    record('controls run visible after new file', false, JSON.stringify(dump));
  } else {
  await page.locator('[data-wb-run]').click();
  const afterNew = await waitOutcome(page);
  record('controls run on new file', afterNew === 'success', `outcome=${afterNew}`);
  record('controls new file meta', (await page.locator('[data-wb-meta]').textContent()) === 'Exported 2 pages.', `meta=${await page.locator('[data-wb-meta]').textContent()}`);
  }

  // Delete result returns to the empty stage
  const del = page.locator('.editor-secondary-row').getByRole('button', { name: 'Delete result', exact: true });
  await del.click();
  await page.waitForTimeout(600);
  record('controls delete clears output', await page.locator('[data-wb-meta]').isHidden(), 'meta still visible');
  record('controls delete empties picker', ((await page.locator('[data-wb-file-label]').textContent()) ?? '').includes('Or drop a file here'), `label=${await page.locator('[data-wb-file-label]').textContent()}`);
  record('controls delete returns empty stage', (await page.locator('form[data-workbench-tool]').getAttribute('data-wb-stage')) === 'app-empty', `stage=${await page.locator('form[data-workbench-tool]').getAttribute('data-wb-stage')}`);
  record('controls delete hides secondary row', await page.locator('.editor-secondary-row').isHidden(), 'row visible');
  await page.screenshot({ path: `${OUT}/shots/desktop-after-delete.png`, fullPage: true });

  // Rerun the same file after delete
  await page.locator('input[type=file]').setInputFiles(`${CORPUS}/one-page.pdf`);
  await page.waitForTimeout(400);
  await page.locator('[data-wb-run]').click();
  const outcome = await waitOutcome(page);
  record('controls rerun after delete', outcome === 'success', `outcome=${outcome}`);
  record('controls rerun meta', (await page.locator('[data-wb-meta]').textContent()) === 'Exported 2 pages.', `meta=${await page.locator('[data-wb-meta]').textContent()}`);

  if (ctx.logs.length) record('controls console/pageerror/requestfailed', false, JSON.stringify(ctx.logs));
  await page.close();
}

// ── 4b. Print control ───────────────────────────────────────────────────────
{
  const ctx = newCtx();
  const page = await desktop.newPage();
  ctx.attach(page);
  await page.goto(`${BASE}/pdf-tools/pdf-duplicate/`);
  await page.locator('input[type=file]').setInputFiles(`${CORPUS}/simple-3p.pdf`);
  await page.waitForTimeout(250);
  await page.locator('[data-wb-run]').click();
  await waitOutcome(page);
  await page.locator('.editor-secondary-row').getByRole('button', { name: /^Print result/ }).click();
  await page.waitForFunction(() => /Print dialog requested|could not be printed/i.test(document.querySelector('[data-wb-status]')?.textContent ?? '') || document.querySelector('[data-wb-error]')?.textContent, null, { timeout: 120000 }).catch(() => {});
  const printStatus = await page.locator('[data-wb-status]').textContent();
  record('controls Print status', /Print dialog requested/.test(printStatus), `status=${JSON.stringify(printStatus)} err=${JSON.stringify(await page.locator('[data-wb-error]').textContent())}`);
  if (ctx.logs.length) record('print console/pageerror/requestfailed', false, JSON.stringify(ctx.logs));
  await page.close();
}

// ── 4c. Export As and Print limits on the 120-page output ───────────────────
{
  const ctx = newCtx();
  const page = await desktop.newPage();
  ctx.attach(page);
  await page.goto(`${BASE}/pdf-tools/pdf-duplicate/`);
  await page.locator('input[type=file]').setInputFiles(`${CORPUS}/sixty-pages.pdf`);
  await page.waitForTimeout(300);
  await page.locator('[data-wb-run]').click();
  const bigOutcome = await waitOutcome(page);
  record('sixty-pages outcome', bigOutcome === 'success', `outcome=${bigOutcome}`);
  record('sixty-pages meta', (await page.locator('[data-wb-meta]').textContent()) === 'Exported 120 pages.', `meta=${await page.locator('[data-wb-meta]').textContent()}`);
  const sec2 = page.locator('.editor-secondary-row');
  await sec2.getByRole('button', { name: 'Export As', exact: true }).click();
  await page.locator('[data-compress-export-menu]').getByRole('menuitem', { name: 'Image (.png)' }).click();
  await page.waitForFunction(() => /more than 30 pages|no more than 100 pages|could not be exported/i.test(document.querySelector('[data-wb-error]')?.textContent ?? ''), null, { timeout: 60000 }).catch(() => {});
  const exportLimitMsg = await page.locator('[data-wb-error]').textContent();
  record('sixty-pages Export As refused', /more than 30 pages|no more than 100 pages/.test(exportLimitMsg), `err=${exportLimitMsg}`);
  console.log('OBSERVE sixty-pages Export As message:', JSON.stringify(exportLimitMsg));
  await sec2.getByRole('button', { name: /^Print result/ }).click();
  await page.waitForFunction(() => /30 pages/.test(document.querySelector('[data-wb-error]')?.textContent ?? ''), null, { timeout: 30000 }).catch(() => {});
  const printLimitMsg = await page.locator('[data-wb-error]').textContent();
  record('sixty-pages Print refused', /30 pages/.test(printLimitMsg), `err=${printLimitMsg}`);
  console.log('OBSERVE sixty-pages Print message:', JSON.stringify(printLimitMsg));
  if (ctx.logs.length) record('limits console/pageerror/requestfailed', false, JSON.stringify(ctx.logs));
  await page.close();
}

// ── 5. Layout at both viewports, both routes ─────────────────────────────────
async function checkLayout(route, width, height, shotPrefix) {
  const context = await browser.newContext({ viewport: { width, height }, acceptDownloads: true });
  const ctx = newCtx();
  const page = await context.newPage();
  ctx.attach(page);
  await page.goto(`${BASE}${route}`);
  const measure = async (state) => page.evaluate((state) => {
    const doc = document.documentElement;
    const offenders = [...document.querySelectorAll('body *')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return false;
        const style = getComputedStyle(el);
        return r.right > window.innerWidth + 1 && style.visibility !== 'hidden' && style.display !== 'none';
      })
      .slice(0, 8)
      .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ').filter(Boolean).slice(0, 3).join('.')} right=${Math.round(el.getBoundingClientRect().right)}`);
    return { state, innerWidth: window.innerWidth, scrollWidth: doc.scrollWidth, bodyScrollWidth: document.body.scrollWidth, offenders };
  }, state);
  const states = [];
  states.push(await measure('initial'));
  await page.locator('input[type=file]').setInputFiles(`${CORPUS}/simple-3p.pdf`);
  await page.waitForTimeout(700);
  states.push(await measure('file-selected'));
  await page.screenshot({ path: `${OUT}/shots/${shotPrefix}-selected.png`, fullPage: true });
  await page.locator('[data-wb-run]').click();
  const outcome = await waitOutcome(page);
  await page.waitForTimeout(400);
  states.push(await measure('result'));
  await page.screenshot({ path: `${OUT}/shots/${shotPrefix}-result.png`, fullPage: true });
  for (const s of states) {
    record(`layout ${route} ${width}x${height} ${s.state}`, s.scrollWidth <= s.innerWidth && s.bodyScrollWidth <= s.innerWidth, JSON.stringify(s));
  }
  record(`layout ${route} ${width}x${height} result produced`, outcome === 'success', `outcome=${outcome}`);
  if (ctx.logs.length) record(`layout ${route} ${width} console`, false, JSON.stringify(ctx.logs));
  await context.close();
}
await checkLayout('/pdf-tools/pdf-duplicate/', 1440, 1000, 'desktop-landing');
await checkLayout('/pdf-tools/pdf-duplicate/', 390, 844, 'mobile-landing');
await checkLayout('/app/pdf-duplicate/', 1440, 1000, 'desktop-app');
await checkLayout('/app/pdf-duplicate/', 390, 844, 'mobile-app');

// ── 6. App reset control ────────────────────────────────────────────────────
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const page = await context.newPage();
  await page.goto(`${BASE}/app/pdf-duplicate/`);
  await page.locator('input[type=file]').setInputFiles(`${CORPUS}/one-page.pdf`);
  await page.waitForTimeout(300);
  await page.locator('[data-wb-run]').click();
  await waitOutcome(page);
  const reset = page.locator('[data-app-reset]');
  record('app reset present', await reset.isVisible(), 'missing');
  if (await reset.isVisible()) {
    await reset.click();
    await page.waitForTimeout(400);
    record('app reset returns empty stage', (await page.locator('form[data-workbench-tool]').getAttribute('data-wb-stage')) === 'app-empty', `stage=${await page.locator('form[data-workbench-tool]').getAttribute('data-wb-stage')}`);
    record('app reset clears output', await page.locator('[data-wb-meta]').isHidden(), 'meta visible');
    await page.screenshot({ path: `${OUT}/shots/mobile-app-after-reset.png`, fullPage: true });
  }
  await context.close();
}

await browser.close();

const failures = results.filter((r) => !r.ok);
console.log(`\n${results.length - failures.length}/${results.length} checks passed, ${failures.length} failed`);
fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 2));
for (const f of failures) console.log(`FAIL ${f.name}\n  ${f.detail}`);
