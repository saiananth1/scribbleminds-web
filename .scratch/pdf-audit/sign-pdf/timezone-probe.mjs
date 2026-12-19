// sign-pdf date-stamp probe: does the stamp use the user's local date or the UTC date?
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  CORPUS, OUT, ROUTES,
  launch, newPage, openTool, pickPdf, waitOpenOutcome, clickOverlay, saveDownload, readPdfInfo, screenshot,
} from './helpers.mjs';

const browser = await launch('chromium');
const { context, page } = await newPage(browser, { width: 1440, height: 1000 }, { timezoneId: 'America/Los_Angeles' });
const record = { name: 'date-stamp-timezone', checks: {}, notes: [] };
try {
  // 23:30 on 2026-01-15 in Los Angeles (PST) = 2026-01-16 07:30 UTC.
  const local = new Date('2026-01-15T23:30:00-08:00');
  await page.clock.install({ time: local });
  await openTool(page, ROUTES.app);
  await pickPdf(page, path.join(CORPUS, 'one-page.pdf'));
  const outcome = await waitOpenOutcome(page);
  record.notes.push(`open: ${outcome.kind}`);
  await page.getByLabel('Full name', { exact: true }).fill('Timezone Tester');
  await clickOverlay(page, 0.5, 0.5);
  await page.locator('[data-add-signature]').click();
  const previewLabel = await page.locator('[data-stage] [data-sheet]').evaluate((sheet) => {
    const text = [];
    sheet.querySelectorAll('svg text, svg tspan').forEach((t) => text.push(t.textContent));
    return text.join(' | ');
  }).catch(() => '');
  record.notes.push(`preview label: ${previewLabel}`);
  record.shot = await screenshot(page, 'date-stamp-timezone-preview');
  await page.locator('[data-sign]').click();
  await page.locator('[data-result]').waitFor({ state: 'visible', timeout: 90000 });
  const dl = await saveDownload(page, page.locator('[data-download]'), 'timezone');
  const info = await readPdfInfo(await readFile(dl.path));
  const labels = info.pages.flatMap((pageInfo) => pageInfo.items.map((item) => item.str)).filter((text) => /Signed by/.test(text));
  record.notes.push(`local date: ${new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(local)}; utc date: ${local.toISOString().slice(0, 10)}`);
  record.notes.push(`exported labels: ${JSON.stringify(labels)}`);
  const expectedLocal = '2026-01-15';
  record.checks.localExpectationSane = { value: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(local), expected: expectedLocal, pass: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(local) === expectedLocal };
  record.checks.stampUsesLocalDate = { printed: labels.join(' ').includes(expectedLocal), labels, expectedLocal, pass: labels.join(' ').includes(expectedLocal) };
} catch (error) {
  record.thrown = String(error).split('\n')[0];
} finally {
  record.pass = !record.thrown && Object.values(record.checks).every((entry) => entry.pass);
  await writeFile(path.join(OUT, 'timezone-results.json'), JSON.stringify(record, null, 2));
  await context.close();
  await browser.close();
  console.log(`${record.pass ? 'PASS' : 'FAIL'} date-stamp-timezone`, JSON.stringify(record).slice(0, 1500));
}
