// Capture the whitespace-only header state as evidence.
import { CORPUS, ROOT, launch, newPage, gotoApp, upload, runTool } from './lib.mjs';
import path from 'node:path';

const browser = await launch();
const { context, page } = await newPage(browser);
try {
  await gotoApp(page);
  await upload(page, path.join(CORPUS, 'twelve-pages.pdf'));
  await page.getByRole('textbox', { name: 'Header', exact: true }).fill('   ');
  const run = await runTool(page);
  console.log(JSON.stringify({ ok: run.ok, meta: run.meta, name: run.name }));
  await page.screenshot({ path: path.join(ROOT, 'bug-whitespace-header.png'), fullPage: false });
} finally {
  await context.close();
  await browser.close();
}
