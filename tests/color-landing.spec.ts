import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
// Installed Playwright types lag the runtime option; timers must keep
// advancing or the workbench stage never opens.
async function installFrozenClock(page: Page, time: string) {
  await (page.clock.install as (options: { time: Date; shouldAdvanceTime: boolean }) => Promise<void>)({
    time: new Date(time),
    shouldAdvanceTime: true,
  });
}


// The converter has no date input: every replay sets Color explicitly, so
// the asserted outputs do not depend on the clock. The page clock is still
// installed with shouldAdvanceTime so the workbench timers (debounced live
// runs, stage transitions) keep advancing. Expected outputs were verified
// by replicating the slug === 'color' branch of
// src/tools/suite/design-extras.ts in
// .scratch/color-converter-probe/probe.mjs.
const ROUTE = '/design-tools/color/';

async function setColor(page: Page, value: string) {
  const input = page.locator('input[name="color"]');
  try {
    await input.fill(value);
  } catch {
    // Fall through to setting the control directly below.
  }
  if ((await input.inputValue()).toLowerCase() !== value.toLowerCase()) {
    await input.evaluate((el, v) => {
      (el as HTMLInputElement).value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, value);
  }
  await expect(input).toHaveValue(value);
}

async function convertFromLanding(page: Page, value: string) {
  // Color is the primary (only) field, so it is settable on the landing
  // stage before the first run click opens the workspace.
  await setColor(page, value);
  await page.locator('[data-wb-run]').click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

test('color landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/design-tools\/color\/$/);
  await expect(page.getByRole('heading', { name: 'Color Converter', level: 1 })).toBeVisible();

  for (const id of ['convert-color', 'worked-examples', 'how-conversion-works', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and outputs; there is no example download.
  const steps = page.locator('.cc-steps');
  await expect(steps).toContainText('Color');
  await expect(steps).toContainText('Color Converter');
  await expect(steps).toContainText('#2251ff');
  await expect(steps).toContainText('Format/Value');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // Worked examples carry the probe-verified outputs for every format.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('#2251ff');
  await expect(examples).toContainText('rgb(34, 81, 255)');
  await expect(examples).toContainText('hsl(227, 100%, 57%)');
  await expect(examples).toContainText('87%, 68%, 0%, 0%');
  await expect(examples).toContainText('rgb(255, 0, 0)');
  await expect(examples).toContainText('hsl(0, 100%, 50%)');
  await expect(examples).toContainText('rgb(128, 128, 128)');
  await expect(examples).toContainText('hsl(0, 0%, 50%)');
  await expect(examples).toContainText('0%, 0%, 0%, 100%');

  // The full output list from the code, in table order.
  const converted = page.locator('section[aria-labelledby="how-conversion-works"]');
  for (const label of ['HEX', 'RGB', 'RGBA (opaque)', 'HSL', 'CMYK (approx.)', 'On white', 'On black']) {
    await expect(converted).toContainText(label);
  }

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.cc-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('Enter a hex color like #2251ff.');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Color Converter', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('color replay with starting values: #2251ff converts to brand blue in every format', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  // Default case: Color starts at #2251ff. One click on the landing stage
  // runs it and opens the workspace.
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('#2251ff');
  expect(await outputRows(page)).toEqual([
    ['Format', 'Value'],
    ['HEX', '#2251ff'],
    ['RGB', 'rgb(34, 81, 255)'],
    ['RGBA (opaque)', 'rgba(34, 81, 255, 1)'],
    ['HSL', 'hsl(227, 100%, 57%)'],
    ['CMYK (approx.)', '87%, 68%, 0%, 0%'],
    ['On white contrast', '5.69:1'],
    ['On black contrast', '3.69:1'],
  ]);
  await expect(page.locator('[data-wb-output] pre')).toContainText('--color: #2251ff;');
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('color replay: pure red #ff0000 converts to rgb(255, 0, 0) and hsl(0, 100%, 50%)', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  await convertFromLanding(page, '#ff0000');
  await expect(page.locator('[data-wb-meta]')).toHaveText('#ff0000');
  expect(await outputRows(page)).toEqual([
    ['Format', 'Value'],
    ['HEX', '#ff0000'],
    ['RGB', 'rgb(255, 0, 0)'],
    ['RGBA (opaque)', 'rgba(255, 0, 0, 1)'],
    ['HSL', 'hsl(0, 100%, 50%)'],
    ['CMYK (approx.)', '0%, 100%, 100%, 0%'],
    ['On white contrast', '4.00:1'],
    ['On black contrast', '5.25:1'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('color replay: gray #808080 has zero HSL saturation and 50% CMYK key', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  await convertFromLanding(page, '#808080');
  await expect(page.locator('[data-wb-meta]')).toHaveText('#808080');
  expect(await outputRows(page)).toEqual([
    ['Format', 'Value'],
    ['HEX', '#808080'],
    ['RGB', 'rgb(128, 128, 128)'],
    ['RGBA (opaque)', 'rgba(128, 128, 128, 1)'],
    ['HSL', 'hsl(0, 0%, 50%)'],
    ['CMYK (approx.)', '0%, 0%, 0%, 50%'],
    ['On white contrast', '3.95:1'],
    ['On black contrast', '5.32:1'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

// The processor throws 'Enter a hex color like #2251ff.' for a #-prefixed
// value that is not 3 or 6 hex digits (probe-verified for #ff000080,
// #f008, #12345 and #gg0000 in .scratch/color-converter-probe/probe.mjs),
// but the picker only ever supplies #rrggbb, so no real control reaches
// that refusal. As code defines it, any picker value converts instead:
// black exercises the CMYK k=1 branch and shows no error.
test('color defines no refusal for a picker value: black converts through the k=1 CMYK branch', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  await convertFromLanding(page, '#000000');
  await expect(page.locator('[data-wb-meta]')).toHaveText('#000000');
  expect(await outputRows(page)).toEqual([
    ['Format', 'Value'],
    ['HEX', '#000000'],
    ['RGB', 'rgb(0, 0, 0)'],
    ['RGBA (opaque)', 'rgba(0, 0, 0, 1)'],
    ['HSL', 'hsl(0, 0%, 0%)'],
    ['CMYK (approx.)', '0%, 0%, 0%, 100%'],
    ['On white contrast', '21.00:1'],
    ['On black contrast', '1.00:1'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('color landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for color stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/color/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cc-section')).toHaveCount(0);
});
