import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/text-suite.ts, lorem-ipsum branch at lines
// 320-337) is NOT random and has no word bank: it holds five fixed sentences
// and rotates through them by index. Sentences mode joins `count` sentences
// (index i mod 5) with single spaces in one block with no newline;
// Paragraphs mode makes exactly 4 sentences per paragraph (paragraph p
// starts at index p mod 5), joins sentences with single spaces and joins
// paragraphs with a blank line. Count is
// Math.max(1, Math.min(30, Number(values.count) || 3)): 99 clamps to 30,
// while 0/empty/non-numeric fall back to 3 (not 1) and a negative clamps to 1.
// The branch returns text only — there is no meta string. Same settings
// therefore repeat exactly; no case here expects a fresh random version.
// Every structural expectation comes from
// tests/fixtures/examples/lorem-ipsum/cases.json, verified by replicating
// that branch in .scratch/lorem-ipsum-probe/probe.mjs, which also records
// the exact sentences-2 sample asserted below.
const ROUTE = '/text-tools/lorem-ipsum/';
const ACTION = 'Generate Lorem';
const TITLE = 'Lorem Ipsum Placeholder Generator';
const casesFile = fileURLToPath(new URL('./fixtures/examples/lorem-ipsum/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i;
const GUIDE_BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local|locally/i;

interface LoremInput {
  unit: string;
  count: string;
}

interface LoremCase {
  name: string;
  input: LoremInput;
  expected: { paragraphs: number; sentencesPerParagraph: number; totalSentences: number; meta: string | null };
  error: string | null;
  live: boolean;
}

interface LoremBook {
  sample: { marked: string; name: string; input: { unit: string; count: number }; text: string; meta: string | null };
  cases: LoremCase[];
}

async function loadBook(): Promise<LoremBook> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as LoremBook;
}

function byName(cases: LoremCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. Count is the
// primary (first number) field, so it shows on the landing stage; Unit is a
// secondary field hidden until the first Generate Lorem click opens the
// workspace, so open the stage first and wait for the combobox signal.
const countField = (page: Page) => page.getByRole('spinbutton', { name: 'Count', exact: true });
const unitSelect = (page: Page) => page.getByRole('combobox', { name: 'Unit', exact: true });
const generateButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function ensureWorkspace(page: Page) {
  if (!(await unitSelect(page).isVisible())) {
    await generateButton(page).click();
    await expect(unitSelect(page)).toBeVisible();
  }
}

async function generate(page: Page, input: LoremInput) {
  await ensureWorkspace(page);
  await countField(page).fill(input.count);
  await unitSelect(page).selectOption(input.unit);
  await generateButton(page).click();
}

// Raw textContent, not toContainText: blank lines separate paragraphs, and
// whitespace normalisation would hide the single-space joins.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function metaText(page: Page): Promise<string | null> {
  return page.locator('[data-wb-meta]').textContent();
}

function sentenceChunks(text: string): string[] {
  return text.replace(/\n\n/g, ' ').split('. ');
}

// Structure derived from the output text itself: paragraph count from blank
// lines (Paragraphs) or their absence (Sentences), sentence count from full
// stops, four sentences per paragraph, every sentence starting uppercase and
// ending with a full stop.
function structureMatches(text: string | null, entry: LoremCase): boolean {
  if (text === null || text === '') return false;
  if ((text.match(/\./g) ?? []).length !== entry.expected.totalSentences) return false;
  const chunks = sentenceChunks(text);
  if (chunks.length !== entry.expected.totalSentences) return false;
  if (!chunks.every((chunk, index) => {
    const full = index === chunks.length - 1 ? chunk : chunk + '.';
    return /^[A-Z]/.test(full) && full.endsWith('.') && !full.includes('\n');
  })) return false;
  if (!/^[A-Za-z,.\s]+$/.test(text)) return false;
  if (entry.input.unit === 'sentences') {
    return !text.includes('\n') && text.split('\n\n').length === 1;
  }
  const paras = text.split('\n\n');
  if (paras.length !== entry.expected.paragraphs) return false;
  return paras.every((para) => !para.includes('\n') && (para.match(/\./g) ?? []).length === entry.expected.sentencesPerParagraph);
}

// Poll on structure derived from the output text, so a lagging render from
// the previous settings cannot pass. The branch sets no meta, so the meta
// element must stay empty and hidden — that empty meta is asserted verbatim.
async function expectStructuralOutput(page: Page, entry: LoremCase) {
  await expect
    .poll(async () => structureMatches(await outputText(page), entry), { timeout: 20_000 })
    .toBe(true);
  const text = (await outputText(page))!;
  if (entry.input.unit === 'sentences') {
    expect(text).not.toContain('\n');
    expect(text.split('\n\n')).toHaveLength(1);
  } else {
    const paras = text.split('\n\n');
    expect(paras).toHaveLength(entry.expected.paragraphs);
    for (const para of paras) {
      expect(para).not.toContain('\n');
      expect((para.match(/\./g) ?? []).length).toBe(entry.expected.sentencesPerParagraph);
    }
  }
  expect((text.match(/\./g) ?? []).length).toBe(entry.expected.totalSentences);
  for (const chunk of sentenceChunks(text)) {
    expect(chunk).toMatch(/^[A-Z]/);
  }
  expect(await metaText(page)).toBe('');
  await expect(page.locator('[data-wb-meta]')).toBeHidden();
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('lorem-ipsum landing presents the guide without downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/text-tools\/lorem-ipsum\/$/);
  await expect(page.getByRole('heading', { name: TITLE, level: 1 })).toBeVisible();

  for (const id of ['generate-placeholder-text', 'worked-example', 'how-the-text-is-built', 'limits-and-edge-cases']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls and staging; there is no example download.
  // The strict phrase check is scoped to the guide sections themselves.
  const steps = page.locator('.lx-steps');
  await expect(steps).toContainText('Count');
  await expect(steps).toContainText('Generate Lorem');
  await expect(steps).toContainText('Unit');
  await expect(steps).toContainText('secondary field');
  await expect(steps).toContainText('Copy output');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(BANNED_PHRASES);
  const guideSections = page.locator('.lx-section');
  for (let i = 0; i < (await guideSections.count()); i++) {
    await expect(guideSections.nth(i)).not.toContainText(GUIDE_BANNED_PHRASES);
  }

  // Unit offers exactly the two paragraph/sentence values the processor maps.
  const unitValues = await page.locator('select[name="unit"] option').evaluateAll((options) =>
    options.map((option) => (option as HTMLOptionElement).value),
  );
  expect(unitValues).toEqual(['paragraphs', 'sentences']);

  // The sample is the exact probe output for Sentences, Count 2, and the
  // table states the paragraph/sentence counts that output structure implies.
  const book = await loadBook();
  expect(book.sample.marked).toBe('sample');
  expect(book.sample.meta).toBeNull();
  const sampleFigure = page.locator('.lx-sample');
  await expect(sampleFigure).toContainText('Sentences, Count: 2');
  expect(await sampleFigure.locator('pre').textContent()).toBe(book.sample.text);
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('4 per paragraph — 8 in total');
  await expect(worked).toContainText('12 in total');
  await expect(worked).toContainText('the sixth repeats the first sentence');

  // Construction honesty: fixed rotation, not random; repetition is stated.
  const how = page.locator('section[aria-labelledby="how-the-text-is-built"]');
  await expect(how).toContainText('Five fixed sentences, taken in order');
  await expect(how).toContainText('exactly four sentences');
  await expect(how).toContainText('paragraph 6 is identical to paragraph 1');
  const limits = page.locator('section[aria-labelledby="limits-and-edge-cases"]');
  await expect(limits).toContainText('Re-running the same settings repeats the same text');
  await expect(limits).toContainText('falls back to the starting value of 3');
  await expect(limits).toContainText('Only two units, and no other settings');

  // Technical detail stays in a closed disclosure.
  const details = page.locator('.lx-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  const detailsText = await details.evaluate((el) => el.textContent ?? '');
  expect(detailsText).toContain('src/tools/suite/text-suite.ts');
  expect(detailsText).toContain('Math.max(1, Math.min(30, Number(values.count) || 3))');
  expect(detailsText).toContain('Math.random');
  expect(detailsText).toContain('returns only the generated text');
  expect(detailsText).toContain('2.5');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: TITLE, isAccessibleForFree: true });
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('lorem-ipsum replay: staging reveals Unit after the first run, then every live fixture case yields its derived paragraph/sentence structure', async ({ page }) => {
  test.setTimeout(180_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const book = await loadBook();
  const cases = book.cases.filter((entry) => entry.live);

  await page.goto(ROUTE);

  // Staging check: Count shows on the landing stage; Unit is secondary and
  // stays hidden until the first Generate Lorem click opens the workspace.
  await expect(countField(page)).toBeVisible();
  await expect(unitSelect(page)).toBeHidden();
  await generateButton(page).click();
  await expect(unitSelect(page)).toBeVisible();
  await expectStructuralOutput(page, byName(book.cases).get('paragraphs default 3')!);

  for (const entry of cases) {
    await generate(page, entry.input);
    await expectStructuralOutput(page, entry);
  }

  // The sentences-2 sample replays exactly, not just structurally.
  const sampleCase = byName(book.cases).get('sentences 2 sample')!;
  await generate(page, sampleCase.input);
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(book.sample.text);

  // Text result: Copy output is offered and no download link is produced.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  expect(uploads).toEqual([]);
});

test('lorem-ipsum defines no refusal: zero and empty fall back to 3, above-maximum clamps to 30, all with no meta', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = byName((await loadBook()).cases);

  // Processor-only shapes verified by the probe: a negative count is truthy,
  // so it clamps to 1, and a fractional count is truncated by Array.from.
  const negative = cases.get('negative count clamps to 1 (processor only)')!;
  expect(negative.error).toBeNull();
  expect(negative.expected).toEqual({ paragraphs: 1, sentencesPerParagraph: 1, totalSentences: 1, meta: null });
  const fractional = cases.get('fractional count truncates in Array.from (processor only)')!;
  expect(fractional.error).toBeNull();
  expect(fractional.expected).toEqual({ paragraphs: 1, sentencesPerParagraph: 2, totalSentences: 2, meta: null });

  await page.goto(ROUTE);
  for (const name of [
    'zero count falls back to 3 paragraphs',
    'empty count falls back to 3 sentences',
    'sentences 99 clamps to 30',
    'paragraphs 99 clamps to 30',
  ]) {
    const entry = cases.get(name)!;
    expect(entry.error).toBeNull();
    await generate(page, entry.input);
    await expectStructuralOutput(page, entry);
    await expect(page.locator('[data-wb-error]')).toBeHidden();
  }
});

test('lorem-ipsum same settings repeat exactly (deterministic rotation), while changed settings poll to new output', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = byName((await loadBook()).cases);
  const sentences2 = cases.get('sentences 2 sample')!;
  const paragraphs2 = cases.get('paragraphs 2')!;

  await page.goto(ROUTE);
  await generate(page, sentences2.input);
  await expectStructuralOutput(page, sentences2);
  const first = await outputText(page);

  // The brief for this tool assumed random regeneration; the code has no
  // Math.random and no word bank, so re-running the same settings must give
  // the identical text back. Assert that verified behaviour, not a difference.
  await generateButton(page).click();
  await expect
    .poll(async () => {
      const text = await outputText(page);
      return text !== null && structureMatches(text, sentences2);
    }, { timeout: 20_000 })
    .toBe(true);
  expect(await outputText(page)).toBe(first);

  // Changing the settings does change the output: poll until the paragraphs
  // structure derived from the new text lands.
  await generate(page, paragraphs2.input);
  await expect
    .poll(async () => {
      const text = await outputText(page);
      return text !== null && text !== first && structureMatches(text, paragraphs2);
    }, { timeout: 20_000 })
    .toBe(true);
  await expectStructuralOutput(page, paragraphs2);
});

test('lorem-ipsum landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for lorem-ipsum stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/lorem-ipsum/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.lx-section')).toHaveCount(0);
});
