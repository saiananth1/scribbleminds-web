import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/dev-suite.ts, conventional-commit branch at
// lines 695-703) builds exactly one header line:
//   `${type}${scope ? `(${scope})` : ''}${breaking ? '!' : ''}: ${subject}`
// with scope and subject trimmed, an 'Enter a commit subject.' refusal for a
// blank subject, and no body, footer, meta line or trailing newline. Every
// expected header below comes from tests/fixtures/examples/conventional-commit/cases.json,
// written by replicating that branch in .scratch/conventional-commit-probe/probe.mjs.
// The two processor-only cases (live:false — an empty type fallback and a
// subject longer than the field maxlength) are documented there, not replayed.
const ROUTE = '/developer-tools/conventional-commit/';
const ACTION = 'Format Commit';
const TITLE = 'Conventional Commit Message Builder';
const ERROR_TEXT = 'Enter a commit subject.';
const casesFile = fileURLToPath(new URL('./fixtures/examples/conventional-commit/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface CcInput {
  type: string;
  scope: string;
  subject: string;
  breaking: boolean;
}

interface CcCase {
  name: string;
  input: CcInput;
  expected: string | null;
  error: string | null;
  format: string;
  live: boolean;
}

async function loadCases(): Promise<CcCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: CcCase[] };
  return book.cases;
}

function byName(cases: CcCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. On the landing
// stage only the primary Short summary field shows; Commit type, Scope and
// Breaking change are secondary fields hidden until the first Format Commit
// click opens the workspace, so open the stage first and wait for the
// combobox signal before touching them.
const typeSelect = (page: Page) => page.getByRole('combobox', { name: 'Commit type', exact: true });
const scopeField = (page: Page) => page.getByRole('textbox', { name: 'Scope (optional)', exact: true });
const subjectField = (page: Page) => page.getByRole('textbox', { name: 'Short summary', exact: true });
const breakingBox = (page: Page) => page.getByRole('checkbox', { name: 'Breaking change (!)', exact: true });
const formatButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function format(page: Page, input: CcInput) {
  await subjectField(page).fill(input.subject);
  if (!(await typeSelect(page).isVisible())) {
    await formatButton(page).click();
    await expect(typeSelect(page)).toBeVisible();
  }
  await typeSelect(page).selectOption(input.type);
  await scopeField(page).fill(input.scope);
  if (input.breaking) {
    await breakingBox(page).check();
  } else {
    await breakingBox(page).uncheck();
  }
  await formatButton(page).click();
}

// Raw textContent, not toContainText: whitespace normalisation could hide a
// spacing slip in the ": " separator or the "!" placement.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectExactOutput(page: Page, entry: CcCase) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(entry.expected);
  // The branch returns code text with no meta line, so no meta row is shown.
  await expect(page.locator('[data-wb-meta]')).toBeHidden();
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('conventional-commit landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/developer-tools/conventional-commit/');
});

test('conventional-commit replay: every type, scope on/off, breaking on/off and trimming edges produce the exact header', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = (await loadCases()).filter((entry) => entry.live && entry.expected !== null);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await format(page, entry.input);
    await expectExactOutput(page, entry);
  }

  // Code text result: Copy output is offered, no meta line, no download link.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  await expect(page.locator('[data-wb-meta]')).toBeHidden();
  expect(uploads).toEqual([]);
});

test('conventional-commit refuses an empty or whitespace-only summary with the exact error', async ({ page }) => {
  const cases = byName(await loadCases());

  await page.goto(ROUTE);
  for (const name of ['empty subject refused', 'whitespace-only subject refused']) {
    const entry = cases.get(name)!;
    await format(page, entry.input);
    await expect(page.locator('[data-wb-error]')).toBeVisible();
    await expect(page.locator('[data-wb-error]')).toHaveText(ERROR_TEXT);
  }
});

test('conventional-commit landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for conventional-commit stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/conventional-commit/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.cc-section')).toHaveCount(0);
});
