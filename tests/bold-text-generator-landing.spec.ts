import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';

// The processor (src/tools/suite/text-extras.ts, fancyStyles.bold dispatched
// for slug 'bold-text-generator') maps A-Z from U+1D400, a-z from U+1D41A and
// 0-9 from U+1D7CE by code-unit offset, and returns every other character
// unchanged. Every expected output below was verified by replicating that
// logic in .scratch/bold-text-generator-probe/probe.mjs, including the
// boundary, passthrough, whitespace and empty-input cases.
const ROUTE = '/text-tools/bold-text-generator/';

const workedInput = ['Bold Sale 2026!', 'Launch: café @sale #sale'].join('\n');
const workedOutput = ['𝐁𝐨𝐥𝐝 𝐒𝐚𝐥𝐞 𝟐𝟎𝟐𝟔!', '𝐋𝐚𝐮𝐧𝐜𝐡: 𝐜𝐚𝐟é @𝐬𝐚𝐥𝐞 #𝐬𝐚𝐥𝐞'].join('\n');

async function runBold(page: Page, input: string) {
  await page.getByLabel('Input text').fill(input);
  await page.getByRole('button', { name: 'Bold Text Generator', exact: true }).click();
}

// Raw textContent, not toContainText: whitespace normalisation would hide the
// preserved spaces, tab and line break, and an empty expected output cannot
// pass on the placeholder that is present before the first run renders a
// <pre> (hence the null return and the Done-status poll in the helper below).
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const pre = document.querySelector('[data-wb-output] pre');
    return pre ? pre.textContent : null;
  });
}

async function expectExactOutput(page: Page, expected: string) {
  await expect
    .poll(async () => page.locator('[data-wb-status]').textContent(), { timeout: 20_000 })
    .toContain('Done');
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('bold-text-generator landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/text-tools/bold-text-generator/');
});

test('bold-text-generator worked example replays through the real controls with exact output', async ({ page }) => {
  test.setTimeout(90_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.goto(ROUTE);
  await runBold(page, workedInput);
  await expectExactOutput(page, workedOutput);

  // Range boundaries: A/z/0/9 sit at the ends of the three converted ranges.
  await runBold(page, 'AaZz09');
  await expectExactOutput(page, '𝐀𝐚𝐙𝐳𝟎𝟗');

  await runBold(page, '0123456789');
  await expectExactOutput(page, '𝟎𝟏𝟐𝟑𝟒𝟓𝟔𝟕𝟖𝟗');

  // Passthrough: é, Greek, emoji and an already-bold 𝐀 keep their characters;
  // the combining acute after the converted e stays after the bold e.
  await runBold(page, 'Café Ωμέγα 😀 𝐀 é');
  await expectExactOutput(page, '𝐂𝐚𝐟é Ωμέγα 😀 𝐀 𝐞́');

  // Spaces, tab and line break are preserved in place.
  await runBold(page, 'Line one\n\tindented 2');
  await expectExactOutput(page, '𝐋𝐢𝐧𝐞 𝐨𝐧𝐞\n\t𝐢𝐧𝐝𝐞𝐧𝐭𝐞𝐝 𝟐');

  // Text result: Copy output is offered and no download link is produced.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  expect(uploads).toEqual([]);
});

test('bold-text-generator defines no refusal for empty text: it returns empty output', async ({ page }) => {
  await page.goto(ROUTE);
  await runBold(page, '');
  await expectExactOutput(page, '');
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('bold-text-generator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for bold-text-generator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/bold-text-generator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.bt-section')).toHaveCount(0);
});
