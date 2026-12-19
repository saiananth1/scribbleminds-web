// sign-pdf long-filename probe at desktop and mobile widths.
import { copyFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { CORPUS, OUT, ROUTES, DESKTOP, MOBILE, launch, newPage, openTool, pickPdf, waitOpenOutcome, screenshot } from './helpers.mjs';

const longName = 'Überlanges Dokument – Vertrag über die Lieferung von Pflanzen, Pflegeanleitung und saisonalen Hinweisen für den Garten – endgültige unterschriebene Fassung.pdf';
const fixture = path.join(OUT, longName);
await copyFile(path.join(CORPUS, 'simple-3p.pdf'), fixture);

for (const [label, viewport, engine, options] of [
  ['desktop', DESKTOP, 'chromium', {}],
  ['mobile', MOBILE, 'webkit', { isMobile: true, hasTouch: true, deviceScaleFactor: 3 }],
]) {
  const browser = await launch(engine);
  const { context, page, problems } = await newPage(browser, viewport, options);
  await openTool(page, ROUTES.app);
  await pickPdf(page, fixture);
  const outcome = await waitOpenOutcome(page);
  const metrics = await page.evaluate(() => {
    const vw = window.innerWidth;
    const overflow = [];
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('[hidden]') || el.hasAttribute('hidden')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      if (r.right > vw + 1 || r.left < -1) overflow.push({ tag: el.tagName, cls: String(el.className).slice(0, 60), left: Math.round(r.left), right: Math.round(r.right) });
    }
    const meta = document.querySelector('[data-editor-meta]');
    return {
      vw,
      docScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      overflow: overflow.slice(0, 20),
      meta: meta ? { text: meta.textContent, scrollWidth: meta.scrollWidth, clientWidth: meta.clientWidth, title: meta.title } : null,
    };
  });
  const shot = await screenshot(page, `long-filename-${label}`);
  console.log(label, outcome.kind, JSON.stringify({ docScrollWidth: metrics.docScrollWidth, vw: metrics.vw, overflowCount: metrics.overflow.length, overflow: metrics.overflow, meta: metrics.meta }, null, 1));
  console.log('telemetry', JSON.stringify(problems));
  console.log('shot', shot);
  await context.close();
  await browser.close();
}
