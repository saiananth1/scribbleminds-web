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


// Brand base hex is the only field, so every replay sets it explicitly and
// the asserted outputs do not depend on the clock. The page clock is still
// installed with shouldAdvanceTime so the workbench timers (debounced live
// runs, stage transitions) keep advancing. Expected outputs were verified
// by replicating the slug === 'palette-generator' branch of
// src/tools/suite/design-suite.ts in
// .scratch/palette-generator-probe/probe.mjs.
const ROUTE = '/design-tools/palette-generator/';

async function setBase(page: Page, value: string) {
  const input = page.locator('input[name="base"]');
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

async function generateFromLanding(page: Page, value: string) {
  // Brand base hex is the primary (only) field, so it is settable on the
  // landing stage before the first run click opens the workspace. If the
  // stage hides it, open the workspace first and wait for visibility.
  const input = page.locator('input[name="base"]');
  try {
    await input.waitFor({ state: 'visible', timeout: 3000 });
    await setBase(page, value);
    await page.locator('[data-wb-run]').click();
  } catch {
    await page.locator('[data-wb-run]').click();
    await input.waitFor({ state: 'visible' });
    await setBase(page, value);
    await page.locator('[data-wb-run]').click();
  }
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

test('palette-generator landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/design-tools\/palette-generator\/$/);
  await expect(page.getByRole('heading', { name: 'Color Tint & Shade Scale Generator', level: 1 })).toBeVisible();

  for (const id of ['generate-palette', 'worked-examples', 'how-mixing-works', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real control and outputs; there is no example download.
  const steps = page.locator('.pg-steps');
  await expect(steps).toContainText('Brand base hex');
  await expect(steps).toContainText('Generate Palette');
  await expect(steps).toContainText('#2251ff');
  await expect(steps).toContainText('5-step tonal ramp from #2251FF');
  await expect(steps).toContainText('Stop/HEX');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // Worked examples carry the probe-verified full hex sequences.
  const examples = page.locator('section[aria-labelledby="worked-examples"]');
  await expect(examples).toContainText('#D7E0FF');
  await expect(examples).toContainText('#91A8FF');
  await expect(examples).toContainText('#2251FF');
  await expect(examples).toContainText('#1635A6');
  await expect(examples).toContainText('#0B1A52');
  await expect(examples).toContainText('#A6A6A6');
  await expect(examples).toContainText('#525252');
  await expect(examples).toContainText('#E8E8E8');
  await expect(examples).toContainText('#292929');

  // The five fixed stops and their mix fractions from the code.
  const mixed = page.locator('section[aria-labelledby="how-mixing-works"]');
  for (const label of ['100 (Lightest)', '82%', '300 (Tint)', '50%', '500 (Base)', '700 (Shade)', '35%', '900 (Darkest)', '68%']) {
    await expect(mixed).toContainText(label);
  }

  // Technical detail stays in a closed disclosure; the black-base limit is
  // visible without opening it.
  const details = page.locator('.pg-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(page.locator('section[aria-labelledby="limits-and-errors"]')).toContainText('#000000 therefore produces');
  await details.locator('summary').click();
  await expect(details).toContainText('throws no error');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Color Tint & Shade Scale Generator', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('palette-generator replay with starting values: #2251ff builds the brand ramp', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  // Default case: Brand base hex starts at #2251ff. One click on the landing
  // stage runs it and opens the workspace.
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('5-step tonal ramp from #2251FF');
  expect(await outputRows(page)).toEqual([
    ['Stop', 'HEX'],
    ['100 (Lightest)', '#D7E0FF'],
    ['300 (Tint)', '#91A8FF'],
    ['500 (Base)', '#2251FF'],
    ['700 (Shade)', '#1635A6'],
    ['900 (Darkest)', '#0B1A52'],
  ]);
  await expect(page.locator('[data-wb-output] pre')).toContainText('--color-100: #D7E0FF;');
  await expect(page.locator('[data-wb-output] pre')).toContainText('--color-900: #0B1A52;');
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('palette-generator replay: white #ffffff keeps both tints at #FFFFFF', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  await generateFromLanding(page, '#ffffff');
  await expect(page.locator('[data-wb-meta]')).toHaveText('5-step tonal ramp from #FFFFFF');
  expect(await outputRows(page)).toEqual([
    ['Stop', 'HEX'],
    ['100 (Lightest)', '#FFFFFF'],
    ['300 (Tint)', '#FFFFFF'],
    ['500 (Base)', '#FFFFFF'],
    ['700 (Shade)', '#A6A6A6'],
    ['900 (Darkest)', '#525252'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('palette-generator replay: mid-gray #808080 stays neutral at every stop', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  await generateFromLanding(page, '#808080');
  await expect(page.locator('[data-wb-meta]')).toHaveText('5-step tonal ramp from #808080');
  expect(await outputRows(page)).toEqual([
    ['Stop', 'HEX'],
    ['100 (Lightest)', '#E8E8E8'],
    ['300 (Tint)', '#C0C0C0'],
    ['500 (Base)', '#808080'],
    ['700 (Shade)', '#535353'],
    ['900 (Darkest)', '#292929'],
  ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

// The processor replaces any channel that parses to 0 with the brand
// channel (red 34, green 81, blue 255), so a #000000 base produces the
// #2251FF ramp verbatim instead of a ramp from black (probe-verified in
// .scratch/palette-generator-probe/probe.mjs). The branch throws no error,
// so the picker value converts and no refusal is shown.
test('palette-generator defines a black base as the brand ramp: #000000 falls back per channel', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  await generateFromLanding(page, '#000000');
  await expect(page.locator('[data-wb-meta]')).toHaveText('5-step tonal ramp from #2251FF');
  expect(await outputRows(page)).toEqual([
    ['Stop', 'HEX'],
    ['100 (Lightest)', '#D7E0FF'],
    ['300 (Tint)', '#91A8FF'],
    ['500 (Base)', '#2251FF'],
    ['700 (Shade)', '#1635A6'],
    ['900 (Darkest)', '#0B1A52'],
  ]);
  await expect(page.locator('[data-wb-output] pre')).toContainText('--color-500: #2251FF;');
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('palette-generator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for palette-generator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/palette-generator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.pg-section')).toHaveCount(0);
});
