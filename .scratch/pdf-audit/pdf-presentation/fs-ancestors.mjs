import { chromium } from 'playwright';
const BASE = process.env.BASE ?? 'http://127.0.0.1:4361';
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
await page.goto(`${BASE}/pdf-tools/pdf-presentation/`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(800);
const diag = await page.evaluate(() => {
  const stage = document.querySelector('[data-stage]');
  const chain = [];
  for (let el = stage; el && el !== document.documentElement; el = el.parentElement) {
    const cs = getComputedStyle(el);
    chain.push({
      tag: el.tagName, id: el.id, cls: (el.className || '').toString().slice(0, 80),
      transform: cs.transform, filter: cs.filter, contain: cs.contain, containerType: cs.containerType,
      overflow: cs.overflow, display: cs.display, position: cs.position,
      willChange: cs.willChange, contentVisibility: cs.contentVisibility, opacity: cs.opacity,
      displayNone: cs.display === 'none',
      dialog: el.tagName === 'DIALOG',
    });
  }
  return { fullscreenEnabled: document.fullscreenEnabled, chain };
});
console.log(JSON.stringify(diag, null, 2));

// Try fullscreen on a plain element from a click
await page.evaluate(() => {
  const b = document.createElement('button');
  b.id = 'probe-fs';
  b.textContent = 'probe';
  b.style.cssText = 'position:fixed;top:10px;left:10px;z-index:9999';
  b.onclick = () => {
    window.__probe = [];
    document.body.requestFullscreen().then(() => window.__probe.push('resolved:' + (document.fullscreenElement?.tagName ?? 'null'))).catch(e => window.__probe.push('rejected:' + e.name + ':' + e.message));
  };
  document.body.append(b);
});
await page.click('#probe-fs');
await page.waitForTimeout(800);
console.log('probe body fullscreen:', await page.evaluate(() => ({ probe: window.__probe, fs: document.fullscreenElement?.tagName ?? null })));
await context.close();
await browser.close();
