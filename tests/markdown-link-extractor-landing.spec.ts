import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/text-suite.ts lines 421-428, with the suite-wide
// input coercion String(values.input || '') at line 90) is:
//   const links = [...input.matchAll(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g)];
//   meta: `${links.length} Markdown link(s)`
//   rows: [['Label', 'URL'], ...links.map((m) => [m[1], m[2]])]
//   text: links.map((m) => `${m[1]} -> ${m[2]}`).join('\n')
// Every expected value below comes from
// tests/fixtures/examples/markdown-link-extractor/cases.json, verified by
// replicating that branch verbatim in .scratch/markdown-link-extractor-probe/probe.mjs.
// As coded, only inline [label](http(s)://...) destinations match: titles,
// angle-bracket destinations, empty labels, relative/anchor destinations,
// reference-style links, autolinks and bare URLs are all missed, a label ends
// at the first ], a destination ends at the first ), and links inside code
// fences/spans are still extracted. Duplicates are kept in source order.
const ROUTE = '/text-tools/markdown-link-extractor/';
const casesFile = fileURLToPath(new URL('./fixtures/examples/markdown-link-extractor/cases.json', import.meta.url));

interface LinkCase {
  name: string;
  input: string;
  meta: string;
  text: string;
  rows: string[][];
}

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i;

async function loadCases(): Promise<LinkCase[]> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as LinkCase[];
}

function byName(cases: LinkCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

const inputField = (page: Page) => page.getByLabel('Markdown source', { exact: true });
const runButton = (page: Page) => page.locator('[data-wb-run]');

// Staging guard: the Markdown source field is primary, but if it is hidden
// behind the landing stage, the first run click opens the workspace (running
// the empty input, which is then replaced), after which the field is visible.
async function runExtractor(page: Page, input: string) {
  if (!(await inputField(page).isVisible())) {
    await runButton(page).click();
    await expect(inputField(page)).toBeVisible();
  }
  await inputField(page).fill(input);
  await runButton(page).click();
}

// Raw textContent, not toContainText: the text output is one pair per line,
// and whitespace normalisation would hide the line breaks.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function outputRows(page: Page): Promise<string[][]> {
  return page.locator('[data-wb-output] .wb-table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent ?? '')),
  );
}

async function expectLinkCase(page: Page, expected: LinkCase) {
  await expect
    .poll(async () => page.locator('[data-wb-status]').textContent(), { timeout: 20_000 })
    .toContain('Done');
  await expect(page.locator('[data-wb-meta]')).toHaveText(expected.meta);
  // Poll text and rows too: consecutive cases can share a meta shape while
  // the output lags a render.
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected.text);
  await expect.poll(() => outputRows(page), { timeout: 20_000 }).toEqual(expected.rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('markdown-link-extractor landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/text-tools/markdown-link-extractor/');
});

test('markdown-link-extractor replay: every fixture case produces the exact meta, text and rows through the real controls', async ({ page }) => {
  test.setTimeout(240_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.goto(ROUTE);

  for (const expected of await loadCases()) {
    await runExtractor(page, expected.input);
    await expectLinkCase(page, expected);
  }

  // Text result: Copy output is offered and no download link is produced.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  expect(uploads).toEqual([]);
});

test('markdown-link-extractor defines no refusal for empty or link-free source: it returns zero links, a header-only table and empty text', async ({ page }) => {
  const cases = byName(await loadCases());

  await page.goto(ROUTE);

  for (const name of ['empty-input', 'no-links']) {
    const expected = cases.get(name)!;
    await runExtractor(page, expected.input);
    await expectLinkCase(page, expected);
    expect(expected.rows).toEqual([['Label', 'URL']]);
    expect(expected.text).toBe('');
  }
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('markdown-link-extractor landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for markdown-link-extractor stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/markdown-link-extractor/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.mle-section')).toHaveCount(0);
});
