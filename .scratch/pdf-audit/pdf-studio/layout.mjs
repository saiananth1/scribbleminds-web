// pdf-studio layout audit at desktop 1440x1000 and mobile 390x844.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = '/Users/sai/Documents/Scribbleminds';
const BASE = 'http://127.0.0.1:4361';
const CORPUS = path.join(ROOT, '.scratch/pdf-edge-corpus/files/simple-3p.pdf');
const OUT = path.join(ROOT, '.scratch/pdf-audit/pdf-studio');

const browser = await chromium.launch();
const results = [];
const events = [];
for (const vp of [{ width: 1440, height: 1000, name: 'desktop' }, { width: 390, height: 844, name: 'mobile' }]) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
  const page = await context.newPage();
  const local = [];
  page.on('console', (m) => { if (m.type() === 'error') local.push(`console.error: ${m.text().slice(0, 200)}`); });
  page.on('pageerror', (e) => local.push(`pageerror: ${String(e).slice(0, 200)}`));
  page.on('requestfailed', (r) => local.push(`requestfailed: ${r.url().slice(0, 140)} ${r.failure()?.errorText ?? ''}`));

  const measure = async (label) => {
    const m = await page.evaluate(() => {
      const vw = window.innerWidth;
      const docOverflow = document.documentElement.scrollWidth - vw;
      const bodyOverflow = document.body.scrollWidth - vw;
      const offenders = [];
      const inScroller = (el) => {
        for (let a = el.parentElement; a; a = a.parentElement) {
          const cs = getComputedStyle(a);
          if (/(auto|scroll)/.test(cs.overflowX)) return true;
        }
        return false;
      };
      for (const el of document.querySelectorAll('body *')) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed') continue;
        const r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) continue;
        if (r.right > vw + 1 && !inScroller(el)) offenders.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} right=${Math.round(r.right)}`);
      }
      const controls = [...document.querySelectorAll('button, a.button, input:not([type=hidden]), select, textarea, [role=button]')]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
        })
        .map((el) => ({ el, r: el.getBoundingClientRect(), label: (el.getAttribute('aria-label') || el.textContent || el.name || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40) }));
      const overlaps = [];
      for (let i = 0; i < controls.length; i += 1) {
        for (let j = i + 1; j < controls.length; j += 1) {
          const a = controls[i]; const b = controls[j];
          if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
          const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
          const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
          if (x > 4 && y > 4) overlaps.push(`${a.label} <> ${b.label} (${Math.round(x)}x${Math.round(y)})`);
        }
      }
      const smallTargets = controls.filter((c) => ['button', 'A', 'SELECT', 'INPUT'].includes(c.el.tagName) && (c.r.height < 32 || c.r.width < 24)).map((c) => `${c.label} ${Math.round(c.r.width)}x${Math.round(c.r.height)}`);
      return { docOverflow, bodyOverflow, offenders: offenders.slice(0, 12), overlaps: overlaps.slice(0, 12), smallTargets: smallTargets.slice(0, 12) };
    });
    results.push({ vp: vp.name, label, ...m });
    console.log(`[${vp.name}] ${label}: docOverflow=${m.docOverflow} bodyOverflow=${m.bodyOverflow} offenders=${m.offenders.length} overlaps=${m.overlaps.length} small=${m.smallTargets.length}`);
    if (m.offenders.length) console.log('   offenders:', m.offenders.join(' | '));
    if (m.overlaps.length) console.log('   overlaps:', m.overlaps.join(' | '));
    if (m.smallTargets.length) console.log('   small targets:', m.smallTargets.join(' | '));
    return m;
  };

  // Landing
  local.length = 0;
  let res = await page.goto(`${BASE}/pdf-tools/pdf-studio/`, { waitUntil: 'load' });
  await page.waitForTimeout(800);
  const landing = await measure('landing');
  await page.screenshot({ path: path.join(OUT, `layout-landing-${vp.name}.png`), fullPage: true });
  events.push({ vp: vp.name, label: 'landing', status: res?.status(), console: [...local] });

  // App initial
  local.length = 0;
  res = await page.goto(`${BASE}/app/pdf-studio/`, { waitUntil: 'load' });
  await page.waitForTimeout(800);
  const appInitial = await measure('app-initial');
  await page.screenshot({ path: path.join(OUT, `layout-app-initial-${vp.name}.png`), fullPage: true });
  events.push({ vp: vp.name, label: 'app-initial', status: res?.status(), console: [...local] });

  // App with file + result
  local.length = 0;
  await page.locator('input[data-wb-file]').setInputFiles(CORPUS);
  await page.waitForTimeout(1200);
  const appFile = await measure('app-file');
  await page.locator('[data-wb-run]').click();
  await page.waitForFunction(() => document.querySelector('[data-wb-actions] a[download]'), null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(300);
  const appResult = await measure('app-result');
  await page.screenshot({ path: path.join(OUT, `layout-app-result-${vp.name}.png`), fullPage: true });
  events.push({ vp: vp.name, label: 'app-result', console: [...local] });

  // Error state (all pages deleted)
  local.length = 0;
  await page.goto(`${BASE}/app/pdf-studio/`, { waitUntil: 'load' });
  await page.locator('input[data-wb-file]').setInputFiles(CORPUS);
  await page.waitForTimeout(1000);
  await page.locator('[name=mode]').selectOption('delete');
  await page.locator('[name=pages]').fill('1-3');
  await page.locator('[data-wb-run]').click();
  await page.waitForFunction(() => (document.querySelector('[data-wb-error]')?.textContent ?? '').trim(), null, { timeout: 15000 }).catch(() => {});
  const appError = await measure('app-error');
  await page.screenshot({ path: path.join(OUT, `layout-app-error-${vp.name}.png`), fullPage: true });
  events.push({ vp: vp.name, label: 'app-error', console: [...local] });

  await context.close();
}
fs.writeFileSync(path.join(OUT, 'layout.json'), JSON.stringify({ results, events }, null, 2));
await browser.close();
