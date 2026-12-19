import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import fs from 'node:fs';
import path from 'node:path';
import { OUT, compress, launch, open, readUi, saveJson, selectFile, settle } from './harness.mjs';

const input = path.join(OUT, 'fixtures/photo-3p.pdf');

async function inspect(file) {
  const doc = await PDFDocument.load(fs.readFileSync(file), { updateMetadata: false });
  const images = [];
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (obj instanceof PDFRawStream && obj.dict.lookup(PDFName.of('Subtype')) === PDFName.of('Image')) {
      const num = (key) => obj.dict.lookup(PDFName.of(key))?.asNumber?.();
      images.push({ filter: obj.dict.lookup(PDFName.of('Filter'))?.toString(), width: num('Width'), height: num('Height'), bytes: obj.getContentsSize() });
    }
  }
  return { pages: doc.getPageCount(), images };
}

const browser = await launch();
const report = {};
for (const level of ['basic', 'moderate', 'strong']) {
  const { page, logs } = await open(browser);
  await selectFile(page, input);
  const settled = await settle(page);
  const out = path.join(OUT, `level-${level}-photo-3p.pdf`);
  const run = await compress(page, { level, savePath: out });
  const ui = run.ui;
  await page.screenshot({ path: path.join(OUT, `level-${level}.png`), fullPage: true });
  report[level] = {
    settled,
    ui,
    download: run.download,
    input: await inspect(input),
    output: fs.existsSync(out) ? await inspect(out) : null,
    outputBytes: fs.existsSync(out) ? fs.statSync(out).size : null,
    logs,
  };
  console.log(level, JSON.stringify({ settled, estimate: ui.estimate, summary: ui.summary, ready: ui.readyText, dl: run.download?.suggestedFilename, output: report[level].output, bytes: report[level].outputBytes }));
  await page.close();
}

// "Try another level" retry loop in one page.
{
  const { page, logs } = await open(browser);
  await selectFile(page, input);
  await settle(page);
  const first = await compress(page, { level: 'strong', savePath: path.join(OUT, 'retry-strong.pdf') });
  const retry = page.getByRole('button', { name: 'Try another level' });
  const retryCount = await retry.count();
  let retryOutcome = null;
  if (retryCount) {
    await retry.click();
    await page.check('input[name="level"][value="basic"]');
    const afterSwitch = await settle(page);
    const second = await compress(page, { level: 'basic', savePath: path.join(OUT, 'retry-basic.pdf') });
    retryOutcome = { afterSwitch, second: second.ui, download: second.download };
  }
  await page.screenshot({ path: path.join(OUT, 'retry-flow.png'), fullPage: true });
  report.retry = { first: first.ui, retryCount, retryOutcome, logs };
  console.log('retry', JSON.stringify({ retryCount, afterSwitch: retryOutcome?.afterSwitch, second: retryOutcome?.second, dl: retryOutcome?.download?.suggestedFilename }));
  await page.close();
}

await browser.close();
saveJson('levels-results.json', report);
