import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4321';
const root = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/extract-pdf-images';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const fixtures = `${root}/fixtures`;

const browser = await chromium.launch({ executablePath: process.env.CHROME_HEADLESS });
const report = [];

async function measure(page, state) {
  await page.waitForTimeout(600);
  const data = await page.evaluate(() => {
    const vw = window.innerWidth;
    const doc = document.documentElement;
    const visible = (el) => {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
    };
    const targets = [...document.querySelectorAll('button, a, input, select, textarea, h1, h2, h3, summary')].filter(visible);
    const outside = [];
    const clipped = [];
    const unreachable = [];
    for (const el of targets) {
      const r = el.getBoundingClientRect();
      const label = `${el.tagName.toLowerCase()}:${(el.textContent || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 40)}`;
      if (r.left < -1 || r.right > vw + 1) outside.push({ label, left: Math.round(r.left), right: Math.round(r.right) });
      const cs = getComputedStyle(el);
      if (el.scrollWidth > el.clientWidth + 1 && ['hidden', 'clip'].includes(cs.overflowX) && el.clientWidth > 0) clipped.push({ label, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, overflow: cs.overflowX });
      if (el.matches('button, a, input')) {
        const cx = Math.min(vw - 1, Math.max(0, r.left + r.width / 2));
        const cy = Math.min(window.innerHeight - 1, Math.max(0, r.top + r.height / 2));
        if (r.width > 0 && r.height > 0) {
          const hit = document.elementFromPoint(cx, cy);
          if (hit && !el.contains(hit) && !hit.contains(el)) unreachable.push({ label, hit: hit.tagName.toLowerCase() + ':' + (hit.className || '').toString().slice(0, 40) });
        }
      }
    }
    const interactive = targets.filter((el) => el.matches('button, a, input'));
    const overlaps = [];
    for (let i = 0; i < interactive.length; i++) {
      for (let j = i + 1; j < interactive.length; j++) {
        const a = interactive[i], b = interactive[j];
        if (a.contains(b) || b.contains(a)) continue;
        const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
        const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
        if (w > 2 && h > 2) overlaps.push({ a: (a.textContent || a.getAttribute('aria-label') || '').trim().slice(0, 30), b: (b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 30), w: Math.round(w), h: Math.round(h) });
      }
    }
    return {
      viewport: vw,
      scrollWidth: doc.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      horizontalOverflow: doc.scrollWidth > vw + 1,
      outside, clipped, unreachable, overlaps,
      h1: [...document.querySelectorAll('h1')].map((h) => h.textContent.trim()),
    };
  });
  report.push({ state, ...data });
  const bad = data.horizontalOverflow || data.outside.length || data.clipped.length || data.unreachable.length || data.overlaps.length;
  console.log(`${bad ? 'FAIL' : 'PASS'} ${state} vw=${data.viewport} scrollWidth=${data.scrollWidth} outside=${data.outside.length} clipped=${data.clipped.length} unreachable=${data.unreachable.length} overlaps=${data.overlaps.length}`);
  if (data.outside.length) console.log('  outside:', JSON.stringify(data.outside));
  if (data.clipped.length) console.log('  clipped:', JSON.stringify(data.clipped));
  if (data.unreachable.length) console.log('  unreachable:', JSON.stringify(data.unreachable));
  if (data.overlaps.length) console.log('  overlaps:', JSON.stringify(data.overlaps));
}

async function appState(width, height, name, actions) {
  const page = await browser.newPage({ viewport: { width, height }, acceptDownloads: true });
  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  await page.goto(`${BASE}/app/extract-pdf-images/`, { waitUntil: 'domcontentloaded' });
  await page.locator('input[type=file]').waitFor({ state: 'attached' });
  if (actions) await actions(page);
  await measure(page, `${name} @${width}x${height}`);
  await page.screenshot({ path: `${root}/shots/layout-${name}-${width}.png`, fullPage: true });
  if (consoleErrors.length) console.log(`  consoleErrors in ${name}@${width}:`, consoleErrors);
  await page.close();
}

async function landing(width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  await page.goto(`${BASE}/pdf-tools/extract-pdf-images/`, { waitUntil: 'domcontentloaded' });
  await measure(page, `landing @${width}x${height}`);
  await page.screenshot({ path: `${root}/shots/layout-landing-${width}.png`, fullPage: true });
  if (consoleErrors.length) console.log(`  consoleErrors landing@${width}:`, consoleErrors);
  await page.close();
}

for (const [w, h] of [[1440, 1000], [390, 844]]) {
  await landing(w, h);
  await appState(w, h, 'app-empty');
  await appState(w, h, 'app-loaded', async (page) => {
    await page.locator('input[type=file]').setInputFiles(`${corpus}/images.pdf`);
    await page.getByRole('button', { name: 'Extract JPEGs' }).waitFor({ state: 'visible', timeout: 30000 });
    await page.locator('.preview-page canvas').first().waitFor({ state: 'visible', timeout: 30000 }).catch(() => {});
  });
  await appState(w, h, 'app-results-3', async (page) => {
    await page.locator('input[type=file]').setInputFiles(`${fixtures}/multi-jpeg.pdf`);
    await page.getByRole('button', { name: 'Extract JPEGs' }).click();
    await page.getByRole('link', { name: /Download JPG/ }).first().waitFor({ state: 'visible', timeout: 60000 });
  });
  await appState(w, h, 'app-error', async (page) => {
    await page.locator('input[type=file]').setInputFiles(`${corpus}/scanned.pdf`);
    await page.getByRole('button', { name: 'Extract JPEGs' }).click();
    await page.locator('[data-error]').first().waitFor({ state: 'visible', timeout: 60000 });
  });
}

await writeFile(`${root}/layout-results.json`, JSON.stringify(report, null, 2));
await browser.close();
