import { chromium } from 'playwright';
const BASE = process.env.AUDIT_BASE ?? 'http://127.0.0.1:4321';
const CORPUS = new URL('../../pdf-edge-corpus/files/', import.meta.url).pathname;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(`${BASE}/app/crop-pdf-pages/`);
await page.locator('[data-picker]').setInputFiles(`${CORPUS}/simple-3p.pdf`);
await page.waitForSelector('[data-list] > li');
await page.waitForTimeout(600);
console.log(await page.evaluate(() => {
  const el = document.querySelector('[data-preview-status]');
  const matches = [];
  for (const sheet of document.styleSheets) {
    let rules;
    try { rules = sheet.cssRules; } catch { continue; }
    const walk = (list) => {
      for (const rule of list) {
        if (rule.cssRules) { walk(rule.cssRules); continue; }
        if (!rule.selectorText) continue;
        try {
          if (el.matches(rule.selectorText)) {
            const decl = {};
            for (const prop of ['position', 'width', 'inline-size', 'white-space', 'overflow', 'clip-path', 'margin']) {
              const v = rule.style.getPropertyValue(prop);
              if (v) decl[prop] = v;
            }
            if (Object.keys(decl).length) matches.push({ selector: rule.selectorText, decl });
          }
        } catch {}
      }
    };
    walk(rules);
  }
  const cs = getComputedStyle(el);
  return { matches, computed: { position: cs.position, width: cs.width, height: cs.height, whiteSpace: cs.whiteSpace, overflow: cs.overflow, clipPath: cs.clipPath, margin: cs.margin } };
}));
await browser.close();
