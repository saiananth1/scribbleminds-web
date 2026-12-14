import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-extras.ts, grid-calculator branch) has no
// refusal path: out-of-range numbers are rounded/clamped and always produce a
// column width, a rows table and a `.grid` CSS block. Expected outputs below
// were verified by replicating that arithmetic exactly in
// .scratch/grid-calculator-probe/probe.mjs. The fixture under
// tests/fixtures/examples/grid-calculator/ is byte-for-byte the CSS text the
// processor returns for the defaults (1200px / 12 columns / 24px gap); it is a
// test asset, not a published example download.
const ROUTE = '/developer-tools/grid-calculator/';
const ACTION = '8px Grid Calculator';
const defaultCss = fileURLToPath(
  new URL('./fixtures/examples/grid-calculator/default.css', import.meta.url),
);

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

async function calculate(
  page: Page,
  values: { container: string; columns: string; gap: string },
) {
  // On the landing stage only the container field shows; Columns and Gap are
  // workspace fields, so open the workspace first when they are hidden.
  const gapField = page.getByLabel('Gap (px)');
  if (!(await gapField.isVisible())) {
    await page.getByRole('button', { name: ACTION, exact: true }).click();
  }
  await page.getByLabel('Container width (px)').fill(values.container);
  await page.getByLabel(/Columns/).fill(values.columns);
  await gapField.fill(values.gap);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

test('grid-calculator landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/developer-tools\/grid-calculator\/$/);
  await expect(page.getByRole('heading', { name: '8px Grid Calculator', level: 1 })).toBeVisible();

  for (const id of ['calculate-a-grid', 'worked-examples', 'how-column-width-is-counted', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.gc-steps');
  await expect(steps).toContainText('Container width (px)');
  await expect(steps).toContainText('Columns');
  await expect(steps).toContainText('Gap (px)');
  await expect(steps).toContainText('8px Grid Calculator');
  await expect(steps).toContainText('Column width');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // Worked examples carry the probe-verified outputs.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('78.00px');
  await expect(examples).toContainText('61.67px');
  await expect(examples).toContainText('188.00px');
  expect((await page.locator('.gc-example pre').textContent()) ?? '').toBe(await readFile(defaultCss, 'utf8'));

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('.gc-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await details.locator('summary').click();
  await expect(details).toContainText('18.83px');
  await expect(details).toContainText('12.6');
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('at least 100px');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: '8px Grid Calculator', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('grid-calculator replay with the defaults: 1200px / 12 columns / 24px gap is 78.00px', async ({ page }) => {
  await page.goto(ROUTE);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('Column width 78.00px at 1200px container.');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Container', '1200px'],
    ['Columns', '12'],
    ['Gap', '24px'],
    ['Column width', '78.00px'],
  ]);
  await expect.poll(async () => (await page.locator('[data-wb-output] pre').textContent()) ?? '').toBe(
    await readFile(defaultCss, 'utf8'),
  );
});

test('grid-calculator replay: 960px / 12 columns / 20px gap is 61.67px', async ({ page }) => {
  await page.goto(ROUTE);
  await calculate(page, { container: '960', columns: '12', gap: '20' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Column width 61.67px at 960px container.');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Container', '960px'],
    ['Columns', '12'],
    ['Gap', '20px'],
    ['Column width', '61.67px'],
  ]);
});

test('grid-calculator replay: out-of-range values are clamped, not refused (80px / 99 columns / -5px gap)', async ({ page }) => {
  await page.goto(ROUTE);
  await calculate(page, { container: '80', columns: '99', gap: '-5' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Column width 4.17px at 100px container.');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Container', '100px'],
    ['Columns', '24'],
    ['Gap', '0px'],
    ['Column width', '4.17px'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('grid-calculator replay: fractional columns round first (12.6 becomes 13 columns, 70.15px)', async ({ page }) => {
  await page.goto(ROUTE);
  await calculate(page, { container: '1200', columns: '12.6', gap: '24' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Column width 70.15px at 1200px container.');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Container', '1200px'],
    ['Columns', '13'],
    ['Gap', '24px'],
    ['Column width', '70.15px'],
  ]);
});

test('grid-calculator defines no refusal: a gap wider than the container yields a negative width, and empty fields clamp to 100px / 1 / 0px', async ({ page }) => {
  await page.goto(ROUTE);
  await calculate(page, { container: '100', columns: '24', gap: '24' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Column width -18.83px at 100px container.');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Container', '100px'],
    ['Columns', '24'],
    ['Gap', '24px'],
    ['Column width', '-18.83px'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  await calculate(page, { container: '', columns: '', gap: '' });
  await expect(page.locator('[data-wb-meta]')).toHaveText('Column width 100.00px at 100px container.');
  expect(await outputRows(page)).toEqual([
    ['Metric', 'Value'],
    ['Container', '100px'],
    ['Columns', '1'],
    ['Gap', '0px'],
    ['Column width', '100.00px'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('grid-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for grid-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/grid-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.gc-section')).toHaveCount(0);
});
