import { resolve } from 'node:path';
import { base, corpus, hasOverflow, launch, openPage, outDir, pickPdf, waitForOutcome, waitForWorkspace } from './lib.mjs';

const browser = await launch();

async function auditState(page, label) {
  const overflow = await hasOverflow(page);
  const offenders = await page.evaluate(() => {
    const out = [];
    const vw = window.innerWidth;
    for (const el of document.querySelectorAll('main button, main input, main select, main textarea, main a, main [role="button"]')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || !el.offsetParent) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      if (r.right > vw + 1 || r.left < -1) {
        out.push({ text: (el.innerText || el.getAttribute('aria-label') || el.name || '').trim().slice(0, 50), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) });
      }
    }
    return out;
  });
  const clipped = await page.evaluate(() => [...document.querySelectorAll('main *')].filter((el) => {
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0
      && !el.closest('.preview-pages') && el.tagName !== 'HTML' && el.tagName !== 'BODY';
  }).slice(0, 10).map((el) => `${el.tagName}.${el.className}: ${el.scrollWidth} > ${el.clientWidth}`));
  console.log(JSON.stringify({ label, overflow, offenders, scrollClipped: clipped }));
  await page.screenshot({ path: resolve(outDir, `layout-${label}.png`), fullPage: false });
}

for (const [name, viewport] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  const { context, page, logs } = await openPage(browser, viewport);
  await page.goto(base + '/pdf-tools/pdf-to-png/', { waitUntil: 'networkidle' });
  await auditState(page, `${name}-landing`);
  await page.screenshot({ path: resolve(outDir, `layout-${name}-landing-full.png`), fullPage: true });

  await page.goto(base + '/app/pdf-to-png/', { waitUntil: 'networkidle' });
  await auditState(page, `${name}-app-empty`);

  await pickPdf(page, resolve(corpus, 'simple-3p.pdf'));
  await waitForWorkspace(page);
  await page.waitForTimeout(800);
  await auditState(page, `${name}-app-file`);

  // Preview zoom (the visible scale options).
  const zoomLabel = page.locator('[data-generic-preview] [data-zoom-label]');
  const before = await zoomLabel.innerText();
  await page.locator('[data-generic-preview] [data-zoom-in]').click();
  const afterPlus = await zoomLabel.innerText();
  await page.locator('[data-generic-preview] [data-zoom-out]').click();
  await page.locator('[data-generic-preview] [data-zoom-out]').click();
  const afterMinus = await zoomLabel.innerText();
  await page.locator('[data-generic-preview] [data-zoom-fit]').click();
  const afterFit = await zoomLabel.innerText();
  console.log(JSON.stringify({ label: `${name}-zoom`, before, afterPlus, afterMinus, afterFit }));

  await page.getByLabel('Pages to export').fill('1, 3');
  await page.getByRole('button', { name: 'Convert to PNG' }).click();
  await waitForOutcome(page);
  await auditState(page, `${name}-app-results`);
  console.log(JSON.stringify({ label: `${name}-logs`, logs }));
  await context.close();
}
await browser.close();
