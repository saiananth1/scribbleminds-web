import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';

// The processor (src/tools/suite/calc-extras.ts, scientific-calculator
// branch) reads the single 'input' textarea, evaluates it with a small
// recursive-descent parser (no eval) supporting + - * / % ^ (right
// associative), unary signs, parentheses, decimal and exponent numbers,
// the constants pi and e, and exactly these functions: sin cos tan asin
// acos atan sqrt abs ln log exp — where log is base ten and ln is base e.
// Trig takes radian input and the inverse functions return radians. The
// parser also accepts the word-processor signs × ÷ − π and strips commas
// before parsing. There is NO factorial operator, NO ! postfix, NO history
// and NO degree mode: the registry description phrase about factorials
// and history is not implemented, so nothing below asserts it. Valid runs
// return meta `${expr} = ${result}` and rows Expression / Result /
// Rounded (4dp) (toFixed(4)) / Formatted (Intl en-US, max 8 fraction
// digits, so thousands group). Empty input throws the enter-an-expression
// message, non-finite results (such as 1/0) throw the not-finite message,
// and bad syntax (such as an unclosed parenthesis) throws a parser
// message. Registry default label is 'Input text' with action
// 'Scientific Calculator'. Expected outputs below follow the three Try
// example chips in the tool's interface.astro, whose arithmetic is exact
// in doubles (12+1=13, 2+3=5, 98/7=14).
const ROUTE = '/utilities-tools/scientific-calculator/';
const SUBTITLE =
  'Type any expression with trig, logs, powers and roots into one box and read the exact result with rounded copies below.';
const EMPTY_ERROR = 'Enter an expression like 2*(3+4)^2 or sqrt(144)+sin(pi/2).';
const NONFINITE_ERROR = 'Result is not a finite number (division by zero?).';
const UNCLOSED_ERROR = 'Missing closing parenthesis.';

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

const WORKED = [
  { expr: 'sqrt(144)+sin(pi/2)', result: '13', rounded: '13.0000', formatted: '13' },
  { expr: 'log(100)+ln(e^3)', result: '5', rounded: '5.0000', formatted: '5' },
  { expr: '2*(3+4)^2/7', result: '14', rounded: '14.0000', formatted: '14' },
] as const;

// Role locators only: the key map table repeats the same function names.
// The Input text field is primary; if it is hidden behind the landing
// stage, the first run click opens the workspace, after which the field is
// visible to fill. [data-wb-run] avoids the action name the guide text
// also quotes.
const inputField = (page: Page) => page.getByLabel('Input text', { exact: true });
const runButton = (page: Page) => page.locator('[data-wb-run]');

async function runExpression(page: Page, expr: string) {
  if (!(await inputField(page).isVisible())) {
    await runButton(page).click();
    await expect(inputField(page)).toBeVisible();
  }
  await inputField(page).fill(expr);
  await runButton(page).click();
}

async function metaText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-meta]')?.textContent?.trim() ?? null);
}

