import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:4361';
const CORPUS = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
const issues = { console: [], pageErrors: [], failedRequests: [] };
page.on('console', (m) => { if (m.type() === 'error') issues.console.push(m.text()); });
page.on('pageerror', (e) => issues.pageErrors.push(String(e)));
page.on('requestfailed', (r) => { const f = r.failure(); if (f && !/ERR_ABORTED/.test(f.errorText)) issues.failedRequests.push(`${r.url()} :: ${f.errorText}`); });

const overflow = () => page.evaluate(() => {
  const vw = window.innerWidth;
  const offenders = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) continue;
    if (r.right > vw + 1 || r.left < -1) {
      const s = getComputedStyle(el);
      if (s.position === 'fixed' || s.visibility === 'hidden' || s.display === 'none') continue;
      let p = el.parentElement, clipped = false;
      while (p && p !== document.body) { if (/(auto|scroll|hidden)/.test(getComputedStyle(p).overflowX)) { clipped = true; break; } p = p.parentElement; }
      if (!clipped) { offenders.push({ tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 60), right: Math.round(r.right) }); if (offenders.length > 5) break; }
    }
  }
  return { scrollWidth: document.documentElement.scrollWidth, bodyScrollWidth: document.body.scrollWidth, vw, offenders };
});

await page.goto(`${BASE}/app/pdf-structure/`, { waitUntil: 'networkidle' });
console.log('app-empty:', JSON.stringify(await overflow()));

const files = fs.readdirSync(CORPUS).filter((f) => f.endsWith('.pdf')).sort();
for (const name of files) {
  await page.goto(`${BASE}/app/pdf-structure/`, { waitUntil: 'networkidle' });
  await page.locator('input[type=file]').first().setInputFiles(path.join(CORPUS, name));
  await page.waitForFunction(() => document.querySelector('.wb-table') || (document.querySelector('[data-wb-error]') && !document.querySelector('[data-wb-error]').hidden), null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(300);
  const o = await overflow();
  const err = await page.locator('[data-wb-error]').evaluate((el) => (el.hidden ? '' : el.textContent.trim())).catch(() => '');
  console.log(`${name}: scrollWidth=${o.scrollWidth} body=${o.bodyScrollWidth} vw=${o.vw} offenders=${JSON.stringify(o.offenders)} error="${err}"`);
}
console.log('issues:', JSON.stringify(issues));
await browser.close();
