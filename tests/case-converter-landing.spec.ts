import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';

// The processor (src/tools/suite/text-suite.ts, case-converter branch) builds
// eight formats: whole-string upper/lower, a /\w\S*/g title rule, and five
// word modes (camel/pascal/snake/kebab/constant) sharing a toWords split that
// breaks only between [a-z0-9] and [A-Z] and splits on whitespace, _, -, . or
// /. Every expected output below was verified by replicating that logic in
// .scratch/case-converter-probe/probe.mjs, including the apostrophe, acronym,
// punctuation, Unicode, whitespace and empty-input cases.
const ROUTE = '/text-tools/case-converter/';

const workedInput = "hello WORLD_test-case's";

const workedRows = [
  ['UPPERCASE', "HELLO WORLD_TEST-CASE'S"],
  ['lowercase', "hello world_test-case's"],
  ['Title Case', "Hello World_test-case's"],
  ['camelCase', "helloWorldTestCase's"],
  ['PascalCase', "HelloWorldTestCase's"],
  ['snake_case', "hello_world_test_case's"],
  ['kebab-case', "hello-world-test-case's"],
  ['CONSTANT_CASE', "HELLO_WORLD_TEST_CASE'S"],
] as const;

// Show all formats: eight labelled lines in processor order, each label
// padded so the value starts after 15 characters.
const workedAll = [
  `UPPERCASE:     ${workedRows[0][1]}`,
  `lowercase:     ${workedRows[1][1]}`,
  `Title Case:    ${workedRows[2][1]}`,
  `camelCase:     ${workedRows[3][1]}`,
  `PascalCase:    ${workedRows[4][1]}`,
  `snake_case:    ${workedRows[5][1]}`,
  `kebab-case:    ${workedRows[6][1]}`,
  `CONSTANT_CASE: ${workedRows[7][1]}`,
].join('\n');

const emptyAll = [
  'UPPERCASE:     ',
  'lowercase:     ',
  'Title Case:    ',
  'camelCase:     ',
  'PascalCase:    ',
  'snake_case:    ',
  'kebab-case:    ',
  'CONSTANT_CASE: ',
].join('\n');

// toContainText/toHaveText normalise whitespace, which would hide the label
// padding and the preserved whitespace this tool produces — compare the raw
// textContent instead.
async function expectExactOutput(page: Page, expected: string) {
  await expect
    .poll(
      () => page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? ''),
      { timeout: 20_000 },
    )
    .toBe(expected);
}

async function fillAndSelect(page: Page, input: string, mode: string) {
  await page.getByLabel('Input text').fill(input);
  await page.getByLabel('Target case', { exact: true }).selectOption(mode);
}