async function outputRows(page: Page): Promise<string[][]> {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

async function expectWorkedOutput(page: Page, entry: (typeof WORKED)[number]) {
  await expect.poll(() => metaText(page), { timeout: 20_000 }).toBe(`${entry.expr} = ${entry.result}`);
  await expect
    .poll(() => outputRows(page), { timeout: 20_000 })
    .toEqual([
      ['Expression', entry.expr],
      ['Result', entry.result],
      ['Rounded (4dp)', entry.rounded],
      ['Formatted', entry.formatted],
    ]);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('scientific-calculator bespoke landing presents the worked-arithmetic composition and matches page metadata', async ({
  page,
}) => {
  const response = await page.goto(ROUTE);
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Scientific Calculator');
  await expect(page).toHaveTitle(/Scientific Calculator/);
  await expectPublicGuide(page);

  const guide = page.locator('.tool-marketing-stack');
  await expect(guide.locator('.sub-lead')).toHaveText(SUBTITLE);

  // The bespoke composition: a worked ledger, a key map table, an answer
  // anatomy, limits, and decisions — instead of the standard how-to with
  // screenshot, related grid, strengths and guides.
  await expect(guide.locator('section.sc-worked')).toBeVisible();
  await expect(guide.locator('.sc-card')).toHaveCount(3);
  for (const entry of WORKED) {
    const card = guide.locator('.sc-card', { hasText: entry.expr });
    await expect(card).toBeVisible();
    await expect(card).toContainText(entry.result);
    await expect(card).toContainText('Rounded (4dp)');
    await expect(card).toContainText(entry.rounded);
  }

  const keys = guide.locator('section.sc-keys');
  await expect(keys).toBeVisible();
  await expect(keys).toContainText('sin(');
  await expect(keys).toContainText('log(');
  await expect(keys).toContainText('pi');
  await expect(keys).toContainText('*pi/180');

  await expect(guide.locator('section.sc-answer')).toContainText('Rounded (4dp)');
  await expect(guide.locator('section.sc-limits')).toBeVisible();

  const decisions = guide.locator('section.guide-options');
  await expect(decisions).toBeVisible();
  await expect(decisions.locator('a')).toHaveCount(3);
  await expect(decisions.locator('a[href="/utilities-tools/quadratic-solver/"]')).toHaveCount(1);
  await expect(decisions.locator('a[href="/utilities-tools/factorial-calculator/"]')).toHaveCount(1);
  await expect(decisions.locator('a[href="/utilities-tools/percentage-calculator/"]')).toHaveCount(1);

  // Standard sections are gone from this page.
  await expect(guide.locator('.landing-howto, .workspace-shot')).toHaveCount(0);
  await expect(guide.locator('.landing-related, .landing-strengths, .landing-guides')).toHaveCount(0);
  await expect(guide.locator('a[download], details:not(.faq-item)')).toHaveCount(0);

  // FAQ entries still drive the FAQPage schema, so they must match it with
  // the first answer open.
  await expect(guide.locator('section.faq-section')).toBeVisible();
  await expect(guide.locator('.faq-item')).toHaveCount(4);
  await expect(guide.locator('.faq-item').first()).toHaveAttribute('open', '');

  const heading = await page.getByRole('heading', { level: 1 }).innerText();
  const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
  expect(new URL(canonical!, page.url()).pathname).toBe(ROUTE);
  const schema = page.locator('script[type="application/ld+json"]');
  const [app, faq] = JSON.parse((await schema.textContent())!)['@graph'];
  expect(app).toMatchObject({
    '@type': 'WebApplication',
    name: heading,
    url: canonical,
    description: SUBTITLE,
    isAccessibleForFree: true,
  });
  expect(app).not.toHaveProperty('aggregateRating');
  const entries = await guide.locator('.faq-item').evaluateAll((items) =>
    items.map((item) => ({
      name: item.querySelector('summary')!.textContent!.trim(),
      acceptedAnswer: { text: item.querySelector('.faq-answer p')!.textContent },
    })),
  );
  expect(faq).toMatchObject({ '@type': 'FAQPage', mainEntity: entries });

  const copy = await guide.innerText();
  expect(copy.split(/\s+/).length).toBeLessThanOrEqual(900);
  expect(copy).not.toMatch(BANNED_PHRASES);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('scientific-calculator replay: the three worked expressions produce their exact meta lines and result rows', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto(ROUTE);
  for (const entry of WORKED) {
    await runExpression(page, entry.expr);
    await expectWorkedOutput(page, entry);
  }
});

test('scientific-calculator refusals: empty, non-finite and unclosed entries ask for correction with no result rows', async ({
  page,
}) => {
  await page.goto(ROUTE);

  await runExpression(page, '');
  await expect(page.locator('[data-wb-error]')).toHaveText(EMPTY_ERROR);
  await expect(page.locator('[data-wb-output] table')).toHaveCount(0);

  await runExpression(page, '1/0');
  await expect(page.locator('[data-wb-error]')).toHaveText(NONFINITE_ERROR);
  await expect(page.locator('[data-wb-output] table')).toHaveCount(0);

  await runExpression(page, '2*(3+4');
  await expect(page.locator('[data-wb-error]')).toHaveText(UNCLOSED_ERROR);
  await expect(page.locator('[data-wb-output] table')).toHaveCount(0);
});

test('scientific-calculator landing reflows at tablet and desktop widths without horizontal scroll', async ({
  page,
}) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for scientific-calculator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/scientific-calculator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.sc-worked, .sc-card')).toHaveCount(0);
});
