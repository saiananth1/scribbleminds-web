import { launch, newPage, openTool, pickPdf, openField, confirmField, clickProtect, waitForOutcome, summarizeProblems, screenshot, CORPUS, TOOL, APP } from './helpers.mjs';

const DIR = new URL('.', import.meta.url).pathname;
const browser = await launch();

async function measure(page) {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const visible = (el) => {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
    };
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      if (!visible(el)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.right > window.innerWidth + 1 || rect.left < -1) {
        // Skip nodes inside an explicitly scrollable ancestor.
        let ancestor = el.parentElement;
        let scrollable = false;
        while (ancestor && ancestor !== document.body) {
          const s = getComputedStyle(ancestor);
          if ((s.overflowX === 'auto' || s.overflowX === 'scroll') && ancestor.scrollWidth > ancestor.clientWidth) { scrollable = true; break; }
          ancestor = ancestor.parentElement;
        }
        if (!scrollable) offenders.push(`${el.tagName.toLowerCase()}.${(el.className || '').toString().split(' ').filter(Boolean).slice(0, 2).join('.')} right=${Math.round(rect.right)} left=${Math.round(rect.left)}`);
      }
    }
    return {
      innerWidth: window.innerWidth,
      docScrollWidth: doc.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      docClientWidth: doc.clientWidth,
      horizontalOverflow: doc.scrollWidth > window.innerWidth + 1,
      offenders: offenders.slice(0, 10),
    };
  });
}

for (const [routeName, route] of [['landing', TOOL], ['app', APP]]) {
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    const { context, page, problems } = await newPage(browser, viewport);
    const tag = `${routeName}-${viewport.width}`;
    try {
      await openTool(page, route);
      const initial = await measure(page);
      const permissionControls = await page.evaluate(() => {
        const workspace = document.querySelector('[data-generic-workspace]') || document;
        return {
          checkboxes: workspace.querySelectorAll('input[type=checkbox]').length,
          radios: workspace.querySelectorAll('input[type=radio]').length,
          permissionText: /permission|printing|copy|modify/i.test(workspace.innerText || ''),
        };
      });
      await pickPdf(page, `${CORPUS}/one-page.pdf`);
      await page.waitForTimeout(500);
      const selected = await measure(page);
      await openField(page).fill('Layout-Pass-1');
      await confirmField(page).fill('Layout-Pass-1');
      await clickProtect(page);
      const outcome = await waitForOutcome(page);
      await page.waitForTimeout(300);
      const withResult = await measure(page);
      const shot = await screenshot(page, DIR, `layout-${tag}-result`);
      console.log(JSON.stringify({ tag, permissionControls, outcome: outcome.kind, initial, selected, withResult, shot, problems: summarizeProblems(problems) }));
    } catch (error) {
      console.log(JSON.stringify({ tag, exception: String(error).split('\n')[0], problems: summarizeProblems(problems) }));
      await screenshot(page, DIR, `layout-${tag}-exception`).catch(() => {});
    } finally {
      await context.close();
    }
  }
}
await browser.close();
