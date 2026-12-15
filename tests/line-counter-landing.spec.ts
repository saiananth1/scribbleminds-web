import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/text-extras.ts line 12 + line-counter branch at 58-61) is:
//   const lines = input ? input.split(/\r?\n/) : [];
//   const nonEmpty = lines.filter((l) => l.trim() !== '').length;
//   meta: `${lines.length} line(s)`
//   rows: [['Metric','Count'],['Total lines',...],['Non-empty lines',...],
//          ['Empty lines', String(lines.length - nonEmpty)],
//          ['Longest line (chars)', String(lines.reduce((m,l)=>Math.max(m,l.length),0))]]
// Every expected value below comes from tests/fixtures/examples/line-counter/cases.json,
// verified by replicating that logic verbatim in .scratch/line-counter-probe/probe.mjs.
// The split keeps the final empty segment, so a trailing break adds one Empty line;
// whitespace-only lines count as Empty; longest is a UTF-16 length only (no line text
// or number, so ties are indistinguishable). CRLF / lone-CR cases are function-level
// only (live: false in the fixture): a browser textarea normalises line endings, so
// only LF cases are replayed through the textbox.
const ROUTE = '/text-tools/line-counter/';

interface LineCase {
  name: string;
  input: string;
  live: boolean;
  meta: string;
  rows: string[][];
  note?: string;
}

async function loadCases(): Promise<LineCase[]> {
  return JSON.parse(
    await readFile(fileURLToPath(new URL('./fixtures/examples/line-counter/cases.json', import.meta.url)), 'utf8'),
  ) as LineCase[];
}

async function runLineCounter(page: Page, input: string) {
  // Jelly label for the single textarea (id "input") is exactly "Input text"
  // (FIELD_LABELS_JELLY in src/tools/suite/registry.ts). Run via [data-wb-run].
  await page.getByRole('textbox', { name: 'Input text', exact: true }).fill(input);
  await page.locator('[data-wb-run]').click();
}

async function outputRows(page: Page) {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
}

async function expectCount(page: Page, expected: LineCase) {
  await expect
    .poll(async () => (await page.locator('[data-wb-meta]').textContent())?.trim() ?? null, { timeout: 20_000 })
    .toBe(expected.meta);
  // Poll rows too: consecutive cases can share a meta shape while rows lag a render.
  await expect.poll(async () => outputRows(page), { timeout: 20_000 }).toEqual(expected.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('line-counter landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/text-tools\/line-counter\/$/);
  await expect(page.getByRole('heading', { name: 'Line Counter', level: 1 })).toBeVisible();

  for (const id of ['count-lines', 'worked-example', 'how-lines-are-counted', 'limits-and-edge-cases']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and row labels; there is no example download.
  const steps = page.locator('.lc-steps');
  await expect(steps).toContainText('Input text');
  await expect(steps).toContainText('Line Counter');
  await expect(steps).toContainText('6 line(s)');
  await expect(steps).toContainText('Longest line (chars)');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // The annotated worked example carries the probe-verified split exactly.
  const guideRows = await page.locator('.lc-lines-table tbody tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
  expect(guideRows).toEqual([
    ['1', 'Buy milk', '8', 'Non-empty'],
    ['2', 'Buy eggs', '8', 'Non-empty'],
    ['3', '(blank)', '0', 'Empty'],
    ['4', 'Buy bread and butter', '20', 'Non-empty — longest'],
    ['5', '(three spaces)', '3', 'Empty'],
    ['6', 'Buy tea', '7', 'Non-empty'],
  ]);
  await expect(page.locator('section[aria-labelledby="worked-example"]')).toContainText('Total lines 6, Non-empty lines 4, Empty lines 2');
  await expect(page.locator('section[aria-labelledby="worked-example"]')).toContainText('7 line(s)');
  await expect(page.locator('section[aria-labelledby="worked-example"]')).toContainText('final empty part');
  await expect(page.locator('section[aria-labelledby="how-lines-are-counted"]')).toContainText('Wrapping on screen does not make new lines');
  await expect(page.locator('section[aria-labelledby="how-lines-are-counted"]')).toContainText('wc -l');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('Empty lines');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('lone carriage return');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('0 line(s)');

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.lc-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('input.split(/\\r?\\n/)');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain("l.trim() !== ''");
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('Math.max(m, l.length)');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('alpha\\r\\nbeta\\r\\n');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('UTF-16 code units');
  // The trailing-break wording lives in the visible sections, not only the details.
  await expect(page.locator('section[aria-labelledby="how-lines-are-counted"]')).toContainText('trailing break leaves a final empty part');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Line Counter', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('line-counter fixture cases replay through the real controls with exact meta and rows', async ({ page }) => {
  test.setTimeout(90_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  const cases = await loadCases();

  // CRLF and lone-CR cases are function-level fixtures only; they are never
  // replayed through the textarea (which normalises line endings to LF).
  const functionOnly = cases.filter((c) => !c.live);
  expect(functionOnly.map((c) => c.name)).toEqual(['crlf-trailing', 'crlf-no-trailing', 'lone-cr-not-a-break']);
  for (const c of functionOnly) {
    expect(c.note ?? '').toContain('Function-level only');
  }

  await page.goto(ROUTE);

  // LF-only live cases: single line, trailing breaks, whitespace-only lines,
  // tabbed and emoji lines, tie, empty, only-newlines and the worked example.
  for (const expected of cases.filter((c) => c.live)) {
    await runLineCounter(page, expected.input);
    await expectCount(page, expected);
  }

  await expect(page.locator('[data-wb-error]')).toBeHidden();
  expect(uploads).toEqual([]);
});

test('line-counter landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for line-counter stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/line-counter/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.lc-section')).toHaveCount(0);
});
