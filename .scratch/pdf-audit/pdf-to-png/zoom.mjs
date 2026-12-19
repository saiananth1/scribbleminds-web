import { resolve } from 'node:path';
import { base, corpus, launch, openPage, pickPdf, waitForWorkspace } from './lib.mjs';

const browser = await launch();
for (const [name, viewport] of [['desktop', { width: 1440, height: 1000 }], ['mobile', { width: 390, height: 844 }]]) {
  const { context, page, logs } = await openPage(browser, viewport);
  await page.goto(base + '/app/pdf-to-png/', { waitUntil: 'networkidle' });
  await pickPdf(page, resolve(corpus, 'simple-3p.pdf'));
  await waitForWorkspace(page);
  // Wait until all preview pages are painted.
  await page.waitForFunction(() => {
    const pages = document.querySelectorAll('[data-generic-preview] .preview-page canvas');
    return pages.length >= 3 && [...pages].every((c) => c.width > 0);
  }, undefined, { timeout: 30000 }).catch(() => console.log('preview did not finish'));
  const state = () => page.evaluate(() => ({
    label: document.querySelector('[data-generic-preview] [data-zoom-label]')?.textContent,
    plusDisabled: document.querySelector('[data-generic-preview] [data-zoom-in]')?.disabled,
    outDisabled: document.querySelector('[data-generic-preview] [data-zoom-out]')?.disabled,
    canvasWidths: [...document.querySelectorAll('[data-generic-preview] .preview-page canvas')].map((c) => c.width),
  }));
  console.log(name, 'initial', JSON.stringify(await state()));
  await page.locator('[data-generic-preview] [data-zoom-in]').click();
  await page.waitForFunction(() => document.querySelector('[data-generic-preview] [data-zoom-label]')?.textContent === '125%', undefined, { timeout: 10000 }).catch(() => {});
  console.log(name, 'after +', JSON.stringify(await state()));
  await page.locator('[data-generic-preview] [data-zoom-out]').click();
  await page.locator('[data-generic-preview] [data-zoom-out]').click();
  await page.waitForFunction(() => document.querySelector('[data-generic-preview] [data-zoom-label]')?.textContent === '75%', undefined, { timeout: 10000 }).catch(() => {});
  console.log(name, 'after --', JSON.stringify(await state()));
  await page.locator('[data-generic-preview] [data-zoom-fit]').click();
  await page.waitForFunction(() => document.querySelector('[data-generic-preview] [data-zoom-label]')?.textContent === '100%', undefined, { timeout: 10000 }).catch(() => {});
  console.log(name, 'after fit', JSON.stringify(await state()));
  console.log(name, 'logs', JSON.stringify(logs));
  await context.close();
}
await browser.close();
