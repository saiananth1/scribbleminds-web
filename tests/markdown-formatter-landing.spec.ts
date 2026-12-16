import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/text-extras.ts lines 158-173) chains, in
// order: CRLF pairs to LF; a leading spaces/tabs run containing a tab to
// exactly two spaces; a line-start -, * or + marker plus following
// whitespace to "- " (leading indent preserved); 3+ newlines down to 2;
// a line-splitting map that pads a heading following text with a newline
// on BOTH neighbours (yielding two blank lines before such a heading,
// and none after any heading); then a whole-document trim. There is no
// fenced-code awareness, so every rule also fires inside code fences.
// Every expected value below comes from
// tests/fixtures/examples/markdown-formatter/cases.json, verified by
// replicating that logic verbatim in
// .scratch/markdown-formatter-probe/probe.mjs (24/24 cases OK). The CRLF
// case is function-level only (live: false): a browser textarea
// normalises line endings to LF, so only LF cases replay through the
// textbox. The meta line is constant for every case, so the exact-output
// poll below is the discriminator between consecutive cases.
const ROUTE = '/text-tools/markdown-formatter/';
const META = 'Normalized lists, heading spacing, and blank lines.';

interface MarkdownCase {
  name: string;
  input: string;
  live: boolean;
  meta: string;
  text: string;
  note?: string;
}

async function loadCases(): Promise<MarkdownCase[]> {
  return JSON.parse(
    await readFile(fileURLToPath(new URL('./fixtures/examples/markdown-formatter/cases.json', import.meta.url)), 'utf8'),
  ) as MarkdownCase[];
}

async function runMarkdownFormatter(page: Page, input: string) {
  // Jelly label for the single textarea (id "input") is exactly "Input text"
  // (FIELD_LABELS_JELLY in src/tools/suite/registry.ts). Run via [data-wb-run].
  await page.getByRole('textbox', { name: 'Input text', exact: true }).fill(input);
  await page.locator('[data-wb-run]').click();
}

// Raw textContent, not toContainText: whitespace normalisation would hide
// the doubled blank lines, preserved trailing spaces and tab-derived
// indentation, and an empty expected output cannot pass on the placeholder
// that is present before the first run renders a <pre>.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const pre = document.querySelector('[data-wb-output] pre');
    return pre ? pre.textContent : null;
  });
}

async function expectExactCase(page: Page, expected: MarkdownCase) {
  await expect
    .poll(async () => (await page.locator('[data-wb-meta]').textContent())?.trim() ?? null, { timeout: 20_000 })
    .toBe(expected.meta);
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected.text);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('markdown-formatter landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/text-tools/markdown-formatter/');
});

test('markdown-formatter fixture cases replay through the real controls with exact meta and output', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  const cases = await loadCases();

  // The CRLF case is a function-level fixture only; it is never replayed
  // through the textarea (which normalises line endings to LF).
  const functionOnly = cases.filter((c) => !c.live);
  expect(functionOnly.map((c) => c.name)).toEqual(['crlf-normalised']);
  for (const c of functionOnly) {
    expect(c.note ?? '').toContain('Function-level only');
  }

  await page.goto(ROUTE);

  // LF live cases: worked example, heading spacing (including the doubled
  // blank line and the missing after-heading blank), blank-line collapse,
  // marker normalisation, tab indentation, trailing spaces, both fenced-
  // code cases, emphasis passthrough, the line-start asterisk and spaced
  // rule mangling, untouched ordered list / table / setext / HTML lines,
  // document-edge trim, and empty input.
  for (const expected of cases.filter((c) => c.live)) {
    await runMarkdownFormatter(page, expected.input);
    await expectExactCase(page, expected);
  }

  // Text result: Copy output is offered and no download link is produced.
  await runMarkdownFormatter(page, cases.find((c) => c.name === 'worked-example')!.input);
  await expectExactCase(page, cases.find((c) => c.name === 'worked-example')!);
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  expect(uploads).toEqual([]);
});

test('markdown-formatter landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for markdown-formatter stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/markdown-formatter/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.mf-section')).toHaveCount(0);
});
