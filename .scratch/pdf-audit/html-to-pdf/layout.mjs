import path from 'node:path';
import { launch, open, selectFile, readUi, convert, layoutCheck, shot, saveJson, FIXTURES, DESKTOP, MOBILE } from './harness.mjs';

const browser = await launch();
const results = [];
const fixture = path.join(FIXTURES, 'rich-western.html');

for (const route of ['/pdf-tools/html-to-pdf/', '/app/html-to-pdf/']) {
  for (const [label, viewport] of [['desktop', DESKTOP], ['mobile', MOBILE]]) {
    const { context, page, logs } = await open(browser, { viewport, url: `http://127.0.0.1:4361${route}` });
    const entry = { route, viewport: label, logs };
    try {
      entry.initial = await layoutCheck(page);
      await shot(page, `layout-${label}-${route.includes('/app/') ? 'app' : 'landing'}-initial.png`);
      await selectFile(page, fixture);
      await page.waitForTimeout(900);
      entry.selected = await layoutCheck(page);
      await shot(page, `layout-${label}-${route.includes('/app/') ? 'app' : 'landing'}-selected.png`);
      const result = await convert(page, { savePath: path.join('.scratch/pdf-audit/html-to-pdf', `layout-${label}.pdf`) });
      entry.convert = { error: result.ui.error, resultsHidden: result.ui.resultsHidden, filename: result.download?.suggestedFilename };
      await page.waitForTimeout(400);
      entry.result = await layoutCheck(page);
      await shot(page, `layout-${label}-${route.includes('/app/') ? 'app' : 'landing'}-result.png`);
      // Open the download options menu and capture it too.
      const chevron = page.locator('[aria-label^="Download options"]').first();
      if (await chevron.count()) {
        await chevron.click();
        await page.waitForTimeout(200);
        entry.menu = await layoutCheck(page);
        await shot(page, `layout-${label}-${route.includes('/app/') ? 'app' : 'landing'}-menu.png`);
      }
    } catch (error) {
      entry.failure = String(error).slice(0, 500);
    }
    entry.logs = logs;
    results.push(entry);
    console.log(`\n=== ${route} ${label} ===`);
    for (const state of ['initial', 'selected', 'result', 'menu']) {
      if (!entry[state]) continue;
      const o = entry[state];
      console.log(state, JSON.stringify({ overflowX: o.overflowX, offenders: o.offenders.slice(0, 6) }));
    }
    if (entry.failure) console.log('FAILURE', entry.failure);
    if (entry.logs.length) console.log('logs', entry.logs);
    await context.close();
  }
}

saveJson('layout-results.json', results);
await browser.close();
