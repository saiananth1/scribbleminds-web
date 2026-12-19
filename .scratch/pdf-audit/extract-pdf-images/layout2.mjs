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
  const data = await page.evaluate(async () => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const excluded = (el) => el.closest('astro-dev-toolbar, .visually-hidden, [aria-hidden="true"], .skip-link') || (el.classList.contains('visually-hidden')) || (el.tagName === 'A' && /^Skip to/.test(el.textContent));
    const isVisible = (el) => {
      if (excluded(el)) return false;
      try { if (!el.checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true })) return false; } catch { /* older engines */ }
      const r = el.getBoundingClientRect();
      return r.width > 2 && r.height > 2;
    };
    const label = (el) => `${el.tagName.toLowerCase()}:${(el.textContent || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 44)}`;

    const targets = [...document.querySelectorAll('main button, main a, main input, main select, main textarea, main h1, main h2, main h3, main summary')].filter(isVisible);

    const outside = [];
    const clipped = [];
    for (const el of targets) {
      const r = el.getBoundingClientRect();
      if (r.left < -1 || r.right > vw + 1) outside.push({ label: label(el), left: Math.round(r.left), right: Math.round(r.right) });
      const cs = getComputedStyle(el);
      if (el.scrollWidth > el.clientWidth + 1 && ['hidden', 'clip'].includes(cs.overflowX)) clipped.push({ label: label(el), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth });
    }

    // reachability: scroll each control into view, then hit-test its centre
    const unreachable = [];
    const interactive = targets.filter((el) => el.matches('button, a, input, select, textarea, summary'));
    for (const el of interactive) {
      el.scrollIntoView({ block: 'center', inline: 'center' });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) { unreachable.push({ label: label(el), reason: 'cannot scroll into view' }); continue; }
      const cx = Math.min(vw - 1, Math.max(0, r.left + r.width / 2));
      const cy = Math.min(vh - 1, Math.max(0, r.top + r.height / 2));
      const hit = document.elementFromPoint(cx, cy);
      if (hit && !el.contains(hit) && !hit.contains(el)) unreachable.push({ label: label(el), hit: hit.tagName.toLowerCase() + ':' + String(hit.className).slice(0, 40) });
    }

    // overlaps: at several scroll positions, compare elements that intersect the viewport together
    const overlaps = [];
    window.scrollTo(0, 0);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const total = document.documentElement.scrollHeight;
    for (const frac of [0, 0.25, 0.5, 0.75, 1]) {
      window.scrollTo(0, Math.round((total - vh) * frac));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const inView = interactive.filter((el) => {
        const r = el.getBoundingClientRect();
        return r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw && isVisible(el);
      });
      for (let i = 0; i < inView.length; i++) {
        for (let j = i + 1; j < inView.length; j++) {
          const a = inView[i], b = inView[j];
          if (a.contains(b) || b.contains(a)) continue;
          const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
          const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
          const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
          if (w > 2 && h > 2) overlaps.push({ at: frac, a: label(a), b: label(b), w: Math.round(w), h: Math.round(h) });
        }
      }
    }
    window.scrollTo(0, 0);
    const uniqueOverlaps = [...new Map(overlaps.map((o) => [`${o.a}|${o.b}`, o])).values()];
    return {
      viewport: `${vw}x${vh}`, scrollWidth: document.documentElement.scrollWidth,
      horizontalOverflow: document.documentElement.scrollWidth > vw + 1,
      counted: targets.length, outside, clipped, unreachable, overlaps: uniqueOverlaps,
      h1: [...document.querySelectorAll('main h1')].map((h) => h.textContent.trim()),
    };
  });
  report.push({ state, ...data });
  const bad = data.horizontalOverflow || data.outside.length || data.clipped.length || data.unreachable.length || data.overlaps.length;
  console.log(`${bad ? 'FAIL' : 'PASS'} ${state} vw=${data.viewport} scrollWidth=${data.scrollWidth} controls=${data.counted} outside=${data.outside.length} clipped=${data.clipped.length} unreachable=${data.unreachable.length} overlaps=${data.overlaps.length}`);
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
  await page.screenshot({ path: `${root}/shots/layout2-${name}-${width}.png`, fullPage: true });
  if (consoleErrors.length) console.log(`  consoleErrors in ${name}@${width}:`, consoleErrors);
  await page.close();
}

async function landing(width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  const consoleErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  await page.goto(`${BASE}/pdf-tools/extract-pdf-images/`, { waitUntil: 'domcontentloaded' });
  await measure(page, `landing @${width}x${height}`);
  await page.screenshot({ path: `${root}/shots/layout2-landing-${width}.png`, fullPage: true });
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

await writeFile(`${root}/layout2-results.json`, JSON.stringify(report, null, 2));
await browser.close();
