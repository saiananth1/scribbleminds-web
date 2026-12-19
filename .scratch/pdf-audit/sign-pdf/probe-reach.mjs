// Identify which control stalls scrollIntoViewIfNeeded in the layout pass.
import path from 'node:path';
import { CORPUS, ROUTES, DESKTOP, launch, newPage, openTool, pickPdf, waitOpenOutcome, clickOverlay } from './helpers.mjs';

const browser = await launch('chromium');
const { context, page } = await newPage(browser, DESKTOP);
await openTool(page, ROUTES.app);
await pickPdf(page, path.join(CORPUS, 'simple-3p.pdf'));
await waitOpenOutcome(page);
await page.getByLabel('Full name', { exact: true }).fill('Probe Tester');
await clickOverlay(page, 0.5, 0.5);
await page.locator('[data-add-signature]').click();
await page.locator('[data-sign]').click();
await page.locator('[data-result]').waitFor({ state: 'visible', timeout: 60000 });
const entries = await page.evaluate(() => [...document.querySelectorAll('button, a[data-download]')].map((el, index) => {
  el.dataset.auditIndex = String(index);
  const cs = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  return { index, tag: el.tagName, text: (el.textContent || '').trim().slice(0, 30), hidden: Boolean(el.closest('[hidden]') || el.hasAttribute('hidden')), disabled: el.disabled === true, display: cs.display, visibility: cs.visibility, box: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } };
}));
for (const entry of entries) {
  if (entry.hidden || entry.disabled || entry.display === 'none' || entry.visibility === 'hidden') continue;
  const loc = page.locator(`[data-audit-index="${entry.index}"]`);
  try {
    await loc.scrollIntoViewIfNeeded({ timeout: 3000 });
    const box = await loc.boundingBox();
    const hit = box ? await page.evaluate(({ x, y }) => {
      const el = document.elementFromPoint(x, y);
      return el ? `${el.tagName}.${String(el.className).slice(0, 40)} "${(el.textContent || '').trim().slice(0, 30)}"` : 'none';
    }, { x: box.x + box.width / 2, y: box.y + box.height / 2 }) : 'no-box';
    console.log('OK  ', JSON.stringify(entry), '=>', hit);
  } catch (error) {
    console.log('STALL', JSON.stringify(entry), String(error).split('\n')[0]);
  }
}
await context.close();
await browser.close();
