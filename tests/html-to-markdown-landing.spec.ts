import { expectPublicGuide } from './public-guide';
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

test('html-to-markdown landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/text-tools\/html-to-markdown\/$/);
  await expect(page.getByRole('heading', { name: 'HTML to Markdown', level: 1 })).toBeVisible();

  for (const id of ['convert-html', 'worked-examples', 'element-rules', 'limits-and-edge-cases']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; there is no example download in the guide.
  const steps = page.locator('.hm-steps');
  await expect(steps).toContainText('HTML markup');
  await expect(steps).toContainText('Import .html file');
  await expect(steps).toContainText('Convert to Markdown');
  await expect(steps).toContainText('Copy output');
  await expect(steps).toContainText('Download converted.md');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // Worked examples carry the probe-verified before/after text exactly.
  const figures = page.locator('.hm-example figure pre');
  expect(await figures.nth(0).textContent()).toBe(quarterlyInput);
  expect(await figures.nth(1).textContent()).toBe(quarterlyOutput);
  expect(await figures.nth(2).textContent()).toBe(codeInput);
  expect(await figures.nth(3).textContent()).toBe(codeOutput);

  // The element-rules table carries the probed conversions, including the
  // lossy ones (images gone, script text kept, no pipe tables).
  const ruleRows = await page.locator('.hm-table tbody tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
  expect(ruleRows).toHaveLength(15);
  expect(ruleRows[0]).toEqual(['<h1> to <h6>', '# to ######', expect.stringContaining('One # per level')]);
  expect(ruleRows[6]?.[1]).toBe('`whole block`');
  expect(ruleRows[9]).toEqual(['<img>', 'Nothing', expect.stringContaining('alt text do not appear')]);
  expect(ruleRows[13]?.[0]).toBe('<script> and <style>');
  expect(ruleRows[13]?.[1]).toBe('Their text stays');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('NameScoreAda9Bo7');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('Only four entities are decoded');

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.hm-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('- Outer oneInner one');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('600 lines');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('120,000 characters');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'HTML to Markdown', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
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
