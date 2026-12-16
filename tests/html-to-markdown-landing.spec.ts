import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/text-suite.ts, html-to-markdown branch) is a
// hand-rolled chained-regex htmlToMarkdown: headings, strong/b, em/i, code,
// links, li, p, br, then a generic tag strip, four entity decodes
// (&amp; &lt; &gt; &quot;), \n{3,} collapse and trim. There is no Turndown or
// DOM parser involved and no options. Every expected output below comes from
// tests/fixtures/examples/html-to-markdown/cases.json, produced by copying
// that function verbatim into .scratch/html-to-markdown-probe/probe.mjs —
// Node string replacement is the same code path the browser runs.
const ROUTE = '/text-tools/html-to-markdown/';
const META = 'Converted HTML to clean Markdown.';

interface MarkdownCase {
  name: string;
  input: string;
  text: string;
}

async function loadCases(): Promise<MarkdownCase[]> {
  return JSON.parse(
    await readFile(fileURLToPath(new URL('./fixtures/examples/html-to-markdown/cases.json', import.meta.url)), 'utf8'),
  ) as MarkdownCase[];
}

const quarterlyInput = [
  '<h2>Quarterly Update for Acme</h2>',
  '<p>Sales grew <strong>18 percent</strong> this quarter and the <em>new onboarding flow</em> shipped.</p>',
  '<p>Read the <a href="https://example.org/reports/q3">full Q3 report</a> or run <code>npm run build</code> locally.</p>',
  '<ul><li>Launch in Berlin</li><li>Hire two engineers</li></ul>',
].join('\n');

const quarterlyOutput = [
  '## Quarterly Update for Acme',
  '',
  'Sales grew **18 percent** this quarter and the *new onboarding flow* shipped.',
  '',
  'Read the [full Q3 report](https://example.org/reports/q3) or run `npm run build` locally.',
  '',
  '- Launch in Berlin',
  '- Hire two engineers',
].join('\n');

const codeInput = ['<pre><code>const x = 1;', 'console.log(x);</code></pre>'].join('\n');
const codeOutput = ['`const x = 1;', 'console.log(x);`'].join('\n');

async function runConvert(page: Page, input: string) {
  await page.getByLabel('HTML markup').fill(input);
  await page.getByRole('button', { name: 'Convert to Markdown', exact: true }).click();
}

// toContainText/toHaveText normalise whitespace, which would hide the blank
// lines and glued-together runs this converter produces — compare the raw
// textContent instead.
async function expectExactOutput(page: Page, expected: string) {
  await expect
    .poll(
      () => page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? ''),
      { timeout: 20_000 },
    )
    .toBe(expected);
}

test('html-to-markdown landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/text-tools/html-to-markdown/');
});

test('html-to-markdown worked and probed examples replay through the real controls with exact output', async ({ page }) => {
  test.setTimeout(180_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  const cases = await loadCases();
  expect(cases.length).toBeGreaterThanOrEqual(15);
  const byName = new Map(cases.map((c) => [c.name, c]));
  // The landing's two worked examples are replayed first, verbatim.
  expect(byName.get('quarterly')).toMatchObject({ input: quarterlyInput, text: quarterlyOutput });
  expect(byName.get('codeBlock')).toMatchObject({ input: codeInput, text: codeOutput });

  await page.goto(ROUTE);

  for (const c of cases) {
    await runConvert(page, c.input);
    await expectExactOutput(page, c.text);
    await expect(page.locator('[data-wb-meta]')).toHaveText(META);
  }

  await expect(page.locator('[data-wb-error]')).toBeHidden();
  expect(uploads).toEqual([]);
});

test('html-to-markdown defines no refusal for empty input, and keeps script/style text as the code defines', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(ROUTE);

  // Empty input: the regex chain returns '', the branch still reports its
  // meta line, and no error message is defined for this tool. Poll the meta
  // (set only when a result renders) so the empty output is not read early.
  await runConvert(page, '');
  await expect
    .poll(() => page.evaluate(() => document.querySelector('[data-wb-meta]')?.textContent ?? ''), { timeout: 20_000 })
    .toBe(META);
  await expectExactOutput(page, '');
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // Tags are stripped but their text remains: script and style contents land
  // in the output and glue to the following paragraph, exactly as probed.
  const cases = await loadCases();
  const scriptCase = cases.find((c) => c.name === 'scriptStyleComment')!;
  await runConvert(page, scriptCase.input);
  await expectExactOutput(page, scriptCase.text);
  expect(scriptCase.text).toBe('Keep me\n\nconsole.log("script text");p { color: red; }And me');
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('html-to-markdown landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for html-to-markdown stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/html-to-markdown/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.hm-section')).toHaveCount(0);
});
