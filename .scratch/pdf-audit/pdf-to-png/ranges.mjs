import { resolve } from 'node:path';
import {
  base, corpus, launch, openPage, pickPdf, waitForOutcome, waitForWorkspace,
} from './lib.mjs';

const browser = await launch();

async function rangeCase(label, value, { expectError } = {}) {
  const { context, page, logs } = await openPage(browser);
  const out = { label, value, ok: true };
  try {
    await page.goto(base + '/app/pdf-to-png/', { waitUntil: 'networkidle' });
    await pickPdf(page, resolve(corpus, 'simple-3p.pdf'));
    await waitForWorkspace(page);
    await page.getByLabel('Pages to export').fill(value);
    await page.getByRole('button', { name: 'Convert to PNG' }).click();
    await waitForOutcome(page);
    out.error = (await page.locator('[data-error]').innerText()).trim();
    const links = page.locator('[data-results] a[download]');
    out.count = await links.count();
    out.names = await links.evaluateAll((els) => els.map((el) => el.getAttribute('download')));
    out.zip = await page.locator('[data-results] .result-zip:not([hidden]) button').count() > 0;
    out.logs = logs;
    if (expectError && !out.error) { out.ok = false; out.problem = 'expected an error but conversion succeeded'; }
    if (expectError === false && out.error) { out.ok = false; out.problem = `unexpected error: ${out.error}`; }
    if (expectError === false && out.count === 0) { out.ok = false; out.problem = 'no results'; }
  } catch (cause) {
    out.ok = false;
    out.problem = cause.message;
  } finally {
    await context.close();
  }
  console.log(JSON.stringify(out));
  return out;
}

await rangeCase('blank all pages', '');
await rangeCase('single page', '2', { expectError: false });
await rangeCase('range en dash', '1–3', { expectError: false });
await rangeCase('ordered picks', '3, 1', { expectError: false });
await rangeCase('duplicates', '1,1', { expectError: false });
await rangeCase('whitespace', ' 2 , 1 ', { expectError: false });
await rangeCase('out of range', '1-4', { expectError: true });
await rangeCase('descending', '5-2', { expectError: true });
await rangeCase('zero', '0', { expectError: true });
await rangeCase('letters', 'abc', { expectError: true });
await rangeCase('trailing comma', '1,', { expectError: true });
await rangeCase('unicode digit', '١', { expectError: true });
await rangeCase('too many', '1-31', { expectError: true });
await rangeCase('long garbage', 'x'.repeat(400), { expectError: true });
await rangeCase('dot separator', '1.3', { expectError: true });

await browser.close();
