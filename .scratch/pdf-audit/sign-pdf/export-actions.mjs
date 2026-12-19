// sign-pdf result-row controls (Export As, Print, Delete) and the placed-list "Go to" control.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  CORPUS, OUT, ROUTES, DESKTOP,
  launch, newPage, marker, since, openTool, pickPdf, waitOpenOutcome, clickOverlay, saveDownload, screenshot,
} from './helpers.mjs';

const results = [];
const browser = await launch('chromium');
const { context, page, problems } = await newPage(browser, DESKTOP);
let marks;

function start(name) { marks = marker(problems); return { name, checks: {}, notes: [] }; }
function check(record, key, value, expected = true) {
  record.checks[key] = { value, expected, pass: JSON.stringify(value) === JSON.stringify(expected) };
}
function finish(record) {
  record.telemetry = since(problems, marks);
  record.pass = Object.values(record.checks).every((entry) => entry.pass);
  results.push(record);
  console.log(`${record.pass ? 'PASS' : 'FAIL'} ${record.name}`, JSON.stringify(record.checks).slice(0, 700));
}

async function fresh(fixture = 'simple-3p.pdf') {
  await openTool(page, ROUTES.app);
  await pickPdf(page, path.join(CORPUS, fixture));
  const outcome = await waitOpenOutcome(page);
  if (outcome.kind !== 'open') throw new Error(`open failed ${JSON.stringify(outcome)}`);
}

async function signOnce(name = 'Export Tester') {
  await page.getByLabel('Full name', { exact: true }).fill(name);
  await clickOverlay(page, 0.5, 0.5);
  await page.locator('[data-add-signature]').click();
  await page.locator('[data-sign]').click();
  await page.locator('[data-result]').waitFor({ state: 'visible', timeout: 90000 });
}

try {
  // Go to a placed signature on another page.
  {
    const record = start('go-to');
    await fresh();
    await page.getByLabel('Full name', { exact: true }).fill('Go To Me');
    await clickOverlay(page, 0.5, 0.5, 0);
    await page.locator('[data-add-signature]').click();
    await clickOverlay(page, 0.5, 0.5, 2);
    check(record, 'onPage3', /page 3 of 3/.test(await page.locator('[data-sig-position]').innerText()), true);
    const go = page.locator('[data-placed-signatures] button').filter({ hasText: 'Go to' });
    check(record, 'goVisible', await go.count(), 1);
    await go.click();
    await page.waitForTimeout(300);
    const sheet = await page.locator('[data-stage] [data-sheet]').getAttribute('data-page-index');
    check(record, 'movedToPage1', sheet, '0');
    finish(record);
  }

  // Export the signed PDF as PNG pages (multi-page => ZIP).
  {
    const record = start('export-png-zip');
    await fresh();
    await signOnce();
    await page.getByRole('button', { name: 'Export As' }).click();
    check(record, 'menuOpen', await page.locator('[data-compress-export-menu]').isVisible());
    check(record, 'menuItems', await page.locator('[data-compress-export-menu] [role=menuitem]').count(), 2);
    await page.keyboard.press('Escape');
    check(record, 'escapeCloses', await page.locator('[data-compress-export-menu]').isHidden());
    await page.getByRole('button', { name: 'Export As' }).click();
    const dl = await saveDownload(page, page.getByRole('menuitem', { name: 'Image (.png)' }), 'export-png');
    check(record, 'zipName', /-png-pages\.zip$/.test(dl.suggested), true);
    const status = await page.locator('[data-status]').innerText();
    check(record, 'status', /Exported 3 PNG images as a ZIP file/.test(status), true);
    const bytes = await readFile(dl.path);
    check(record, 'zipMagic', bytes.slice(0, 2).toString(), 'PK');
    finish(record);
  }

  // Export a one-page PDF as a single JPG.
  {
    const record = start('export-jpg-single');
    await fresh('one-page.pdf');
    await signOnce();
    await page.getByRole('button', { name: 'Export As' }).click();
    const dl = await saveDownload(page, page.getByRole('menuitem', { name: 'Image (.jpg)' }), 'export-jpg');
    check(record, 'jpgName', /\.jpg$/.test(dl.suggested), true);
    const bytes = await readFile(dl.path);
    check(record, 'jpegMagic', bytes.slice(0, 3).toString('hex'), 'ffd8ff');
    check(record, 'status', /Exported 1 JPG image/.test(await page.locator('[data-status]').innerText()), true);
    finish(record);
  }

  // Print result control.
  {
    const record = start('print-result');
    await fresh('one-page.pdf');
    await signOnce();
    await page.getByRole('button', { name: /Print result/ }).click();
    await page.waitForTimeout(2000);
    const status = await page.locator('[data-status]').innerText();
    record.notes.push(`status: ${status}`);
    check(record, 'printRequested', /Print dialog requested/.test(status), true);
    const error = await page.locator('[data-error]').innerText();
    check(record, 'noError', error.trim(), '');
    finish(record);
  }

  // Delete result resets the workspace.
  {
    const record = start('delete-result');
    await fresh('one-page.pdf');
    await signOnce();
    await page.getByRole('button', { name: /Delete result/ }).click();
    await page.waitForTimeout(300);
    check(record, 'workspaceHidden', await page.locator('[data-workspace]').isHidden());
    check(record, 'resultHidden', await page.locator('[data-result]').isHidden());
    check(record, 'errorCleared', (await page.locator('[data-error]').innerText()).trim(), '');
    finish(record);
  }
} finally {
  await writeFile(path.join(OUT, 'export-action-results.json'), JSON.stringify(results, null, 2));
  await context.close();
  await browser.close();
}
