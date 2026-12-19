import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';

const base = process.env.BASE ?? 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const scratch = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/csv-to-pdf';
const browser = await chromium.launch({ channel: 'chrome' });

async function audit(viewport, tag) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('requestfailed', (r) => { if (!r.url().startsWith('blob:')) errors.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`); });

  const measure = async (label) => {
    const data = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const overflow = document.documentElement.scrollWidth - vw;
      const buttons = [...document.querySelectorAll('main button, main input, main a[href], main select')].filter((el) => {
        const r = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return r.width > 0 && r.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
      }).map((el) => {
        const r = el.getBoundingClientRect();
        const cx = Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1);
        const cy = Math.min(Math.max(r.top + r.height / 2, 0), innerHeight - 1);
        const hit = document.elementFromPoint(cx, cy);
        const reachable = !!hit && (el === hit || el.contains(hit) || hit.contains(el));
        return {
          label: (el.innerText || el.value || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 40),
          left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom),
          offscreenX: r.left < -1 || r.right > vw + 1,
          reachable,
        };
      });
      const clipped = [...document.querySelectorAll('main *')].filter((el) => {
        if (el.children.length) return false;
        const style = getComputedStyle(el);
        return (style.overflow === 'hidden' || style.overflowX === 'hidden') && el.scrollWidth > el.clientWidth + 1 && el.innerText?.trim();
      }).slice(0, 10).map((el) => ({ tag: el.tagName, text: el.innerText.trim().slice(0, 50), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }));
      return { vw, overflow, buttons, clipped };
    });
    console.log(`\n== ${tag} :: ${label}`);
    console.log('overflow:', data.overflow, 'clipped:', JSON.stringify(data.clipped));
    const bad = data.buttons.filter((b) => b.offscreenX || !b.reachable);
    console.log('buttons:', data.buttons.length, 'bad:', JSON.stringify(bad));
    await page.screenshot({ path: `${scratch}/screens/${tag}-${label}.png`, fullPage: true });
  };

  await page.goto(`${base}/app/csv-to-pdf/`, { waitUntil: 'networkidle' });
  await measure('initial');

  // choose wide-200
  let picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose CSV', exact: true }).click();
  await (await picker).setFiles({ name: 'wide-200.csv', mimeType: 'text/csv', buffer: await readFile(`${corpus}/wide-200.csv`) });
  await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).waitFor({ state: 'visible' });
  await page.waitForTimeout(500);
  await measure('file-chosen');

  // zoom controls
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await page.getByRole('button', { name: 'Fit to width' }).click();
  await measure('zoom-used');

  // convert
  await page.getByRole('button', { name: 'Convert CSV to PDF', exact: true }).click();
  await page.locator('a[download$=".pdf"]').first().waitFor({ state: 'visible', timeout: 120000 });
  await measure('converted');

  // dropdown menu
  await page.locator('main button', { hasText: '▾' }).first().click();
  await page.waitForTimeout(300);
  await measure('menu-open');
  const menu = await page.evaluate(() => [...document.querySelectorAll('main [role=menu] button, main [role=menuitem], main button')].filter((b) => b.offsetParent).map((b) => b.innerText.trim()).filter(Boolean).slice(0, 30));
  console.log('visible menu-ish buttons:', JSON.stringify(menu));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // export as submenu if present
  const exportAs = page.getByRole('button', { name: 'Export As', exact: true });
  if (await exportAs.count()) {
    await exportAs.first().click();
    await page.waitForTimeout(300);
    const exportItems = await page.evaluate(() => [...document.querySelectorAll('main button, main a')].filter((b) => b.offsetParent).map((b) => b.innerText.trim()).filter(Boolean).slice(0, 40));
    console.log('after Export As:', JSON.stringify(exportItems));
    await measure('export-menu-open');
  }

  // print with stub
  await page.evaluate(() => { window.print = () => { window.__printed = true; }; });
  const printBtn = page.getByRole('button', { name: /Print/ });
  if (await printBtn.count()) {
    await printBtn.first().click();
    await page.waitForTimeout(300);
    console.log('print stub called:', await page.evaluate(() => window.__printed));
  }

  // download all zip
  const zipButton = page.getByRole('button', { name: /Download all/ });
  if (await zipButton.count()) {
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 15000 }).catch(() => null),
      zipButton.first().click(),
    ]);
    console.log('zip download:', download ? download.suggestedFilename() : 'none');
    if (download) await download.saveAs(`${scratch}/downloads/${tag}-all.zip`);
  }

  // start over
  await page.getByRole('button', { name: 'Start over', exact: true }).click();
  await page.waitForTimeout(500);
  await measure('start-over');

  console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
  await context.close();
}

await audit({ width: 1440, height: 1000 }, 'desktop');
await audit({ width: 390, height: 844 }, 'mobile');
await browser.close();
