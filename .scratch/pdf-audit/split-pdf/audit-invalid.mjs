// split-pdf: invalid fixtures.
import fs from 'node:fs';
import path from 'node:path';
import {
  CORPUS, issue, open, checkEnvironment, loadFile, writeReport, runButton, waitForWorkspace,
} from './lib.mjs';

const session = await open();
const { page, browser } = session;
const log = [];
const step = (name, detail) => { log.push({ name, detail }); console.log('STEP', name, detail === undefined ? '' : JSON.stringify(detail).slice(0, 400)); };

const cases = [
  { name: 'corrupt.pdf', file: `${CORPUS}/corrupt.pdf`, expect: /could not be read/i },
  { name: 'zero-byte.pdf', file: `${CORPUS}/zero-byte.pdf`, expect: /is empty/i },
  { name: 'not-a-pdf.pdf', file: `${CORPUS}/not-a-pdf.pdf`, expect: /not a readable PDF/i },
  { name: 'protected.pdf', file: `${CORPUS}/protected.pdf`, expect: /encrypted/i },
];

for (const testCase of cases) {
  await page.goto('http://127.0.0.1:4361/app/split-pdf/');
  await loadFile(page, path.resolve(testCase.file));
  await page.waitForTimeout(1500);
  const state = {
    name: testCase.name,
    groupError: (await page.locator('[data-group-error]').innerText()).trim(),
    pageError: (await page.locator('[data-error]').innerText().catch(() => '')).trim(),
    assistHidden: await page.locator('[data-split-assist]').isHidden(),
    workspaceHidden: await page.locator('[data-generic-workspace]').isHidden(),
    runVisible: await runButton(page).isVisible().catch(() => false),
  };
  if (state.runVisible) {
    await runButton(page).click();
    await page.waitForTimeout(1500);
    state.runError = (await page.locator('[data-error]').innerText().catch(() => '')).trim();
  }
  step(`invalid ${testCase.name}`, state);
  const shown = `${state.groupError} ${state.pageError} ${state.runError ?? ''}`;
  if (!testCase.expect.test(shown)) issue(`${testCase.name}: expected error not shown`, { shown, expected: String(testCase.expect) });
}

// wrong file type
await page.goto('http://127.0.0.1:4361/app/split-pdf/');
await loadFile(page, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
await page.waitForTimeout(800);
step('invalid notes.txt', {
  groupError: (await page.locator('[data-group-error]').innerText()).trim(),
  workspaceHidden: await page.locator('[data-generic-workspace]').isHidden(),
});

// a valid file after an invalid one recovers
await loadFile(page, path.resolve(`${CORPUS}/simple-3p.pdf`));
await waitForWorkspace(page);
step('recovery after invalid', {
  groupError: (await page.locator('[data-group-error]').innerText()).trim(),
  pageError: (await page.locator('[data-error]').innerText()).trim(),
  meta: await page.locator('[data-generic-meta]').innerText(),
});

await checkEnvironment(session, 'invalid');
writeReport('report-invalid.json', { log });
await browser.close();
