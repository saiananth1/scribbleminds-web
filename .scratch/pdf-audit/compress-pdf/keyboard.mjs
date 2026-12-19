import { launch, open, readUi, selectFile, settle } from './harness.mjs';

const browser = await launch();
const results = {};

// Enter with no file selected.
{
  const { page, logs } = await open(browser);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  results.enterNoFile = { ui: await readUi(page), logs };
  await page.close();
}

// Enter while a level radio is focused submits the form.
{
  const { page, logs } = await open(browser);
  await selectFile(page, '.scratch/pdf-edge-corpus/files/acroform.pdf');
  await settle(page);
  await page.focus('input[name="level"][value="basic"]');
  await page.keyboard.press('Enter');
  const started = Date.now();
  let ui;
  while (Date.now() - started < 60000) {
    ui = await readUi(page);
    if (!ui.resultsHidden || ui.summary) break;
    await page.waitForTimeout(300);
  }
  results.enterSubmit = { ui, logs };
  await page.close();
}

// Re-opening the picker and confirming an empty selection.
{
  const { page, logs } = await open(browser);
  await selectFile(page, '.scratch/pdf-edge-corpus/files/acroform.pdf');
  await settle(page);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Upload again' }).click()]);
  await chooser.setFiles([]);
  await page.waitForTimeout(1500);
  results.emptyChooser = { ui: await readUi(page), workspaceVisible: await page.locator('[data-generic-workspace]').isVisible().catch(() => false), logs };
  await page.close();
}
await browser.close();
console.log(JSON.stringify(results, null, 2));
