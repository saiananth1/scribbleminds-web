import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/text-suite.ts, find-replace branch) is:
//   const find = String(values.find || '');
//   const replace = String(values.replace || '');
//   if (!find) return { text: input };
//   if (useRegex) return { text: input.replace(new RegExp(find, ignoreCase ? 'gi' : 'g'), replace) };
//   if (values.ignoreCase) {
//     const escaped = find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
//     return { text: input.replace(new RegExp(escaped, 'gi'), replace) };
//   }
//   return { text: input.split(find).join(replace) };
// There is no whole-word toggle and no meta is returned in any branch, so the
// meta line stays hidden and the output is the replaced text only.
// Every expected value below comes from tests/fixtures/examples/find-replace/cases.json,
// verified by replicating that logic verbatim in .scratch/find-replace-probe/probe.mjs:
// split/join inserts the replacement exactly as typed, while the two
// String.replace branches interpret $$, $&, $`, $', $n and $<name>.
const ROUTE = '/text-tools/find-replace/';

interface ReplaceCase {
  name: string;
  input: string;
  find: string;
  replace: string;
  regex: boolean;
  ignoreCase: boolean;
  text: string;
}

async function loadCases(): Promise<ReplaceCase[]> {
  return JSON.parse(
    await readFile(fileURLToPath(new URL('./fixtures/examples/find-replace/cases.json', import.meta.url)), 'utf8'),
  ) as ReplaceCase[];
}

function sourceText(page: Page) {
  return page.getByLabel('Source text', { exact: true });
}

function findBox(page: Page) {
  return page.getByRole('textbox', { name: 'Find', exact: true });
}

function replaceBox(page: Page) {
  return page.getByRole('textbox', { name: 'Replace with', exact: true });
}

function regexBox(page: Page) {
  return page.getByRole('checkbox', { name: 'Treat Find as regular expression', exact: true });
}

function ignoreCaseBox(page: Page) {
  return page.getByRole('checkbox', { name: 'Case-insensitive', exact: true });
}

// On the landing stage only Source text shows; Find, Replace with and both
// checkboxes are secondary fields. The first Replace All click opens the
// workspace (and runs with an empty Find), after which they are visible.
async function openWorkspace(page: Page) {
  if (!(await findBox(page).isVisible())) {
    await page.getByRole('button', { name: 'Replace All', exact: true }).click();
  }
  await expect(findBox(page)).toBeVisible();
  await expect(replaceBox(page)).toBeVisible();
  await expect(regexBox(page)).toBeVisible();
  await expect(ignoreCaseBox(page)).toBeVisible();
}

async function runReplace(page: Page, expected: ReplaceCase) {
  await sourceText(page).fill(expected.input);
  await findBox(page).fill(expected.find);
  await replaceBox(page).fill(expected.replace);
  await regexBox(page).setChecked(expected.regex);
  await ignoreCaseBox(page).setChecked(expected.ignoreCase);
  await page.getByRole('button', { name: 'Replace All', exact: true }).click();
}

// Raw textContent, not toContainText: replaced text may span lines and carry
// literal backslashes that whitespace normalisation would hide.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const pre = document.querySelector('[data-wb-output] pre');
    return pre ? pre.textContent : null;
  });
}

