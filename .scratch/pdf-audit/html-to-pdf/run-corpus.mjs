import path from 'node:path';
import fs from 'node:fs';
import { launch, open, selectFile, readUi, convert, verifyPdf, CORPUS, FIXTURES, OUT, saveJson } from './harness.mjs';

const browser = await launch();
const results = [];

async function runCase({ name, fixture, route = '/app/html-to-pdf/', expect = 'anything', convert: doConvert = true, checks }) {
  const { context, page, logs } = await open(browser, { url: `http://127.0.0.1:4361${route}` });
  const entry = { name, fixture, route, logs: [], ui: null, verified: null, checks: {} };
  try {
    if (fixture) {
      await selectFile(page, fixture);
      await page.waitForTimeout(700);
    }
    entry.afterSelect = await readUi(page);
    if (doConvert) {
      const result = await convert(page, { savePath: path.join(OUT, `out-${name}.pdf`), timeout: 120000 });
      entry.ui = result.ui;
      entry.download = result.download;
      if (result.download?.path && fs.existsSync(result.download.path)) {
        entry.verified = await verifyPdf(result.download.path);
      }
    }
    entry.checks = checks ? await checks(page, entry) : {};
  } catch (error) {
    entry.failure = String(error);
  }
  entry.logs = logs;
  console.log(`\n=== ${name} (${route}) ===`);
  console.log('afterSelect:', JSON.stringify({ groupError: entry.afterSelect?.groupError, runDisabled: entry.afterSelect?.runDisabled }));
  if (entry.ui) console.log('ui:', JSON.stringify({ error: entry.ui.error, resultsHidden: entry.ui.resultsHidden, download: entry.ui.download?.filename, ready: entry.ui.readyText }));
  if (entry.verified) console.log('verified:', JSON.stringify({ pageCount: entry.verified.pageCount, sizes: entry.verified.sizes, text: entry.verified.text.slice(0, 600) }));
  if (entry.checks) console.log('checks:', JSON.stringify(entry.checks));
  if (entry.logs.length) console.log('logs:', entry.logs);
  if (entry.failure) console.log('FAILURE:', entry.failure);
  results.push(entry);
  await context.close();
}

const corpus = (file) => path.join(CORPUS, file);
const fixture = (file) => path.join(FIXTURES, file);

await runCase({ name: 'rich-html', fixture: corpus('rich.html'), checks: async (page) => ({ xss: await page.evaluate(() => window.__xss) }) });
await runCase({ name: 'unicode-txt', fixture: corpus('unicode.txt'), convert: false });
await runCase({ name: 'complex-md', fixture: corpus('complex.md'), convert: false });
await runCase({ name: 'simple-3p-pdf', fixture: corpus('simple-3p.pdf'), convert: false });
await runCase({ name: 'corrupt-pdf', fixture: corpus('corrupt.pdf'), convert: false });
await runCase({ name: 'zero-byte-pdf', fixture: corpus('zero-byte.pdf'), convert: false });
await runCase({ name: 'protected-pdf', fixture: corpus('protected.pdf'), convert: false });
await runCase({ name: 'not-a-pdf', fixture: corpus('not-a-pdf.pdf'), convert: false });
await runCase({ name: 'rich-western', fixture: fixture('rich-western.html'), checks: async (page) => ({ xss: await page.evaluate(() => window.__xss) }) });
await runCase({ name: 'script-xss', fixture: fixture('script.html'), checks: async (page) => ({ xss: await page.evaluate(() => window.__xss), title: await page.title() }) });
await runCase({
  name: 'images-css', fixture: fixture('images.html'),
  checks: async (page) => ({ imageRequests: await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /png|bg\.|relative|does-not-exist/.test(n))) }),
});
await runCase({ name: 'long-3000p', fixture: fixture('long.html') });
await runCase({ name: 'rows-10k', fixture: fixture('rows-10k.html') });
await runCase({ name: 'huge-over-limit', fixture: fixture('huge.html'), convert: false });
await runCase({ name: 'unclosed-tags', fixture: fixture('unclosed.html') });
await runCase({ name: 'no-text', fixture: fixture('no-text.html') });
await runCase({ name: 'title-only', fixture: fixture('title-only.html') });
await runCase({ name: 'entities', fixture: fixture('entities.html') });
await runCase({
  name: 'long-line', fixture: fixture('long-line.html'),
  checks: async (_page, entry) => ({
    xCount: (entry.verified?.text.match(/x/g) ?? []).length,
    wordCount: (entry.verified?.text.match(/word/g) ?? []).length,
  }),
});
await runCase({ name: 'empty-html', fixture: fixture('empty.html'), convert: false });
await runCase({ name: 'invalid-utf8', fixture: fixture('invalid-utf8.html') });
await runCase({ name: 'landing-rich-western', fixture: fixture('rich-western.html'), route: '/pdf-tools/html-to-pdf/' });
// No empty-submit path exists in the UI: the Convert button lives in the workspace,
// which only opens after a valid file is chosen. Verified via explore-initial-desktop.png.

// Clear-selection control (only reachable while the workspace has not opened).
{
  const { context, page, logs } = await open(browser);
  const entry = { name: 'clear-selection', logs };
  try {
    await selectFile(page, fixture('rich-western.html'));
    await page.waitForTimeout(500);
    entry.selectionBefore = await readUi(page);
    await page.click('[data-selection] [data-clear]', { timeout: 5000 });
    await page.waitForTimeout(400);
    entry.ui = await readUi(page);
  } catch (error) {
    entry.failure = String(error).slice(0, 300);
  }
  entry.logs = logs;
  console.log('\n=== clear-selection ===');
  console.log(JSON.stringify({ selectionBefore: entry.selectionBefore?.selectedFiles, selectionAfter: entry.ui?.selectedFiles, workspaceVisible: entry.ui?.workspaceVisible, failure: entry.failure, logs }));
  results.push(entry);
  await context.close();
}

// Drag & drop path.
{
  const { context, page, logs } = await open(browser);
  const entry = { name: 'drag-drop', logs };
  try {
    const bytes = [...fs.readFileSync(fixture('rich-western.html'))];
    const name = 'dropped.html';
    await page.evaluate(({ bytes, name }) => {
      const file = new File([new Uint8Array(bytes)], name, { type: 'text/html' });
      const transfer = new DataTransfer();
      transfer.items.add(file);
      const zone = document.querySelector('[data-drop-zone]');
      zone.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: transfer }));
      zone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }));
    }, { bytes, name });
    await page.waitForTimeout(800);
    entry.ui = await readUi(page);
  } catch (error) {
    entry.failure = String(error).slice(0, 300);
  }
  entry.logs = logs;
  console.log('\n=== drag-drop ===');
  console.log(JSON.stringify({ selectedFiles: entry.ui?.selectedFiles, workspaceVisible: entry.ui?.workspaceVisible, groupError: entry.ui?.groupError, failure: entry.failure, logs }));
  results.push(entry);
  await context.close();
}

saveJson('corpus-results.json', results);
await browser.close();
