import { expectCompactLanding, expectPublicGuide } from './public-guide';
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

test('line-counter landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/text-tools/line-counter/');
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
