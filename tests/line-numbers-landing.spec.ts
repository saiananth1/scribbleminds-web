import { expectCompactLanding, expectPublicGuide } from './public-guide';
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

test('line-numbers landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/text-tools/line-numbers/');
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
