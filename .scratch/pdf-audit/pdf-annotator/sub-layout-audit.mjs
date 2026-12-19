import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  launch,
  newPage,
  pick,
  waitReady,
  sheetReady,
  overflow,
  shot,
  here,
  corpus,
  BASE,
  DESKTOP,
  MOBILE,
} from './sub-lib.mjs';

const rows = [];
const browser = await launch();
try {
  for (const [label, viewport] of [
    ['desktop', DESKTOP],
    ['mobile', MOBILE],
  ]) {
    for (const route of ['/pdf-tools/pdf-annotator/', '/app/pdf-annotator/']) {
      const { context, page, issues } = await newPage(browser, viewport);
      const routeName = route.includes('/app/') ? 'app' : 'landing';
      try {
        await page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
        const land = await overflow(page);
        rows.push({ name: `${label} ${routeName}: landing overflow`, ok: land.doc <= 0 && land.body <= 0, detail: JSON.stringify(land) });
        await shot(page, `sub-${label}-${routeName}-landing.png`);

        await pick(page, path.join(corpus, 'mixed-sizes.pdf'));
        await waitReady(page);
        await sheetReady(page);
        const open = await overflow(page);
        rows.push({ name: `${label} ${routeName}: workspace overflow`, ok: open.doc <= 0 && open.body <= 0, detail: JSON.stringify(open) });
        const panel = await page.locator('.edit-panel').evaluate((el) => el.scrollWidth - el.clientWidth);
        rows.push({ name: `${label} ${routeName}: panel overflow`, ok: panel <= 1, detail: panel + 'px' });

        // Open the shape picker and a document-tools section, the widest controls.
        await page.locator('[data-shapes] summary').click();
        await page.getByText('Pages & search').click();
        const expanded = await overflow(page);
        rows.push({ name: `${label} ${routeName}: expanded controls overflow`, ok: expanded.doc <= 0 && expanded.body <= 0, detail: JSON.stringify(expanded) });
        const panel2 = await page.locator('.edit-panel').evaluate((el) => el.scrollWidth - el.clientWidth);
        rows.push({ name: `${label} ${routeName}: panel overflow expanded`, ok: panel2 <= 1, detail: panel2 + 'px' });
        await shot(page, `sub-${label}-${routeName}-expanded.png`);

        const consoleClean = issues.consoleErrors.length + issues.pageErrors.length + issues.failedRequests.length === 0;
        rows.push({ name: `${label} ${routeName}: console clean`, ok: consoleClean, detail: JSON.stringify(issues).slice(0, 300) });
      } catch (err) {
        rows.push({ name: `${label} ${routeName}: crashed`, ok: false, detail: String(err).slice(0, 300) });
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
}

for (const row of rows) console.log((row.ok ? 'ok   ' : 'FAIL ') + row.name + '  ' + row.detail);
await writeFile(path.join(here, 'sub-layout-results.json'), JSON.stringify(rows, null, 2));
