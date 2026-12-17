import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';

// The processor (src/tools/suite/dev-extras.ts: toWords at lines 9-11, the
// dot-case branch at lines 327-334, reached via processDevSuite in
// src/tools/suite/dev-suite.ts lines 94-95) trims the input, inserts a break
// only between [a-z0-9] and [A-Z], splits on runs of whitespace, _, -, . or
// /, lowercases each surviving word with the default toLowerCase(), and joins
// with '.'. That toWords is a duplicated copy of the case-converter split in
// text-suite.ts (lines 4-10), not a shared import. Every expected output
// below was verified by replicating that logic in
// .scratch/dot-case-probe/probe.mjs, including the acronym, digit,
// punctuation, Unicode, multiline, whitespace and empty-input cases.
const ROUTE = '/developer-tools/dot-case/';
const ACTION = 'Convert to dot.case';

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i;

const workedRows = [
  ['getUserName', 'get.user.name'],
  ['User_Profile-Settings page', 'user.profile.settings.page'],
  ['user.profile/settings', 'user.profile.settings'],
  ['version2Update check', 'version2.update.check'],
  ['XMLParser', 'xmlparser'],
  ['__hello--world..', 'hello.world'],
] as const;

// Raw textContent comparison: toContainText would normalise whitespace and
// could hide a stray space or line break in the single-line dotted output.
async function expectExactOutput(page: Page, expected: string) {
  await expect
    .poll(
      () => page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? ''),
      { timeout: 20_000 },
    )
    .toBe(expected);
}

async function fillAndRun(page: Page, input: string) {
  await page.getByLabel('Text to convert').fill(input);
  await page.getByRole('button', { name: ACTION, exact: true }).click();
}

test('dot-case landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/developer-tools/dot-case/');
});

test('dot-case worked examples replay through the real controls with exact output', async ({ page }) => {
  test.setTimeout(90_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.goto(ROUTE);

  for (const [input, expected] of workedRows) {
    await fillAndRun(page, input);
    await expectExactOutput(page, expected);
  }

  // Text result with Copy output and no download link inside the output.
  await expect(page.getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-output] a[download]')).toHaveCount(0);

  // Only a lowercase/digit-to-uppercase join is a break, so an acronym run
  // fused to a capitalised word stays one segment — but a lowercase letter
  // before the run still breaks.
  await fillAndRun(page, 'parseHTTPServer');
  await expectExactOutput(page, 'parse.httpserver');
  await fillAndRun(page, 'helloWORLD');
  await expectExactOutput(page, 'hello.world');
  await fillAndRun(page, 'the NASA API launched');
  await expectExactOutput(page, 'the.nasa.api.launched');

  // Digits break only when followed by an uppercase letter.
  await fillAndRun(page, 'myVar2Name');
  await expectExactOutput(page, 'my.var2.name');
  await fillAndRun(page, 'API2024Response');
  await expectExactOutput(page, 'api2024.response');
  await fillAndRun(page, 'word2vec');
  await expectExactOutput(page, 'word2vec');
  await fillAndRun(page, 'error code 500');
  await expectExactOutput(page, 'error.code.500');

  // Punctuation outside the split set stays inside its word.
  await fillAndRun(page, 'hello, WORLD!');
  await expectExactOutput(page, 'hello,.world!');
  await fillAndRun(page, "don't stop");
  await expectExactOutput(page, "don't.stop");

  // Newlines are ordinary whitespace separators: multiline input flattens
  // into a single dotted line, and dotted numbers become separate segments.
  await fillAndRun(page, 'helloWorld\nfooBar');
  await expectExactOutput(page, 'hello.world.foo.bar');
  await fillAndRun(page, 'release 2.4.1');
  await expectExactOutput(page, 'release.2.4.1');

  // Default Unicode lowercasing with no locale argument: ß (U+00DF) is
  // unchanged by toLowerCase, İ (U+0130) becomes 'i' + combining dot above
  // (U+0307), and the ASCII-only break fires before 'T' in ÉclairTest but
  // not in ßTest.
  await fillAndRun(page, 'straße ist gut');
  await expectExactOutput(page, 'straße.ist.gut');
  await fillAndRun(page, 'İSTANBUL');
  await expectExactOutput(page, 'i̇stanbul');
  await fillAndRun(page, 'ÉclairTest');
  await expectExactOutput(page, 'éclair.test');
  await fillAndRun(page, 'ßTest');
  await expectExactOutput(page, 'ßtest');

  await expect(page.locator('[data-wb-error]')).toBeHidden();
  expect(uploads).toEqual([]);
});

test('dot-case defines no refusal for empty text: empty, whitespace-only and separator-only input produce empty output', async ({ page }) => {
  await page.goto(ROUTE);

  // Run a non-empty value first so the empty assertions below cannot pass
  // against a stale or never-rendered output.
  await fillAndRun(page, 'helloWorld');
  await expectExactOutput(page, 'hello.world');

  await fillAndRun(page, '');
  await expectExactOutput(page, '');

  await fillAndRun(page, '   ');
  await expectExactOutput(page, '');

  await fillAndRun(page, '__--..//');
  await expectExactOutput(page, '');

  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('dot-case landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for dot-case stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/dot-case/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.dc-section')).toHaveCount(0);
});
