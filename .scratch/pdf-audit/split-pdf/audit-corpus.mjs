// split-pdf: corpus acceptance in Every page mode + one-page document modes.
import path from 'node:path';
import {
  CORPUS, issue, open, checkEnvironment, loadFile, waitForWorkspace, waitForLoaded,
  waitForResults, downloadLinks, verifyOutputs, writeReport, setMode, setPer, setRanges, source,
} from './lib.mjs';

const session = await open();
const { page, browser } = session;
const log = [];
const step = (name, detail) => { log.push({ name, detail }); console.log('STEP', name, detail === undefined ? '' : JSON.stringify(detail).slice(0, 300)); };

const files = [
  'mixed-sizes.pdf', 'rotated.pdf', 'images.pdf', 'tables.pdf', 'acroform.pdf',
  'attachment.pdf', 'scanned.pdf', 'blank-mixed.pdf',
];

for (const [index, name] of files.entries()) {
  const src = await source(name);
  await loadFile(page, path.resolve(`${CORPUS}/${name}`));
  await waitForWorkspace(page);
  await waitForLoaded(page, name, src.pages);
  const meta = await page.locator('[data-generic-meta]').innerText();
  if (meta !== name) issue(`${name}: preview meta`, { meta, expected: name });
  await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
  await waitForResults(page, src.pages);
  const saved = await downloadLinks(page, `corpus-${index}-${name.replace('.pdf', '')}`);
  await verifyOutputs(`${name} every page`, name, saved, src.pages ? Array.from({ length: src.pages }, (_, i) => [i + 1]) : []);
  step(name, { pages: src.pages, texts: src.texts, outputs: saved.length });
}

// ---------- one-page document across modes ----------
await loadFile(page, path.resolve(`${CORPUS}/one-page.pdf`));
await waitForWorkspace(page);
await waitForLoaded(page, 'one-page.pdf', 1);
step('one-page loaded', {
  breaks: await page.locator('[data-split-breaks] button').count(),
  breakNote: await page.locator('[data-split-breaks-note]').innerText().catch(() => ''),
  preview: await page.locator('[data-split-preview]').innerText(),
});
await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
await waitForResults(page, 1);
let saved = await downloadLinks(page, 'one-page-pages');
await verifyOutputs('one-page every page', 'one-page.pdf', saved, [[1]]);

await setMode(page, 'every-n');
await setPer(page, 2);
step('one-page per=2 preview', { preview: await page.locator('[data-split-preview]').innerText() });
await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
await waitForResults(page, 1);
saved = await downloadLinks(page, 'one-page-per2');
await verifyOutputs('one-page every-2', 'one-page.pdf', saved, [[1]]);

await setMode(page, 'ranges');
await setRanges(page, '1');
await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
await waitForResults(page, 1);
saved = await downloadLinks(page, 'one-page-range');
await verifyOutputs('one-page range 1', 'one-page.pdf', saved, [[1]]);

await setRanges(page, '2');
step('one-page range 2 preview', {
  preview: await page.locator('[data-split-preview]').innerText(),
  isError: (await page.locator('[data-split-preview]').getAttribute('data-error')) !== null,
});
await page.getByRole('button', { name: 'Split PDF', exact: true }).click();
await page.waitForTimeout(400);
step('one-page range 2 blocked', {
  resultsHidden: await page.locator('[data-results]').isHidden(),
  inline: await page.locator('[data-option-error]').filter({ hasText: 'Use page numbers' }).innerText().catch(() => ''),
});

await checkEnvironment(session, 'corpus');
writeReport('report-corpus.json', { log });
await browser.close();
