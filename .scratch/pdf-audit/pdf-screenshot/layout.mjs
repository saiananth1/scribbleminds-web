import { chromium, webkit } from 'playwright';

const base = process.env.BASE ?? 'http://127.0.0.1:4361';
const corpus = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-edge-corpus/files';
const outDir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-screenshot';

const viewports = [
  { name: 'desktop', width: 1440, height: 1000 },
  { name: 'mobile', width: 390, height: 844 },
];
const routes = [
  { name: 'landing', path: '/pdf-tools/pdf-screenshot/' },
  { name: 'app', path: '/app/pdf-screenshot/' },
];

async function measure(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.right > vw + 1 || r.left < -1) {
        // ignore elements inside an explicit horizontal scroller
        let p = el.parentElement, inScroller = false;
        while (p && p !== document.body) {
          const ps = getComputedStyle(p);
          if ((ps.overflowX === 'auto' || ps.overflowX === 'scroll') && p.scrollWidth > p.clientWidth) { inScroller = true; break; }
          p = p.parentElement;
        }
        if (!inScroller) offenders.push({ tag: el.tagName, cls: (el.className?.toString?.() ?? '').slice(0, 70), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width) });
      }
    }
    return {
      innerWidth: vw,
      docScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      horizontalOverflow: document.documentElement.scrollWidth > vw + 1,
      offenders: offenders.slice(0, 15),
    };
  });
}

const findings = [];
for (const engine of [{ name: 'chromium', type: chromium }, { name: 'webkit', type: webkit }]) {
  let browser;
  try { browser = await engine.type.launch(); } catch (e) { console.log(`${engine.name}: launch failed ${e.message.split('\n')[0]}`); continue; }
  for (const vp of viewports) {
    for (const route of routes) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, acceptDownloads: true });
      const page = await context.newPage();
      const logs = [];
      page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${m.text()}`); });
      page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
      await page.goto(base + route.path, { waitUntil: 'networkidle' });
      const before = await measure(page);
      await page.screenshot({ path: `${outDir}/layout-${engine.name}-${vp.name}-${route.name}.png`, fullPage: true });
      let after = null;
      if (route.name === 'app') {
        await page.setInputFiles('#wb-pdf-screenshot-file', `${corpus}/rotated.pdf`);
        await page.fill('#wb-pdf-screenshot-page', '2');
        await page.fill('#wb-pdf-screenshot-x', '10');
        await page.fill('#wb-pdf-screenshot-width', '40');
        await page.click('[data-wb-run]');
        await page.waitForFunction(() => {
          const meta = document.querySelector('[data-wb-meta]');
          const err = document.querySelector('[data-wb-error]');
          return (meta && !meta.hidden) || (err && !err.hidden);
        }, { timeout: 60000 });
        after = await measure(page);
        await page.screenshot({ path: `${outDir}/layout-${engine.name}-${vp.name}-${route.name}-result.png`, fullPage: true });
      }
      const rec = { engine: engine.name, viewport: vp.name, route: route.name, before, after, logs };
      findings.push(rec);
      console.log(`${engine.name} ${vp.name} ${route.name}: overflow=${before.horizontalOverflow} docW=${before.docScrollWidth}/${before.innerWidth} offenders=${before.offenders.length}${after ? ` | result overflow=${after.horizontalOverflow} docW=${after.docScrollWidth}/${after.innerWidth} offenders=${after.offenders.length}` : ''}${logs.length ? ` logs=${logs.join(' | ')}` : ''}`);
      for (const o of before.offenders) console.log('   before offender', JSON.stringify(o));
      for (const o of after?.offenders ?? []) console.log('   after offender', JSON.stringify(o));
      await context.close();
    }
  }
  await browser.close();
}
console.log(JSON.stringify(findings.map((f) => ({ engine: f.engine, viewport: f.viewport, route: f.route, before: f.before.horizontalOverflow, after: f.after?.horizontalOverflow ?? null })), null, 1));
