import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/calc-suite.ts, credit-note branch) builds a
// plain-text document: 'parseLineItems' splits each line on '|', trims the
// parts, reads qty as Math.max(0, Number(part) || 1) and amount as
// Math.max(0, Number(part) || 0), line total = qty * amount, TOTAL = sum of
// line totals. Money is formatted en-US to two decimals prefixed by the
// uppercased currency text. There is no tax field, rate or amount anywhere.
// Fixtures under tests/fixtures/examples/credit-note/ are the probe outputs
// (.scratch/credit-note-probe/make-fixtures.mjs) with __DATE__ standing for
// the UTC date the tool stamps; they are test assets, not published downloads.
const ROUTE = '/business-tools/credit-note/';
const ACTION = 'Build Credit Note';
const ITEMS_LABEL = 'Credit items (Reason, Qty, Amount)';

const BANNED_PHRASES = [
  'runs in your browser',
  'no sign-up required',
  'no sign up required',
  'original stays intact',
  'no uploads required',
  'zero uploads',
  'never leaves your browser',
  'not uploaded',
];

const todayUTC = () => new Date().toISOString().slice(0, 10);

async function datedFixture(name: string): Promise<string> {
  const raw = await readFile(
    fileURLToPath(new URL(`./fixtures/examples/credit-note/${name}`, import.meta.url)),
    'utf8',
  );
  return raw.split('__DATE__').join(todayUTC());
}

const issuer = (page: Page) => page.getByRole('textbox', { name: 'Issuer', exact: true });
const client = (page: Page) => page.getByRole('textbox', { name: 'Client', exact: true });
const currency = (page: Page) => page.getByRole('textbox', { name: 'Currency', exact: true });
const itemsBox = (page: Page) => page.getByRole('textbox', { name: ITEMS_LABEL, exact: true });

// On the landing stage only the Credit items textarea shows; Issuer, Client
// and Currency are secondary fields hidden until the first Build opens the
// workspace. Fill the visible box, open the stage, wait for the rest, then
// build again.
async function buildCreditNote(
  page: Page,
  values: { business: string; customer: string; currency: string; items: string },
) {
  await itemsBox(page).fill(values.items);
  if (!(await issuer(page).isVisible())) {
    await page.getByRole('button', { name: ACTION, exact: true }).click();
  }
  await expect(issuer(page)).toBeVisible();
  await expect(client(page)).toBeVisible();
  await expect(currency(page)).toBeVisible();
  await issuer(page).fill(values.business);
  await client(page).fill(values.customer);
  await currency(page).fill(values.currency);
  await itemsBox(page).fill(values.items);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
}

async function expectDocument(page: Page, fixtureName: string, meta: string) {
  const output = page.locator('[data-wb-output] pre');
  await expect.poll(async () => (await output.textContent()) ?? '').toBe(await datedFixture(fixtureName));
  await expect(page.locator('[data-wb-meta]')).toHaveText(meta);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Print / Save as PDF', exact: true })).toBeVisible();
}

async function downloadDocument(page: Page, fixtureName: string) {
  const filename = `credit-note-${todayUTC()}.txt`;
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  const bytes = await readFile((await download.path())!);
  const expected = await datedFixture(fixtureName);
  expect(bytes.toString('utf8')).toBe(expected);
  expect(bytes.length).toBe(Buffer.byteLength(expected, 'utf8'));
  return bytes;
}

