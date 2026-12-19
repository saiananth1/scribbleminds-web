import { resolve } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { base, corpus, launch, openPage, outDir, pickPdf, waitForOutcome, waitForWorkspace } from './lib.mjs';

const browser = await launch();

// An oversized (>20 MB) PDF: valid header plus padding.
const big = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(21 * 1024 * 1024, 0x20), Buffer.from('\n%%EOF\n')]);
await writeFile(resolve(outDir, 'oversized.pdf'), big);

async function scenario(label, action) {
  const { context, page, logs } = await openPage(browser);
  const out = { label };
  try {
    await page.goto(base + '/app/pdf-to-png/', { waitUntil: 'networkidle' });
    await action(page, out);
    out.logs = logs;
  } catch (cause) {
    out.problem = cause.message;
  } finally {
    await context.close();
  }
  console.log(JSON.stringify(out));
}

await scenario('two PDFs at once', async (page, out) => {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Choose PDF', exact: true }).click(),
  ]);
  await chooser.setFiles([resolve(corpus, 'simple-3p.pdf'), resolve(corpus, 'one-page.pdf')]);
  await page.waitForTimeout(1200);
  out.groupError = (await page.locator('[data-group-error]').first().innerText()).trim();
  out.selectionFiles = await page.locator('[data-files] li').allInnerTexts();
});

await scenario('non-PDF file', async (page, out) => {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Choose PDF', exact: true }).click(),
  ]);
  await chooser.setFiles(resolve(corpus, 'unicode.txt'));
  await page.waitForTimeout(1200);
  out.groupError = (await page.locator('[data-group-error]').first().innerText()).trim();
});

await scenario('oversized PDF', async (page, out) => {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Choose PDF', exact: true }).click(),
  ]);
  await chooser.setFiles(resolve(outDir, 'oversized.pdf'));
  await page.waitForTimeout(1200);
  out.groupError = (await page.locator('[data-group-error]').first().innerText()).trim();
});

await scenario('start over and second run', async (page, out) => {
  await pickPdf(page, resolve(corpus, 'simple-3p.pdf'));
  await waitForWorkspace(page);
  await page.getByRole('button', { name: 'Convert to PNG' }).click();
  await waitForOutcome(page);
  out.firstRunLinks = await page.locator('[data-results] a[download]').count();
  out.runHiddenAfterConvert = await page.getByRole('button', { name: 'Convert to PNG' }).isHidden();
  await page.getByRole('button', { name: 'Start over' }).click();
  await page.waitForTimeout(500);
  out.afterStartOverLinks = await page.locator('[data-results] a[download]').count();
  out.afterStartOverResultsHidden = await page.locator('[data-results]').isHidden();
  // Convert a different file after starting over.
  await pickPdf(page, resolve(corpus, 'one-page.pdf'));
  await waitForWorkspace(page);
  await page.getByRole('button', { name: 'Convert to PNG' }).click();
  await waitForOutcome(page);
  out.secondRunNames = await page.locator('[data-results] a[download]').evaluateAll((els) => els.map((el) => el.getAttribute('download')));
});

await browser.close();