async function expectReplace(page: Page, expected: ReplaceCase) {
  await expect
    .poll(async () => page.locator('[data-wb-status]').textContent(), { timeout: 20_000 })
    .toContain('Done');
  // The branch returns { text } only: no meta is ever shown for this tool.
  await expect(page.locator('[data-wb-meta]')).toBeHidden();
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected.text);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('find-replace landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/text-tools\/find-replace\/$/);
  await expect(page.getByRole('heading', { name: 'Find & Replace Text', level: 1 })).toBeVisible();

  for (const id of ['replace-in-source-text', 'worked-examples', 'how-matching-and-replacement-work', 'limits-and-edge-cases']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and the staged landing behaviour; no downloads.
  const steps = page.locator('.fr-steps');
  await expect(steps).toContainText('Source text');
  await expect(steps).toContainText('Replace All');
  await expect(steps).toContainText('Treat Find as regular expression');
  await expect(steps).toContainText('Case-insensitive');
  await expect(steps).toContainText('replaced text only');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // The worked table carries the probe-verified results exactly, including the
  // $$5 contrast between split/join (literal) and regex mode (one $).
  const guideRows = await page.locator('.fr-table tbody tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('td')].map((cell) => cell.textContent?.trim() ?? '')),
  );
  expect(guideRows).toEqual([
    ['Hello world! Hello again.', 'Hello → Hi', 'Neither checkbox', 'Hi world! Hi again.'],
    ['Draft draft DRAFT', 'draft → final', 'Case-insensitive', 'final final final'],
    ['Smith, John', '(\\w+), (\\w+) → $2, $1', 'Treat Find as regular expression', 'John, Smith'],
    ['Total 5 due', '5 → $$5', 'Neither checkbox', 'Total $$5 due'],
    ['Total 5 due', '\\d+ → $$5', 'Treat Find as regular expression', 'Total $5 due'],
    ['x HELLO y hello', 'hello → [$&]', 'Case-insensitive', 'x [HELLO] y [hello]'],
  ]);
  await expect(page.locator('section[aria-labelledby="how-matching-and-replacement-work"]')).toContainText(
    'With neither checkbox selected, none of this happens',
  );
  await expect(page.locator('section[aria-labelledby="how-matching-and-replacement-work"]')).toContainText('$2oo');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('There is no whole-word option');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('category');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('Empty Find changes nothing');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('no summary line, count, highlight or diff');

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.fr-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('input.split(find).join(replace)');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('new RegExp(find');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('600 lines');
  expect(await details.evaluate((el) => el.textContent ?? '')).toContain('120,000 characters');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Find & Replace Text', isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('find-replace worked examples replay through the real controls with exact text and no meta line', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.goto(ROUTE);
  await openWorkspace(page);

  for (const expected of await loadCases()) {
    await runReplace(page, expected);
    await expectReplace(page, expected);
  }

  // Text result: Copy output is offered and no download link is produced.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  expect(uploads).toEqual([]);
});

test('find-replace defines no refusal for an empty Find: it returns the source text unchanged', async ({ page }) => {
  await page.goto(ROUTE);
  await openWorkspace(page);

  // Empty Find in plain mode: source text back, whatever Replace with holds.
  await runReplace(page, {
    name: 'empty-find-plain',
    input: 'Keep this text',
    find: '',
    replace: 'replacement that must not appear',
    regex: false,
    ignoreCase: false,
    text: 'Keep this text',
  });

  // Empty Find with both checkboxes on: the RegExp is never built, so the
  // replacement is never inserted and no error is shown.
  await runReplace(page, {
    name: 'empty-find-both-checkboxes',
    input: 'Keep ( this text',
    find: '',
    replace: '(',
    regex: true,
    ignoreCase: true,
    text: 'Keep ( this text',
  });

  // A Find that matches nothing likewise returns the source text unchanged.
  await runReplace(page, {
    name: 'no-match',
    input: 'nothing to change here',
    find: 'absent phrase',
    replace: 'X',
    regex: false,
    ignoreCase: false,
    text: 'nothing to change here',
  });
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('find-replace rejects an invalid regex pattern instead of replacing', async ({ page }) => {
  await page.goto(ROUTE);
  await openWorkspace(page);

  await sourceText(page).fill('abc');
  await findBox(page).fill('(');
  await replaceBox(page).fill('X');
  await regexBox(page).setChecked(true);
  await ignoreCaseBox(page).setChecked(false);
  await page.getByRole('button', { name: 'Replace All', exact: true }).click();

  await expect.poll(async () => page.locator('[data-wb-error]').textContent(), { timeout: 20_000 }).toContain(
    'Invalid regular expression',
  );
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-status]')).toContainText('Check input');
});

test('find-replace landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for find-replace stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/find-replace/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.fr-section')).toHaveCount(0);
});