test('credit-note landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/business-tools\/credit-note\/$/);
  await expect(page.getByRole('heading', { name: 'Credit Note Builder', level: 1 })).toBeVisible();

  for (const id of ['build-credit-note', 'worked-example', 'how-credit-lines-are-counted', 'limits-and-empty-notes']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The guide section itself carries no trust phrases and no sample downloads.
  // (Scoped to .cn-guide: workspace chrome outside this section is not part
  // of this landing copy.)
  const guideText = (await page.locator('.cn-guide').textContent())!.toLowerCase();
  for (const banned of BANNED_PHRASES) {
    expect(guideText).not.toContain(banned);
  }
  await expect(page.locator('.cn-guide a[href^="/examples/"], .cn-guide [download], .cn-guide [href$=".txt"]')).toHaveCount(0);
  // Detail stays in closed <details>.
  await expect(page.locator('.cn-technical:not([open])')).toHaveCount(2);

  // Steps quote the real controls and the plain-text artefact.
  const steps = page.locator('.cn-steps');
  await expect(steps).toContainText('Credit items (Reason, Qty, Amount)');
  await expect(steps).toContainText('Build Credit Note');
  await expect(steps).toContainText('Issuer');
  await expect(steps).toContainText('Client');
  await expect(steps).toContainText('Currency');
  await expect(steps).toContainText('credit-note-YYYY-MM-DD.txt');
  await expect(steps).toContainText('Print / Save as PDF');

  // Worked example carries the probe-verified document and totals.
  const example = page.locator('section[aria-labelledby="worked-example"]');
  await expect(example).toContainText('Merrick Print Co');
  await expect(example).toContainText('Alder Café Ltd');
  await expect(example).toContainText('Duplicate Charge Refund      x1     USD 120.00');
  await expect(example).toContainText('Returned damaged stock       x2     USD 90.50');
  await expect(example).toContainText('TOTAL: USD 220.00');
  await expect(example).toContainText('credit-note-2026-12-15.txt');

  // Counting rules carry the verified qty/amount coercions and the sum-only total.
  const counting = page.locator('section[aria-labelledby="how-credit-lines-are-counted"]');
  await expect(counting).toContainText('no tax rate, tax amount or subtotal line');
  await expect(counting).toContainText('reads as 1');
  await expect(counting).toContainText('reads as 0');
  await expect(counting).toContainText('Item');
  await expect(counting).toContainText('USD 220.00');
  await expect(counting).toContainText('eur');

  // Technical details open to the verified rounding and length behaviour.
  const details = page.locator('.cn-technical');
  await expect(details.nth(0).locator('summary')).toContainText('Layout and rounding details');
  await details.nth(0).locator('summary').click();
  await expect(details.nth(0)).toContainText('0.005');
  await expect(details.nth(0)).toContainText('EUR 0.01');
  await expect(details.nth(0)).toContainText('395 bytes');
  await expect(details.nth(0)).toContainText('28 characters');

  // Limits state the empty-build behaviour and the missing fields honestly.
  const limits = page.locator('section[aria-labelledby="limits-and-empty-notes"]');
  await expect(limits).toContainText('CREDIT NOTE (0 item(s))');
  await expect(limits).toContainText('TOTAL: USD 0.00');
  await expect(limits).toContainText('no credit note number');
  await expect(limits).toContainText('no tax rate or tax amount');
  await expect(limits).toContainText('does not add, split out or check any tax');
  await expect(limits).toContainText('debit-note mode');

  // Probe fixtures are the exact documents the landing quotes (date aside):
  // worked example is 395 dated bytes, empty note is 224.
  const worked = await datedFixture('worked-example.txt');
  expect(Buffer.byteLength(worked, 'utf8')).toBe(395);
  expect(worked).toContain('TOTAL: USD 220.00');
  const empty = await datedFixture('empty.txt');
  expect(Buffer.byteLength(empty, 'utf8')).toBe(224);
  expect(empty).toContain('TOTAL: USD 0.00');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Credit Note Builder', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('credit-note worked example replays through the real controls: exact text preview and 395-byte download', async ({ page }) => {
  test.setTimeout(90_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.goto(ROUTE);
  await buildCreditNote(page, {
    business: 'Merrick Print Co',
    customer: 'Alder Café Ltd',
    currency: 'USD',
    items: 'Duplicate Charge Refund | 1 | 120\nReturned damaged stock | 2 | 45.25\nPostage credit | 1 | 9.50',
  });
  await expectDocument(page, 'worked-example.txt', 'CREDIT NOTE (3 item(s))');
  const downloaded = await downloadDocument(page, 'worked-example.txt');
  expect(downloaded.length).toBe(395);
  expect(downloaded.toString('utf8')).toContain('TOTAL: USD 220.00');

  expect(uploads).toEqual([]);
});

test('credit-note with every field empty still builds a zero-item note instead of refusing', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(ROUTE);
  // Landing stage: items box empty, Issuer/Client blank, Currency USD.
  // One Build click opens the workspace and runs with those values.
  await page.getByRole('button', { name: ACTION, exact: true }).click();
  await expectDocument(page, 'empty.txt', 'CREDIT NOTE (0 item(s))');
  const downloaded = await downloadDocument(page, 'empty.txt');
  expect(downloaded.length).toBe(224);
});

test('credit-note coerces malformed lines as coded: qty 0 reads as 1, negatives read as 0, blank reason reads as Item', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(ROUTE);
  await buildCreditNote(page, {
    business: 'Edge Issuer',
    customer: 'Edge Client',
    currency: 'usd',
    items: 'ZeroQty | 0 | 10\nNegativeQty | -2 | 10\nNegativePrice | 3 | -5\nOnlyName\n| 4 | 25\nFractional | 2.5 | 10\n\nExtraParts | 2 | 10 | ignored',
  });
  await expectDocument(page, 'edges.txt', 'CREDIT NOTE (7 item(s))');
  const output = page.locator('[data-wb-output] pre');
  await expect(output).toContainText('ZeroQty                      x1     USD 10.00');
  await expect(output).toContainText('NegativeQty                  x0     USD 0.00');
  await expect(output).toContainText('Item                         x4     USD 100.00');
  await expect(output).toContainText('TOTAL: USD 155.00');
  // Lowercase currency input is uppercased in every line.
  await expect(output).not.toContainText('usd');

  // A cleared Currency field falls back to USD in the processor.
  await buildCreditNote(page, {
    business: 'I',
    customer: 'C',
    currency: '',
    items: 'Item A | 1 | 10',
  });
  await expectDocument(page, 'empty-currency.txt', 'CREDIT NOTE (1 item(s))');
});

test('credit-note landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for credit-note stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/credit-note/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cn-guide')).toHaveCount(0);
});
