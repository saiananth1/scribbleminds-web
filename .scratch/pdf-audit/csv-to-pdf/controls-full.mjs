import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';

const base = process.env.BASE ?? 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const scratch = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/csv-to-pdf';
const browser = await chromium.launch({ channel: 'chrome' });
const results = [];

async function run(viewport, tag) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('requestfailed', (r) => { if (!r.url().startsWith('blob:')) errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`); });
  const downloads = [];
  page.on('download', (d) => downloads.push(d.suggestedFilename()));
  const log = (msg) => console.log(`[${tag}] ${msg}`);

  await page.goto(`${base}/app/csv-to-pdf/`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });

  async function layout(label, skipOverlap = false) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(150);
    const data = await page.evaluate((skipOverlap) => {
      const vw = document.documentElement.clientWidth;
      const vh = innerHeight;
      const overflow = document.documentElement.scrollWidth - vw;
      const controls = [...document.querySelectorAll('main button, main input, main a[href], main select')].filter((el) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
      });
      const rects = controls.map((el) => {
        const r = el.getBoundingClientRect();
        return { el, label: (el.innerText || el.value || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 40), left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      });
      const overlaps = [];
      if (skipOverlap) return { vw, overflow, count: rects.length, overlaps };
      for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i], b = rects[j];
        if (a.top > vh || b.top > vh) continue;
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w > 4 && h > 4) overlaps.push(`${a.label} <> ${b.label} (${Math.round(w)}x${Math.round(h)})`);
      }
      return { vw, overflow, count: rects.length, overlaps };
    }, skipOverlap);
    log(`layout ${label}: overflow=${data.overflow} controls=${data.count} overlaps=${JSON.stringify(data.overlaps)}`);
    await page.screenshot({ path: `${scratch}/screens/${tag}-${label}-viewport.png` });
    return data;
  }

  async function reachability(label) {
    const bad = [];
    const items = page.locator('main button, main a[href], main select').filter({ hasNot: page.locator('[hidden]') });
    const n = await items.count();
    for (let i = 0; i < n; i++) {
      const el = items.nth(i);
      if (!(await el.isVisible().catch(() => false))) continue;
      const r = await el.boundingBox();
      if (!r) continue;
      await el.scrollIntoViewIfNeeded().catch(() => {});
      const box = await el.boundingBox();
      if (!box) continue;
      const name = ((await el.innerText().catch(() => '')) || (await el.getAttribute('aria-label')) || '').trim().slice(0, 40);
      const hit = await page.evaluate(({ x, y }) => {
        const el2 = document.elementFromPoint(x, y);
        return el2 ? { tag: el2.tagName, cls: el2.className, text: (el2.innerText || '').trim().slice(0, 40) } : null;
      }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
      const ok = await el.evaluate((el3, hit2) => {
        const el2 = document.elementFromPoint(el3.getBoundingClientRect().left + el3.getBoundingClientRect().width / 2, el3.getBoundingClientRect().top + el3.getBoundingClientRect().height / 2);
        return !!el2 && (el2 === el3 || el3.contains(el2) || el2.contains(el3));
      }, hit);
      if (!ok) bad.push({ name, hit });
    }
    log(`reach ${label}: bad=${JSON.stringify(bad)}`);
    await page.evaluate(() => window.scrollTo(0, 0));
    return bad;
  }

  // 1. drag and drop
  const dt = await page.evaluateHandle(async ({ b64 }) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], 'wide-200.csv', { type: 'text/csv' }));
    return dt;
  }, { b64: (await readFile(`${corpus}/wide-200.csv`)).toString('base64') });
  await page.dispatchEvent('.drop-zone', 'dragenter', { dataTransfer: dt });
  await page.dispatchEvent('.drop-zone', 'dragover', { dataTransfer: dt });
  await page.dispatchEvent('.drop-zone', 'drop', { dataTransfer: dt });
  await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).waitFor({ state: 'visible', timeout: 15000 });
  log(`drag-drop accepted: ${await page.evaluate(() => document.querySelector('main')?.innerText.includes('wide-200.csv'))}`);
  await layout('dropped');
  await reachability('dropped');

  // 2. clear selection (if visible)
  const clear = page.getByRole('button', { name: 'Clear selection' });
  if (await clear.isVisible().catch(() => false)) {
    await clear.click();
    await page.waitForTimeout(500);
    log('clear selection clicked; back to initial: ' + (await page.evaluate(() => document.querySelector('main')?.innerText.includes('or drag files here'))));
  } else log('clear selection not visible');

  // 3. choose via file chooser
  const choose = async (name, path, mime = 'text/csv') => {
    const picker = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: /Choose CSV|Upload again/ }).first().click();
    await (await picker).setFiles({ name, mimeType: mime, buffer: await readFile(path) });
    await page.waitForTimeout(400);
  };
  await choose('ragged.csv', `${corpus}/ragged.csv`);
  log('chosen ragged: ' + (await page.evaluate(() => document.querySelector('main')?.innerText.includes('ragged.csv'))));

  // 4. upload again
  await choose('ragged.csv', `${corpus}/ragged.csv`);
  log('upload again ok: ' + (await page.evaluate(() => document.querySelector('main')?.innerText.includes('ragged.csv'))));

  // 5. zoom
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await page.getByRole('button', { name: 'Fit to width' }).click();
  log('zoom controls used; zoom text: ' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('main button')].map((b) => b.innerText.trim()).filter((t) => /%|Fit/.test(t)))));
  await layout('file-chosen');
  await reachability('file-chosen');

  // 6. convert
  await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).click();
  const dlLink = page.locator('a[download$=".pdf"]').first();
  await dlLink.waitFor({ state: 'visible', timeout: 120000 });
  await layout('converted');
  await reachability('converted');

  // 7. download via main link
  let [dl] = await Promise.all([page.waitForEvent('download'), dlLink.click()]);
  log('main download: ' + dl.suggestedFilename());
  await dl.saveAs(`${scratch}/downloads/${tag}-main-${dl.suggestedFilename()}`);

  // 8. dropdown menu: Download PDF menu item
  const caret = page.locator('main button', { hasText: '▾' }).first();
  await caret.click();
  await page.waitForTimeout(250);
  await layout('menu-open', true);
  const menuDownload = page.getByRole('menuitem', { name: 'Download PDF', exact: true });
  if (await menuDownload.isVisible().catch(() => false)) {
    [dl] = await Promise.all([page.waitForEvent('download'), menuDownload.click()]);
    log('menu download: ' + dl.suggestedFilename());
    await dl.saveAs(`${scratch}/downloads/${tag}-menu-${dl.suggestedFilename()}`);
  } else log('menu Download PDF not visible');

  // 9. print
  await page.evaluate(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
  await caret.click();
  await page.waitForTimeout(250);
  const printBtn = page.getByRole('menuitem', { name: /Print/ });
  if (await printBtn.isVisible().catch(() => false)) {
    await printBtn.click();
    await page.waitForFunction(() => window.__printed > 0, { timeout: 20000 }).catch(() => {});
    log('print stub count: ' + (await page.evaluate(() => window.__printed)));
  } else log('print menu item not visible');

  // 10. export as image
  await page.waitForTimeout(300);
  const exportAs = page.getByRole('button', { name: 'Export As', exact: true });
  if (await exportAs.isVisible().catch(() => false)) {
    await exportAs.click();
    await page.waitForTimeout(250);
    const png = page.getByRole('menuitem', { name: 'Image (.png)', exact: true });
    if (await png.isVisible().catch(() => false)) {
      const [pngDl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }).catch(() => null), png.click()]);
      log('export png download: ' + (pngDl ? pngDl.suggestedFilename() : 'none'));
      if (pngDl) await pngDl.saveAs(`${scratch}/downloads/${tag}-export.png`);
    } else log('Image (.png) menu item not visible');
  } else log('Export As not visible');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // 11. show more / start over
  const showMore = page.getByRole('button', { name: /Show more/ });
  if (await showMore.isVisible().catch(() => false)) {
    await showMore.click();
    await page.waitForTimeout(300);
    log('show more clicked; now has Show less: ' + (await page.getByRole('button', { name: /Show less/ }).isVisible().catch(() => false)));
  }
  await layout('after-menus');
  const startOver = page.getByRole('button', { name: 'Start over', exact: true });
  await startOver.scrollIntoViewIfNeeded();
  await startOver.click({ force: true });
  await page.waitForTimeout(600);
  log('start over reset: ' + (await page.evaluate(() => document.querySelector('main')?.innerText.includes('or drag files here'))));
  await layout('start-over');

  log('ERRORS: ' + (errors.length ? errors.join(' | ') : 'none'));
  log('downloads seen: ' + JSON.stringify(downloads));
  results.push({ tag, errors, downloads });
  await context.close();
}

if (process.env.ONLY !== 'mobile') await run({ width: 1440, height: 1000 }, 'desktop');
if (process.env.ONLY !== 'desktop') await run({ width: 390, height: 844 }, 'mobile');
console.log('\nSUMMARY ' + JSON.stringify(results, null, 1));
await browser.close();
