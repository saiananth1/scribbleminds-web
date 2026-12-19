import path from 'node:path';
import { OUT, launch, open, selectFile, settle } from './harness.mjs';

const browser = await launch();
const { page } = await open(browser, { viewport: { width: 390, height: 844 } });
await selectFile(page, '.scratch/pdf-edge-corpus/files/acroform.pdf');
await settle(page);
await page.waitForTimeout(800);

const info = await page.evaluate(() => {
  const q = (sel) => document.querySelector(sel);
  const rect = (el) => el ? (({ top, left, right, bottom, width, height }) => ({ top: Math.round(top), left: Math.round(left), right: Math.round(right), bottom: Math.round(bottom), width: Math.round(width), height: Math.round(height) }))(el.getBoundingClientRect()) : null;
  const styles = (el) => el ? (({ position, bottom, top, zIndex, display, marginTop }) => ({ position, bottom, top, zIndex, display, marginTop }))(getComputedStyle(el)) : null;
  const basicLabel = q('input[name="level"][value="basic"]')?.closest('label');
  const run = q('[data-run]');
  const actions = q('.converter-panel-actions');
  const panel = q('.converter-panel');
  const r = basicLabel?.getBoundingClientRect();
  const hit = r ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
  return {
    scrollY: window.scrollY,
    basicLabel: rect(basicLabel),
    runButton: rect(run),
    actions: rect(actions),
    actionsStyle: styles(actions),
    panel: rect(panel),
    hitAtBasicCenter: hit ? `${hit.tagName}.${hit.className}` : null,
    panelScrollHeight: panel?.scrollHeight,
    panelClientHeight: panel?.clientHeight,
  };
});
console.log(JSON.stringify(info, null, 2));
await page.screenshot({ path: path.join(OUT, 'mobile-debug-viewport.png') });

// Can a user actually click the Basic radio at mobile?
try {
  await page.check('input[name="level"][value="basic"]', { timeout: 4000 });
  console.log('basic check: OK');
} catch (e) {
  console.log('basic check FAILED:', e.message.split('\n').slice(0, 12).join('\n'));
}
await page.screenshot({ path: path.join(OUT, 'mobile-debug-after-check.png') });
await browser.close();
