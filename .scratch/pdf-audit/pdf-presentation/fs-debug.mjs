import { chromium } from 'playwright';
const BASE = process.env.BASE ?? 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
await page.goto(`${BASE}/pdf-tools/pdf-presentation/`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1000);
await page.setInputFiles('input[data-file]', '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files/simple-3p.pdf');
await page.waitForTimeout(2500);
await page.evaluate(() => {
  window.__fsLog = [];
  const stage = document.querySelector('[data-stage]');
  const orig = stage.requestFullscreen.bind(stage);
  stage.requestFullscreen = (...args) => {
    const p = orig(...args);
    window.__fsLog.push({ called: true, returned: String(p) });
    if (p && p.then) p.then(() => window.__fsLog.push({ resolved: true, fs: document.fullscreenElement?.id ?? null }))
      .catch(e => window.__fsLog.push({ rejected: true, name: e?.name, message: e?.message }));
    return p;
  };
  document.addEventListener('fullscreenerror', e => window.__fsLog.push({ event: 'fullscreenerror', target: e.target?.id }));
  document.addEventListener('fullscreenchange', () => window.__fsLog.push({ event: 'fullscreenchange', fs: document.fullscreenElement?.id ?? null }));
});
await page.locator('[data-action="fullscreen"]').scrollIntoViewIfNeeded();
await page.locator('[data-action="fullscreen"]').click();
await page.waitForTimeout(1200);
console.log(JSON.stringify(await page.evaluate(() => ({ log: window.__fsLog, fs: document.fullscreenElement?.id ?? null, status: document.querySelector('[data-status]')?.textContent })), null, 2));
await context.close();
await browser.close();
