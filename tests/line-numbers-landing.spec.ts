import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';

// The processor (src/tools/suite/text-suite.ts, line-numbers branch) splits on
// /\r?\n/, space-pads each 1-based number to the width of the line count, adds
// two spaces, and joins with \n. Every expected output below was verified by
// replicating that logic in .scratch/line-numbers-probe/probe.mjs, including
// the blank-line, CRLF, padding and empty-input cases.
const ROUTE = '/text-tools/line-numbers/';

const workedInput = [
  'const offline = true;',
  '',
  '  export const ready = offline;',
  '   ',
  'console.log(ready);',
].join('\n');

// '2  ' is the number plus the two-space separator and nothing else; line 4
// keeps its three original spaces after the separator (five spaces total).
const workedOutput = [
  '1  const offline = true;',
  '2  ',
  '3    export const ready = offline;',
  '4     ',
  '5  console.log(ready);',
].join('\n');

// Twelve lines pad to width 2: lines 1-9 carry one leading space, line 12 none
// beyond the number itself.
const twelveOutput = [
  ' 1  Item 1',
  ' 2  Item 2',
  ' 3  Item 3',
  ' 4  Item 4',
  ' 5  Item 5',
  ' 6  Item 6',
  ' 7  Item 7',
  ' 8  Item 8',
  ' 9  Item 9',
  '10  Item 10',
  '11  Item 11',
  '12  Item 12',
].join('\n');

async function runNumberLines(page: Page, input: string) {
  await page.getByLabel('Input text').fill(input);
  await page.getByRole('button', { name: 'Number Lines', exact: true }).click();
}

// toContainText/toHaveText normalise whitespace, which would hide the leading
// pad and trailing spaces this tool exists to produce — compare the raw
// textContent instead.
async function expectExactOutput(page: Page, expected: string) {
  await expect
    .poll(
      () => page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? ''),
      { timeout: 20_000 },
    )
    .toBe(expected);
}

test('line-numbers landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/text-tools\/line-numbers\/$/);
  await expect(page.getByRole('heading', { name: 'Add Line Numbers to Text', level: 1 })).toBeVisible();

  for (const id of ['number-lines', 'worked-example', 'how-numbering-works', 'limits-and-edge-cases']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; there is no example download in the guide.
  const steps = page.locator('.ln-steps');
  await expect(steps).toContainText('Input text');
  await expect(steps).toContainText('Number Lines');
  await expect(steps).toContainText('Copy output');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // The worked example carries the probe-verified before/after lines exactly,
  // including the trailing spaces on the numbered blank lines.
  const figures = page.locator('.ln-example figure pre');
  expect(await figures.nth(0).textContent()).toBe(workedInput);
  expect(await figures.nth(1).textContent()).toBe(workedOutput);
  await expect(page.locator('section[aria-labelledby="how-numbering-works"]')).toContainText('Blank lines are numbered');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('final line break adds a numbered blank line');

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.ln-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('600 lines');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('120,000 characters');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Add Line Numbers to Text', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('line-numbers worked example replays through the real controls with exact output', async ({ page }) => {
  test.setTimeout(90_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.goto(ROUTE);
  await runNumberLines(page, workedInput);
  await expectExactOutput(page, workedOutput);

  // Twelve lines switch the pad width to 2, so single digits gain a leading space.
  await runNumberLines(page, Array.from({ length: 12 }, (_, i) => `Item ${i + 1}`).join('\n'));
  await expectExactOutput(page, twelveOutput);

  // CRLF input: the textarea hands the processor LF-normalised text, and the
  // processor joins with \n in any case (see the probe for the direct CRLF case).
  await runNumberLines(page, 'alpha\r\n\r\nbeta\r\ngamma');
  await expectExactOutput(page, ['1  alpha', '2  ', '3  beta', '4  gamma'].join('\n'));

  // Already-numbered text is not stripped or reformatted: it gains a second
  // number and the two-space separator, never a "1." style prefix.
  await runNumberLines(page, '1. first\n2. second');
  await expectExactOutput(page, '1  1. first\n2  2. second');

  await expect(page.locator('[data-wb-error]')).toBeHidden();
  expect(uploads).toEqual([]);
});

test('line-numbers defines no refusal for empty text: it returns one numbered blank line', async ({ page }) => {
  await page.goto(ROUTE);
  await runNumberLines(page, '');
  await expectExactOutput(page, '1  ');
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('line-numbers landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for line-numbers stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/line-numbers/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ln-section')).toHaveCount(0);
});
