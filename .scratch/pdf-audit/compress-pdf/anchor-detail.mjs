import { launch, open, selectFile, settle } from './harness.mjs';
const browser = await launch();
const { page } = await open(browser, { viewport: { width: 390, height: 844 } });
await selectFile('.scratch/pdf-edge-corpus/files/acroform.pdf'.replace('.scratch','.scratch')).catch(()=>{});
await selectFile(page, '.scratch/pdf-edge-corpus/files/acroform.pdf');
await settle(page);
await page.waitForTimeout(600);
const info = await page.evaluate(() => {
  const a = [...document.querySelectorAll('a[href="/app/"]')].map((el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return { outer: el.outerHTML.slice(0, 300), rect: [r.left, r.top, r.right, r.bottom].map(Math.round), position: s.position, zIndex: s.zIndex, opacity: s.opacity, visibility: s.visibility, display: s.display, pointerEvents: s.pointerEvents, parent: el.parentElement?.className };
  });
  const btn = document.querySelector('[data-upload-again]')?.getBoundingClientRect();
  return { anchors: a, uploadAgain: btn && [btn.left, btn.top, btn.right, btn.bottom].map(Math.round) };
});
console.log(JSON.stringify(info, null, 2));
await browser.close();
