import { launch, newPage, openTool, pickPdf, openField, confirmField, clickProtect, waitForOutcome, summarizeProblems, CORPUS, TOOL, APP } from './helpers.mjs';

const browser = await launch();

// A. Clean load failed-request check on both routes.
for (const route of [TOOL, APP]) {
  const { context, page, problems } = await newPage(browser);
  await openTool(page, route);
  await page.waitForTimeout(3000);
  console.log(JSON.stringify({ label: 'clean-load', route, problems: summarizeProblems(problems) }));
  await context.close();
}

// B. Field-level messages for empty and mismatch.
const { context, page } = await newPage(browser);
await openTool(page);
await pickPdf(page, `${CORPUS}/one-page.pdf`);

await clickProtect(page);
await page.waitForTimeout(1000);
console.log(JSON.stringify({
  label: 'both-empty',
  openError: await page.locator('#field-password-error').innerText().catch(() => ''),
  confirmError: await page.locator('#field-confirm-password-error').innerText().catch(() => ''),
  summary: await page.locator('[data-error-summary] [data-error]').innerText().catch(() => ''),
}));

await openField(page).fill('Audit-Pass-123');
await confirmField(page).fill('Audit-Pass-124');
await clickProtect(page);
await page.waitForTimeout(1500);
console.log(JSON.stringify({
  label: 'mismatch',
  openError: await page.locator('#field-password-error').innerText().catch(() => ''),
  confirmError: await page.locator('#field-confirm-password-error').innerText().catch(() => ''),
  summary: await page.locator('[data-error-summary] [data-error]').innerText().catch(() => ''),
  hasDownload: await page.getByRole('link', { name: /Download PDF/ }).count(),
}));

// C. Can a mismatch ever reach the worker? Fill mismatch then edit confirm via JS to bypass validation? Not user-facing; skip.

// D. Does the worker request abort appear after a single upload without reloads?
await page.goto('http://127.0.0.1:4361/pdf-tools/protect-pdf/', { waitUntil: 'domcontentloaded' });
const failed = [];
page.on('requestfailed', (req) => failed.push(`${req.method()} ${req.url()} :: ${req.failure()?.errorText}`));
await page.getByRole('button', { name: 'Choose PDF', exact: true }).click({ trial: false }).catch(() => {});
await context.close();
await browser.close();
