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

  const comparison = page.locator('.tool-comparison table');
  await expect(comparison).toContainText('02138 stays a string');
  await expect(comparison).toContainText('Data row → 2D array');
  await expect(page.locator('.tool-limitations')).toContainText('120,000 characters');

  // Bespoke landing sections: every guide heading is focusable for the
  // "On this page" links, and the example explains the settings it used.
  for (const id of ['messy-example-title', 'convert-steps-title', 'fix-the-paste-title', 'settings-shapes-title', 'tool-limitations-title']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('main')).toContainText('messy table like this one');
  await expect(page.locator('main')).toContainText('paste lands wrong, fix one setting at a time');
  await expect(page.locator('.cj-tsv-pair')).toContainText('00123');
  await expect(page.locator('.cj-tsv-pair')).toContainText('"score": 98');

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

  // Inference is per cell: leading-zero codes stay text, standalone 0 and 0.5 become numbers.
  await page.getByLabel('CSV / TSV input').fill(['code,zero,dec', '00123,0,0.5'].join('\n'));
  await page.getByRole('button', { name: 'Convert to JSON', exact: true }).click();
  await expect(output).toContainText('"code": "00123"');
  await expect(output).toContainText('"zero": 0');
  await expect(output).toContainText('"dec": 0.5');

  // With type inference off, the same cells stay text.
  await page.getByLabel('CSV / TSV input').fill(exampleCsv);
  await page.getByLabel('Type inference').selectOption('off');
  await page.getByRole('button', { name: 'Convert to JSON', exact: true }).click();
  await expect(output).toContainText('"score": "98"');
  await expect(output).toContainText('"active": "true"');

  expect(uploads).toEqual([]);
});

test('csv-to-json landing fix recipes replay through the real controls', async ({ page }) => {
  await page.goto('/data-tools/csv-to-json/');
  const output = page.locator('[data-wb-output] pre');

  async function run(csv: string, opts: { delimiter?: string; headers?: string; dynamicTyping?: string } = {}) {
    await page.getByLabel('CSV / TSV input').fill(csv);
    await page.getByLabel('Delimiter').selectOption(opts.delimiter ?? 'auto');
    await page.getByLabel('First row').selectOption(opts.headers ?? 'yes');
    await page.getByLabel('Type inference').selectOption(opts.dynamicTyping ?? 'on');
    await page.getByRole('button', { name: 'Convert to JSON', exact: true }).click();
  }

  // Spreadsheet paste: tabs auto-detected, the comma in the name is not a delimiter.
  await run('id\tname\tscore\n00123\tAlice, A.\t98');
  await expect(output).toContainText('"id": "00123"');
  await expect(output).toContainText('"name": "Alice, A."');
  await expect(output).toContainText('"score": 98');
  await expect(page.locator('main')).toContainText('Parsed 1 record(s) using Tab delimiter.');

  // A quoted comma on line one can mislead auto-detect; choosing Semicolon fixes it.
  await run('"a,b";name\n"x,y";Bob');
  await expect(output).toContainText('"a,b;name": "x,y;Bob"');
  await run('"a,b";name\n"x,y";Bob', { delimiter: ';' });
  await expect(output).toContainText('"a,b": "x,y"');
  await expect(output).toContainText('"name": "Bob"');

  // Type inference is per cell and quotes do not protect a value from it.
  await run('a,b,c,d,e,f\n"42",True,null,2026-01-15,1e3,0.5');
  await expect(output).toContainText('"a": 42');
  await expect(output).toContainText('"b": "True"');
  await expect(output).toContainText('"c": "null"');
  await expect(output).toContainText('"d": "2026-01-15"');
  await expect(output).toContainText('"e": 1000');
  await expect(output).toContainText('"f": 0.5');

  // Leading-zero protection is only for digit-only codes: 0 and 0.5 (even 00.5) become numbers.
  await run('a,b,c,d,e\n0,0.5,00,00.5,01');
  await expect(output).toContainText('"a": 0');
  await expect(output).toContainText('"b": 0.5');
  await expect(output).toContainText('"c": "00"');
  await expect(output).toContainText('"e": "01"');

  // Duplicate headers keep the last column; extra cells are dropped in header mode.
  await run('id,id,name\n1,2,Ann,EXTRA\n3');
  await expect(output).toContainText('"id": 2');
  await expect(output).not.toContainText('EXTRA');
  await expect(output).toContainText('"id": ""');

  // Data-row mode keeps every row as an array, still with per-cell inference.
  await run('00123,Alice,98', { headers: 'no' });
  await expect(output).toContainText('"00123"');
  await expect(output).toContainText('98');
});
