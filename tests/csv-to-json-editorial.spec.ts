import { expect, test } from '@playwright/test';

const exampleCsv = ['id,name,city,score,active', '00123,"Alice, A.",New York,98,true', '0456,Bob,Tokyo,,false'].join('\n');

test('csv-to-json landing has distinct SEO metadata, a worked example, aligned FAQs, and 320px layout', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/data-tools/csv-to-json/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page).toHaveTitle(/CSV to JSON Converter — Headers, TSV & Type Inference/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    /Convert CSV\/TSV to JSON locally: auto-detect comma, tab, semicolon or pipe, map the header row to object keys, and infer numbers and booleans\./,
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/data-tools\/csv-to-json\/$/);
  await expect(page.getByRole('heading', { name: 'Online CSV & TSV to JSON Converter' })).toBeVisible();

  const example = page.locator('.tool-example');
  await expect(example).toContainText('"id": "00123"');
  await expect(example).toContainText('"score": 98');
  await expect(example).toContainText('"score": ""');

  const app = await page.goto('/app/csv-to-json/');
  expect(app?.status()).toBe(200);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
});

test('csv-to-json worked example replays through the real controls', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.goto('/data-tools/csv-to-json/');
  await page.getByLabel('CSV / TSV input').fill(exampleCsv);
  await page.getByRole('button', { name: 'Convert to JSON', exact: true }).click();
  const output = page.locator('[data-wb-output] pre');
  await expect(output).toContainText('"id": "00123"');
  await expect(output).toContainText('"name": "Alice, A."');
  await expect(output).toContainText('"score": 98');
  await expect(output).toContainText('"active": true');
  await expect(output).toContainText('"score": ""');
  await expect(page.locator('main')).toContainText('Parsed 2 record(s) using "," delimiter.');

  // With type inference off, the same cells stay text.
  await page.getByLabel('Type inference').selectOption('off');
  await page.getByRole('button', { name: 'Convert to JSON', exact: true }).click();
  await expect(output).toContainText('"score": "98"');
  await expect(output).toContainText('"active": "true"');

  expect(uploads).toEqual([]);
});
