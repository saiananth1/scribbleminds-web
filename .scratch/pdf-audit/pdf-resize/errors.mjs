import { launch, newPage, loadTool, pickFile, runTool, CORPUS, shot } from './lib.mjs';

const browser = await launch();
const page = await newPage(browser);
for (const name of ['blank-mixed.pdf', 'protected.pdf']) {
  await loadTool(page, '/pdf-tools/pdf-resize/');
  await pickFile(page, `${CORPUS}/${name}`);
  const run = await runTool(page, { timeout: 20000 });
  const screenshot = await shot(page, `error-${name.replace('.pdf', '')}`);
  console.log(JSON.stringify({ name, error: run.error, links: run.links, screenshot }));
}
await browser.close();
