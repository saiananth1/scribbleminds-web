import { launch, newPage, loadTool, pickFile, setPaper, runTool, CORPUS, shot } from './lib.mjs';

const browser = await launch();
const results = [];
for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
  const page = await newPage(browser, viewport);
  for (const route of ['/pdf-tools/pdf-resize/', '/app/pdf-resize/']) {
    const row = { viewport: `${viewport.width}x${viewport.height}`, route };
    await loadTool(page, route);
    row.landingOverflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      overflowing: document.documentElement.scrollWidth > window.innerWidth,
    }));
    await pickFile(page, `${CORPUS}/mixed-sizes.pdf`);
    await setPaper(page, 'legal');
    row.workspaceOverflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      overflowing: document.documentElement.scrollWidth > window.innerWidth,
    }));
    const run = await runTool(page);
    row.runError = run.error;
    row.hasDownload = run.links.length > 0;
    row.afterOverflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      overflowing: document.documentElement.scrollWidth > window.innerWidth,
    }));
    if (row.landingOverflow.overflowing || row.workspaceOverflow.overflowing || row.afterOverflow.overflowing) {
      row.screenshot = await shot(page, `overflow-${viewport.width}-${route.replaceAll('/', '_')}`);
    }
    results.push(row);
    console.log(JSON.stringify(row));
  }
}
await browser.close();
