// Focused check: mobile "All tools" header link vs workspace "Upload again" button.
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';

const BASE = 'http://127.0.0.1:4361';
const FIX = '/Users/sai/Documents/Scribbleminds/tests/fixtures/office';
const ODT_MIME = 'application/vnd.oasis.opendocument.text';

const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
const page = await context.newPage();
page.setDefaultTimeout(60_000);

await page.goto(`${BASE}/app/odt-to-pdf/`, { waitUntil: 'networkidle' });
const odt = await readFile(`${FIX}/notes.odt`);
await page.locator('input[type=file]').first().setInputFiles({ name: 'notes.odt', mimeType: ODT_MIME, buffer: odt });
await page.locator('[data-generic-workspace]').waitFor({ state: 'visible' });
await page.waitForTimeout(300);

const info = await page.evaluate(() => {
  const all = [...document.querySelectorAll('a')].find((a) => (a.textContent || '').trim() === 'All tools');
  const up = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === 'Upload again');
  const rect = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
  const style = (el) => { const s = getComputedStyle(el); return { position: s.position, zIndex: s.zIndex, display: s.display }; };
  const describe = (el) => el ? `${el.tagName.toLowerCase()} in ${el.parentElement?.tagName.toLowerCase()}.${el.parentElement?.className?.toString().split(' ')[0]}` : null;
  const r = all.getBoundingClientRect();
  const points = [0.1, 0.25, 0.5, 0.75, 0.9].map((f) => {
    const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height * f);
    return { fy: f, at: at ? `${at.tagName.toLowerCase()}${at.closest('a,button') ? '(' + (at.closest('a,button').getAttribute('aria-label') || at.closest('a,button').textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30) + ')' : ''}` : null };
  });
  return { allTools: all ? { rect: rect(all), style: style(all), parent: describe(all) } : null, upload: up ? { rect: rect(up), style: style(up), parent: describe(up) } : null, points, scrollY: window.scrollY, headerHeight: document.querySelector('header')?.getBoundingClientRect().height };
});
console.log('\n## geometry', JSON.stringify(info, null, 2));

// Real click at the All tools link's own center.
const nav = page.waitForURL(/\/pdf-tools\//, { timeout: 4000 }).then((u) => `navigated to ${u}`).catch(() => 'no navigation');
const fc = page.waitForEvent('filechooser', { timeout: 3000 }).then(() => 'filechooser opened').catch(() => 'no filechooser');
const r = info.allTools.rect;
await page.mouse.click(r.x + r.w / 2, r.y + r.h / 2);
console.log('\n## click at All tools center', JSON.stringify({ nav: await nav, chooser: await fc }));
await page.screenshot({ path: new URL('./shots/app-mobile-alltools-click.png', import.meta.url).pathname, fullPage: false });

await context.close();
await browser.close();
