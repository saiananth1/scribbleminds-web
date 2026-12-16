import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/calc-suite.ts, dice-roller branch at
// lines 399-405) reads exactly two numbers: count is clamped with
// Math.max(1, Math.min(20, Math.round(num('count', 2)))) and sides with
// Math.max(2, Math.min(100, Math.round(num('sides', 6)))), then each die is
// (crypto.getRandomValues(new Uint32Array(1))[0] % sides) + 1 with a fresh
// array per die and no rejection step. There is no notation parser, no
// modifier/keep/drop/exploding rule and no error string in the branch:
// `Rolled NdS` in the meta line is a display label built from the clamped
// numbers, not parsed input. Empty/zero values are the finite number 0, so
// they clamp to 1d2; only missing/non-finite values take the 2d6 fallback.
// Output is nondeterministic by design: no case here asserts exact faces.
// Every structural expectation comes from
// tests/fixtures/examples/dice-roller/cases.json, verified by replicating
// that branch in .scratch/dice-roller-probe/probe.mjs.
const ROUTE = '/utilities-tools/dice-roller/';
const ACTION = 'Roll Dice';
const TITLE = 'Dice Roller';
const casesFile = fileURLToPath(new URL('./fixtures/examples/dice-roller/cases.json', import.meta.url));

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface DiceInput {
  count: string;
  sides: string;
}

interface DiceCase {
  name: string;
  input: DiceInput;
  expected: { count: number; sides: number; minTotal: number; maxTotal: number };
  error: string | null;
  live: boolean;
}

async function loadCases(): Promise<DiceCase[]> {
  const book = JSON.parse(await readFile(casesFile, 'utf8')) as { cases: DiceCase[] };
  return book.cases;
}

function byName(cases: DiceCase[]) {
  return new Map(cases.map((entry) => [entry.name, entry]));
}

// Role locators only: the guide text repeats the same words. On the landing
// stage only Number of dice (the first number field) shows; Sides per die is
// a secondary field hidden until the first Roll Dice click opens the
// workspace, so open the stage first and wait for the spinbutton signal
// before touching it.
const countField = (page: Page) => page.getByRole('spinbutton', { name: 'Number of dice', exact: true });
const sidesField = (page: Page) => page.getByRole('spinbutton', { name: 'Sides per die', exact: true });
const rollButton = (page: Page) => page.getByRole('button', { name: ACTION, exact: true });

async function ensureWorkspace(page: Page) {
  if (!(await sidesField(page).isVisible())) {
    await rollButton(page).click();
    await expect(sidesField(page)).toBeVisible();
  }
}

async function roll(page: Page, input: DiceInput) {
  await ensureWorkspace(page);
  await countField(page).fill(input.count);
  await sidesField(page).fill(input.sides);
  await rollButton(page).click();
}

// Raw textContent, not toContainText: the newline separates Rolls and Total.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function metaText(page: Page): Promise<string | null> {
  return page.locator('[data-wb-meta]').textContent();
}

function parseOutput(text: string | null): { rolls: number[]; total: number } | null {
  if (text === null) return null;
  const match = /^Rolls: (\d+(?:, \d+)*)\nTotal: (\d+)$/.exec(text);
  if (!match) return null;
  return { rolls: match[1].split(', ').map(Number), total: Number(match[2]) };
}

function parseMeta(meta: string | null): { count: number; sides: number; sum: number } | null {
  if (meta === null) return null;
  const match = /^Rolled (\d+)d(\d+) · Sum = (\d+)$/.exec(meta);
  if (!match) return null;
  return { count: Number(match[1]), sides: Number(match[2]), sum: Number(match[3]) };
}

// Structure only, never exact faces: the clamped count/sides in the meta
// line, one roll per die each within 1..sides, and a total equal to the
// sum of the rolls (there is no modifier in this tool).
function structureMatches(meta: string | null, text: string | null, entry: DiceCase): boolean {
  const parsedMeta = parseMeta(meta);
  const parsed = parseOutput(text);
  if (!parsedMeta || !parsed) return false;
  if (parsedMeta.count !== entry.expected.count || parsedMeta.sides !== entry.expected.sides) return false;
  if (parsedMeta.sum !== parsed.total) return false;
  if (parsed.rolls.length !== entry.expected.count) return false;
  if (!parsed.rolls.every((roll) => roll >= 1 && roll <= entry.expected.sides)) return false;
  if (parsed.total !== parsed.rolls.reduce((a, b) => a + b, 0)) return false;
  return parsed.total >= entry.expected.minTotal && parsed.total <= entry.expected.maxTotal;
}

