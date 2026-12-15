import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
// Installed Playwright types lag the runtime option; timers must keep
// advancing or the workbench stage never opens.
async function installFrozenClock(page: Page, time: string) {
  await (page.clock.install as (options: { time: Date; shouldAdvanceTime: boolean }) => Promise<void>)({
    time: new Date(time),
    shouldAdvanceTime: true,
  });
}

// The processor (src/tools/suite/design-suite.ts, border-radius-generator
// branch) always writes four pixel values in Top-Left, Top-Right,
// Bottom-Right, Bottom-Left order:
//   `border-radius: ${tl}px ${tr}px ${br}px ${bl}px;`
// with each corner Math.max(0, Math.round(...)) and 16 as the fallback.
// It never collapses equal values, never writes a slash (elliptical) form
// and never writes a percent unit. Every expected line below comes from
// tests/fixtures/examples/border-radius-generator/cases.json, written by
// replicating that branch in .scratch/border-radius-generator-probe/probe.mjs.
// The processor-only cases (live:false — negative clamping, fractional
// rounding, non-numeric fallback) are documented there, not replayed.
const ROUTE = '/design-tools/border-radius-generator/';
const ACTION = 'Generate Radius';
const TITLE = 'CSS Border Radius Generator';

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

const casesFile = fileURLToPath(new URL('./fixtures/examples/border-radius-generator/cases.json', import.meta.url));

interface BrgInput {
  tl: number | string;
  tr: number | string;
  br: number | string;
  bl: number | string;
}

interface BrgCase {
  name: string;
  input: BrgInput;
  expected: string;
  collapsed: string;
  format: string;
  live: boolean;
}

async function loadCases(): Promise<BrgCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: BrgCase[] };
  return book.cases;
}

function byName(cases: BrgCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. On the landing
// stage only the primary Top-Left field shows; Top-Right, Bottom-Right and
// Bottom-Left are secondary fields hidden until the first Generate Radius
// click opens the workspace, so open the stage first and wait for the
// spinbuttons to show before touching them.
const topLeftField = (page: Page) => page.getByRole('spinbutton', { name: 'Top-Left (px)', exact: true });
const topRightField = (page: Page) => page.getByRole('spinbutton', { name: 'Top-Right (px)', exact: true });
const bottomRightField = (page: Page) => page.getByRole('spinbutton', { name: 'Bottom-Right (px)', exact: true });
const bottomLeftField = (page: Page) => page.getByRole('spinbutton', { name: 'Bottom-Left (px)', exact: true });
const generateButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function generate(page: Page, input: BrgInput) {
  await topLeftField(page).fill(String(input.tl));
  if (!(await topRightField(page).isVisible())) {
    await generateButton(page).click();
    await expect(topRightField(page)).toBeVisible();
  }
  await topRightField(page).fill(String(input.tr));
  await bottomRightField(page).fill(String(input.br));
  await bottomLeftField(page).fill(String(input.bl));
  await generateButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation could hide a
// spacing slip in the four-value assembly or the trailing semicolon.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectExactOutput(page: Page, entry: BrgCase) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(entry.expected);
  // This branch returns the CSS line as both meta and code text.
  await expect(page.locator('[data-wb-meta]')).toHaveText(entry.expected);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('border-radius-generator landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = byName(await loadCases());
  const workedNames = [
    'defaults all 16',
    'symmetric uniform 24',
    'symmetric diagonal pairs 20 8 20 8',
    'asymmetric 20 8 0 12',
    'top corners only 32 32 0 0',
    'zero corners all square',
  ];

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/design-tools\/border-radius-generator\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['generate-radius', 'worked-examples', 'how-the-radius-is-written', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and output; there is no example download.
  const steps = page.locator('.brg-steps');
  await expect(steps).toContainText('Top-Left (px)');
  await expect(steps).toContainText('Top-Right (px)');
  await expect(steps).toContainText('Bottom-Right (px)');
  await expect(steps).toContainText('Bottom-Left (px)');
  await expect(steps).toContainText(ACTION);
  await expect(steps).toContainText('Copy output');
  await expect(steps).toContainText('border-radius: 16px 16px 16px 16px;');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);

  // The worked examples carry the probe-verified CSS lines exactly.
  const snippets = await page.locator('.brg-snippet').evaluateAll((codes) => codes.map((code) => code.textContent ?? ''));
  expect(snippets).toEqual(workedNames.map((name) => cases.get(name)!.expected));

  // Assembly rows state the verified order and the no-slash/no-percent rule.
  const assembly = page.locator('section[aria-labelledby="how-the-radius-is-written"]');
  await assembly.scrollIntoViewIfNeeded();
  await expect(assembly).toContainText('border-radius: 40px 20px / 20px 40px;');
  await expect(assembly).toContainText('never writes a slash');
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('999px 999px 999px 999px');
  await expect(limits).toContainText('160px by 84px');

  // Technical detail stays in a closed disclosure; collapsed equivalents are
  // stated there as hand-written equivalents, not tool output.
  const details = page.locator('.brg-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await details.locator('summary').click();
  await expect(details).toContainText('border-radius: 16px;');
  await expect(details).toContainText('border-radius: 20px 8px;');
  await expect(details).toContainText('throws no error');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('border-radius-generator replay with starting values: all four corners at 16px', async ({ page }) => {
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  await page.goto(ROUTE);
  // Default case: every field starts at 16. One click on the landing stage
  // runs it and opens the workspace.
  await generateButton(page).click();
  const entry = byName(await loadCases()).get('defaults all 16')!;
  await expectExactOutput(page, entry);
});

test('border-radius-generator replay: symmetric, asymmetric, top-only, zero and large corners produce the exact CSS line', async ({ page }) => {
  test.setTimeout(120_000);
  await installFrozenClock(page, '2026-05-20T12:00:00Z');
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = (await loadCases()).filter((entry) => entry.live);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await generate(page, entry.input);
    await expectExactOutput(page, entry);
    // The tool never emits the elliptical slash form or a percent unit,
    // even for the large-value case.
    expect(entry.expected).not.toContain('/');
    expect(entry.expected).not.toContain('%');
  }

  // Code text result: Copy output is offered and no download link is shown.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  expect(uploads).toEqual([]);
});

test('border-radius-generator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for border-radius-generator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/border-radius-generator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.brg-section')).toHaveCount(0);
});
