import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const BASE = 'http://127.0.0.1:4361';
const OUT = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/markdown-to-pdf';
const browser = await chromium.launch();

// ── keyboard reachability + bold handling (desktop) ──
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/pdf-tools/markdown-to-pdf/`, { waitUntil: 'networkidle' });
  // Tab until the Paste Content CTA is focused.
  let ctaFocused = false;
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    ctaFocused = await page.evaluate(() => document.activeElement?.matches('[data-md-launch]') ?? false);
    if (ctaFocused) break;
  }
  console.log('landing CTA reachable by Tab:', ctaFocused);
  await page.keyboard.press('Enter');
  await page.waitForURL(/\/app\/markdown-to-pdf\//, { timeout: 10000 });
  await page.waitForTimeout(500);
  const focusedAfterNav = await page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);
  console.log('focused after CTA Enter:', focusedAfterNav);
  await page.locator('.wb-md-textarea').fill('# **Kept** heading\n\nThis is **bold** text and *italic* and **unclosed bold');
  await page.waitForTimeout(1200);
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-wb-actions] a[download$=".pdf"]').click()]);
  const path = `${OUT}/downloads/bold-probe.pdf`;
  await download.saveAs(path);
  const task = getDocument({ data: new Uint8Array(await readFile(path)), useSystemFonts: true });
  const doc = await task.promise;
  const c = await (await doc.getPage(1)).getTextContent();
  console.log('bold probe text:', JSON.stringify(c.items.map((i) => ('str' in i ? i.str : ''))));
  await task.destroy();
  console.log('desktop errors:', errors);
  await context.close();
}

// ── mobile viewport screenshots at scroll 0 and after conversion ──
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const page = await context.newPage();
  await page.goto(`${BASE}/app/markdown-to-pdf/`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: `${OUT}/screens/mobile-app-viewport-top.png` });
  await page.locator('.wb-md-textarea').fill('# Trip notes\n\n- apples\n- bananas');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/screens/mobile-app-viewport-converted.png` });
  // Header overlap check: bounding boxes at scroll 0.
  const boxes = await page.evaluate(() => {
    const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), h: Math.round(b.height) }; };
    return {
      header: r('header'),
      textarea: r('.wb-md-textarea'),
      settings: r('.wb-input-panel'),
      download: r('[data-wb-actions] a'),
      exportRow: r('.editor-secondary-row'),
      viewport: { w: innerWidth, h: innerHeight },
      scrollY,
    };
  });
  console.log('mobile boxes:', JSON.stringify(boxes, null, 2));
  await context.close();
}
await browser.close();