// Poll on meta + structure together: consecutive clamp cases share the 1d2
// shape, and live edits can roll intermediate values, so a single signal
// alone could pass on a previous or intermediate run before the roll lands.
async function expectStructuralOutput(page: Page, entry: DiceCase) {
  await expect
    .poll(
      async () => structureMatches(await metaText(page), await outputText(page), entry),
      { timeout: 20_000 },
    )
    .toBe(true);
  const rollsText = await outputText(page);
  const parsed = parseOutput(rollsText);
  expect(parsed).not.toBeNull();
  expect(parsed!.rolls).toHaveLength(entry.expected.count);
  for (const roll of parsed!.rolls) {
    expect(Number.isInteger(roll)).toBe(true);
    expect(roll).toBeGreaterThanOrEqual(1);
    expect(roll).toBeLessThanOrEqual(entry.expected.sides);
  }
  expect(parsed!.total).toBe(parsed!.rolls.reduce((a, b) => a + b, 0));
  expect(parsed!.total).toBeGreaterThanOrEqual(entry.expected.minTotal);
  expect(parsed!.total).toBeLessThanOrEqual(entry.expected.maxTotal);
  await expect(page.locator('[data-wb-meta]')).toHaveText(`Rolled ${entry.expected.count}d${entry.expected.sides} · Sum = ${parsed!.total}`);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('dice-roller landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/utilities-tools/dice-roller/');
});

test('dice-roller replay: every fixture case yields the exact roll count, in-range faces and total', async ({ page }) => {
  test.setTimeout(180_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = (await loadCases()).filter((entry) => entry.live);

  await page.goto(ROUTE);
  for (const entry of cases) {
    await roll(page, entry.input);
    await expectStructuralOutput(page, entry);
  }

  // Text result: Copy output is offered and no download link is produced.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  expect(uploads).toEqual([]);
});

test('dice-roller bounds hold across repeated rolls: a d20 stays within 1-20 and a d2 only shows 1 or 2', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = byName(await loadCases());

  await page.goto(ROUTE);
  // Any face value is acceptable; only the range, count and total are
  // asserted, repeatedly, so no single run is treated as the expected roll.
  for (let run = 0; run < 3; run += 1) {
    const d20 = cases.get('single d20')!;
    await roll(page, d20.input);
    await expectStructuralOutput(page, d20);
    const d20Parsed = parseOutput(await outputText(page))!;
    expect(d20Parsed.total).toBe(d20Parsed.rolls[0]);

    const d2 = cases.get('minimum 1d2')!;
    await roll(page, d2.input);
    await expectStructuralOutput(page, d2);
    expect(parseOutput(await outputText(page))!.rolls[0]).toBeGreaterThanOrEqual(1);
    expect(parseOutput(await outputText(page))!.rolls[0]).toBeLessThanOrEqual(2);
  }
});

test('dice-roller defines no refusal and no notation error: empty, zero and out-of-range values clamp with valid output', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = await loadCases();
  const byCaseName = byName(cases);

  // Processor-only shapes verified by the probe: fractional values round
  // (2.5 -> 3 dice, 6.5 -> 7 sides) and only missing/non-finite values take
  // the 2d6 fallback. Neither case has an error string in the code.
  const fractional = byCaseName.get('fractional values round before clamping')!;
  expect(fractional.error).toBeNull();
  expect(fractional.expected).toEqual({ count: 3, sides: 7, minTotal: 3, maxTotal: 21 });
  const nonNumeric = byCaseName.get('non-numeric processor values fall back to 2d6')!;
  expect(nonNumeric.error).toBeNull();
  expect(nonNumeric.expected).toEqual({ count: 2, sides: 6, minTotal: 2, maxTotal: 12 });

  await page.goto(ROUTE);
  for (const name of [
    'empty values clamp to 1d2 instead of refusing',
    'zero values clamp to 1d2 instead of refusing',
    'below minimum clamps instead of refusing',
    'above maximum clamps instead of refusing',
  ]) {
    const entry = byCaseName.get(name)!;
    expect(entry.error).toBeNull();
    await roll(page, entry.input);
    await expectStructuralOutput(page, entry);
    await expect(page.locator('[data-wb-error]')).toBeHidden();
  }
});

test('dice-roller successive maximum rolls produce fresh structural output, not a replayed value', async ({ page }) => {
  test.setTimeout(120_000);
  const entry = byName(await loadCases()).get('maximum 20d100')!;

  await page.goto(ROUTE);
  await roll(page, entry.input);
  await expectStructuralOutput(page, entry);
  const first = await outputText(page);

  // A 20d100 roll has 100^20 possible face combinations; demanding a
  // different second run asserts only that rolling re-draws, not any
  // exact value.
  await rollButton(page).click();
  await expect
    .poll(async () => {
      const text = await outputText(page);
      return text !== null && text !== first && structureMatches(await metaText(page), text, entry);
    }, { timeout: 20_000 })
    .toBe(true);
});

test('dice-roller landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for dice-roller stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/dice-roller/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.dr-section')).toHaveCount(0);
});