test('case-converter landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/text-tools\/case-converter\/$/);
  await expect(page.getByRole('heading', { name: 'Case Converter', level: 1 })).toBeVisible();

  for (const id of ['convert-case', 'worked-example', 'how-each-mode-works', 'limits-and-edge-cases']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; there is no example download in the guide.
  const steps = page.locator('.cc-steps');
  await expect(steps).toContainText('Input text');
  await expect(steps).toContainText('Convert Case');
  await expect(steps).toContainText('Target case');
  await expect(steps).toContainText('Copy output');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // The Target case list is exactly the default plus the eight formats the
  // processor maps — no sentence, alternating, random or inverse option.
  const modeValues = await page.locator('select[name="mode"] option').evaluateAll((options) =>
    options.map((option) => (option as HTMLOptionElement).value),
  );
  expect(modeValues).toEqual(['all', 'upper', 'lower', 'title', 'camel', 'pascal', 'snake', 'kebab', 'constant']);

  // The worked example carries the probe-verified input and all eight outputs
  // in the table, cell for cell.
  const figure = page.locator('.cc-example figure pre');
  expect(await figure.textContent()).toBe(workedInput);
  const rows = page.locator('.cc-table tbody tr');
  await expect(rows).toHaveCount(workedRows.length);
  for (const [index, [label, output]] of workedRows.entries()) {
    expect(await rows.nth(index).locator('th').textContent()).toBe(label);
    expect(await rows.nth(index).locator('td').textContent()).toBe(output);
  }
  await expect(page.locator('section[aria-labelledby="how-each-mode-works"]')).toContainText('Title Case');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('No sentence, alternating, random or inverse case');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('Acronyms are normalised, not preserved');

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.cc-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('600 lines');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('120,000 characters');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('Empty and whitespace-only text');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Case Converter', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('case-converter worked example replays through the real controls with exact output per mode', async ({ page }) => {
  test.setTimeout(90_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.goto(ROUTE);

  // The first Convert Case run (default target: Show all formats) opens the
  // workspace where Target case is shown; each selection then re-runs live.
  await page.getByLabel('Input text').fill(workedInput);
  await page.getByRole('button', { name: 'Convert Case', exact: true }).click();
  await expectExactOutput(page, workedAll);

  const singleModes: ReadonlyArray<readonly [string, string]> = [
    ['upper', workedRows[0][1]],
    ['lower', workedRows[1][1]],
    ['title', workedRows[2][1]],
    ['camel', workedRows[3][1]],
    ['pascal', workedRows[4][1]],
    ['snake', workedRows[5][1]],
    ['kebab', workedRows[6][1]],
    ['constant', workedRows[7][1]],
  ];
  for (const [mode, expected] of singleModes) {
    await page.getByLabel('Target case', { exact: true }).selectOption(mode);
    await expectExactOutput(page, expected);
  }

  // Title Case lowercases acronyms after the first letter and capitalises
  // small words; the word modes normalise each word the same way.
  await fillAndSelect(page, 'the NASA API launched', 'title');
  await expectExactOutput(page, 'The Nasa Api Launched');
  await page.getByLabel('Target case', { exact: true }).selectOption('camel');
  await expectExactOutput(page, 'theNasaApiLaunched');

  // Only a lowercase/digit-to-uppercase transition is a word break in the
  // word modes, so XMLParser stays one word and loses its inner capital.
  await fillAndSelect(page, 'helloWorld XMLParser', 'camel');
  await expectExactOutput(page, 'helloWorldXmlparser');
  await page.getByLabel('Target case', { exact: true }).selectOption('snake');
  await expectExactOutput(page, 'hello_world_xmlparser');

  // Punctuation outside the split set stays inside its word.
  await fillAndSelect(page, 'hello, WORLD!', 'snake');
  await expectExactOutput(page, 'hello,_world!');

  // Dots and slashes split words but do not restart Title Case capitals.
  await fillAndSelect(page, 'file.name/path/to thing', 'title');
  await expectExactOutput(page, 'File.name/path/to Thing');

  // Repeated and leading separators vanish in the word modes, while Title
  // Case leaves the whole chunk's interior untouched apart from case.
  await fillAndSelect(page, '__hello--world..', 'title');
  await expectExactOutput(page, '__hello--world..');
  await page.getByLabel('Target case', { exact: true }).selectOption('camel');
  await expectExactOutput(page, 'helloWorld');

  // Default Unicode mapping with no locale argument: ß becomes SS.
  await fillAndSelect(page, 'straße ist gut', 'upper');
  await expectExactOutput(page, 'STRASSE IST GUT');

  // Title Case must start at an ASCII word character, so the accented first
  // letters stay lower and the following ASCII letter is capitalised.
  await fillAndSelect(page, 'éclair über cool', 'title');
  await expectExactOutput(page, 'éClair üBer Cool');

  await expect(page.locator('[data-wb-error]')).toBeHidden();
  expect(uploads).toEqual([]);
});

test('case-converter defines no refusal for empty text: single formats are empty and Show all formats prints empty labels', async ({ page }) => {
  await page.goto(ROUTE);
  await page.getByLabel('Input text').fill('');
  await page.getByRole('button', { name: 'Convert Case', exact: true }).click();
  await expectExactOutput(page, emptyAll);
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  await page.getByLabel('Target case', { exact: true }).selectOption('upper');
  await expectExactOutput(page, '');

  // Whitespace-only input is preserved by the whole-string modes but has no
  // words for the word modes.
  await page.getByLabel('Input text').fill('   ');
  await expectExactOutput(page, '   ');
  await page.getByLabel('Target case', { exact: true }).selectOption('camel');
  await expectExactOutput(page, '');

  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('case-converter landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for case-converter stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/case-converter/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cc-section')).toHaveCount(0);
});
