// Focused reachability + overlap checks with scrolling, for extract-pdf-pages.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4321';
const OUT = '.scratch/pdf-audit/extract-pdf-pages';
const CORPUS = '.scratch/pdf-edge-corpus/files';
const SHOTS = path.join(OUT, 'screenshots');
fs.mkdirSync(SHOTS, { recursive: true });
const findings = [];
const browser = await chromium.launch();

async function reachable(page, locator) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) return 'no-box';
  return page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    if (!el) return 'nothing-at-point';
    if (el.closest('button, a, input, label, select')) return 'reachable';
    return `covered-by:${el.tagName}.${String(el.className).slice(0, 40)}`;
  }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
}

async function overlapsAmong(page, selector) {
  return page.evaluate((sel) => {
    const controls = Array.from(document.querySelectorAll(sel)).filter((el) => {
      const s = getComputedStyle(el);
      return s.display !== 'none' && s.visibility !== 'hidden' && el.getClientRects().length;
    });
    const out = [];
    for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
      const a = controls[i], b = controls[j];
      if (a.contains(b) || b.contains(a)) continue;
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (w > 2 && h > 2) out.push({ a: (a.getAttribute('aria-label') || a.textContent || a.tagName).trim().slice(0, 50), b: (b.getAttribute('aria-label') || b.textContent || b.tagName).trim().slice(0, 50), area: Math.round(w * h) });
    }
    return out;
  }, selector);
}

async function run(width, height) {
  const context = await browser.newContext({ viewport: { width, height }, acceptDownloads: true });
  const page = await context.newPage();
  const tag = String(width);
  await page.goto(`${BASE}/app/extract-pdf-pages/`);
  await page.locator('[data-pdf-workspace="extract"]').waitFor();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose PDF', exact: true }).click()]);
  await chooser.setFiles(path.resolve(`${CORPUS}/twelve-pages.pdf`));
  await page.locator('[data-status]').filter({ hasText: 'twelve-pages.pdf · 12 pages' }).waitFor({ timeout: 60000 });
  await page.getByRole('checkbox', { name: 'Select page 1', exact: true }).check();
await page.getByRole('checkbox', { name: 'Select page 4', exact: true }).check();

  const reach = {
    'Select all': await reachable(page, page.getByRole('button', { name: 'Select all', exact: true })),
    'Clear page selection': await reachable(page, page.getByRole('button', { name: 'Clear page selection', exact: true })),
    'Upload again': await reachable(page, page.locator('[data-pdf-reupload]')),
    'Extract selected pages': await reachable(page, page.getByRole('button', { name: 'Extract selected pages', exact: true })),
    'One PDF radio': await reachable(page, page.getByRole('radio', { name: /One PDF/ })),
    'Separate radio': await reachable(page, page.getByRole('radio', { name: /Separate PDF/ })),
    'page 1 checkbox': await reachable(page, page.getByRole('checkbox', { name: 'Select page 1', exact: true })),
    'Preview page 1': await reachable(page, page.getByRole('button', { name: 'Preview page 1', exact: true })),
  };
  const toolbarOverlaps = await overlapsAmong(page, '.pdf-studio-toolbar button, .pdf-studio-sidebar button, .pdf-studio-sidebar input, .pdf-output-mode input, .pdf-output-mode label');
  await page.screenshot({ path: path.join(SHOTS, `focus-${tag}-loaded.png`) });
  console.log(tag, 'reach', JSON.stringify(reach), 'overlaps', JSON.stringify(toolbarOverlaps));
  for (const [name, state] of Object.entries(reach)) if (state !== 'reachable') findings.push({ width, control: name, state });

  await page.getByRole('radio', { name: /Separate PDF/ }).check();
  await page.getByRole('button', { name: 'Extract selected pages', exact: true }).click();
  await page.locator('[data-downloads] a').first().waitFor({ timeout: 60000 });
  const zipButton = page.getByRole('button', { name: /Download all/ });
  const zipReach = await reachable(page, zipButton);
  console.log(tag, 'zip button name:', await zipButton.getAttribute('aria-label'), 'reach:', zipReach);
  if (zipReach !== 'reachable') findings.push({ width, control: 'Download all', state: zipReach });
  await page.locator('[data-downloads] a').first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(SHOTS, `focus-${tag}-results.png`) });
  await context.close();
}
await run(1440, 1000);
await run(390, 844);
fs.writeFileSync(path.join(OUT, 'layout-focus-report.json'), JSON.stringify(findings, null, 2));
console.log('FINDINGS', JSON.stringify(findings, null, 2));
await browser.close();
