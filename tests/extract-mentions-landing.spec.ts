import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/text-extras.ts, extract-mentions branch) is:
//   const raw = input.match(/@[\p{L}\p{N}_][\p{L}\p{N}_.-]*/gu) ?? [];
//   cleaned = m.replace(/\.+$/u, ''); key = cleaned.toLowerCase();
//   if (cleaned.length > 1 && !seen.has(key)) { seen.add(key); mentions.push(cleaned); }
//   meta: `Found ${mentions.length} unique mention(s).`
//   text: mentions.join('\n') || '(No @mentions found)'
// Every expected value below comes from tests/fixtures/examples/extract-mentions/cases.json,
// verified by replicating that logic verbatim in .scratch/extract-mentions-probe/probe.mjs.
// There is no boundary check before @, so emails contribute @example.com-style matches and
// @@double yields @double; hashtags are never matched; trailing full stops are stripped
// before the lowercased comparison, and the first occurrence keeps its original casing.
const ROUTE = '/text-tools/extract-mentions/';

interface MentionCase {
  name: string;
  input: string;
  meta: string;
  text: string;
}

async function loadCases(): Promise<MentionCase[]> {
  return JSON.parse(
    await readFile(fileURLToPath(new URL('./fixtures/examples/extract-mentions/cases.json', import.meta.url)), 'utf8'),
  ) as MentionCase[];
}

async function runExtractMentions(page: Page, input: string) {
  await page.getByLabel('Input text').fill(input);
  await page.getByRole('button', { name: 'Extract Mentions', exact: true }).click();
}

// Raw textContent, not toContainText: the output is one mention per line, and
// whitespace normalisation would hide the line breaks.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const pre = document.querySelector('[data-wb-output] pre');
    return pre ? pre.textContent : null;
  });
}

async function expectMentions(page: Page, expected: MentionCase) {
  await expect
    .poll(async () => page.locator('[data-wb-status]').textContent(), { timeout: 20_000 })
    .toContain('Done');
  await expect(page.locator('[data-wb-meta]')).toHaveText(expected.meta);
  // Poll the text too: consecutive cases can share a meta shape while output lags a render.
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected.text);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('extract-mentions landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/text-tools/extract-mentions/');
});

test('extract-mentions worked examples replay through the real controls with exact meta and text', async ({ page }) => {
  test.setTimeout(90_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.goto(ROUTE);

  for (const expected of await loadCases()) {
    await runExtractMentions(page, expected.input);
    await expectMentions(page, expected);
  }

  // Text result: Copy output is offered and no download link is produced.
  await expect(page.locator('[data-wb-actions]').getByRole('button', { name: 'Copy output', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  expect(uploads).toEqual([]);
});

test('extract-mentions defines no refusal for empty text: it returns the no-mentions placeholder', async ({ page }) => {
  await page.goto(ROUTE);

  // Empty text matches nothing: meta is 0 and the placeholder text is returned.
  await runExtractMentions(page, '');
  await expectMentions(page, { name: 'empty', input: '', meta: 'Found 0 unique mention(s).', text: '(No @mentions found)' });

  // Hashtag-only and plain text give the same zero result.
  await runExtractMentions(page, 'No tags? #only #hashtags and @ alone');
  await expectMentions(page, {
    name: 'hashtags-only',
    input: 'No tags? #only #hashtags and @ alone',
    meta: 'Found 0 unique mention(s).',
    text: '(No @mentions found)',
  });

  await runExtractMentions(page, 'plain text with no at sign at all');
  await expectMentions(page, {
    name: 'plain',
    input: 'plain text with no at sign at all',
    meta: 'Found 0 unique mention(s).',
    text: '(No @mentions found)',
  });
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('extract-mentions landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for extract-mentions stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/extract-mentions/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.xm-section')).toHaveCount(0);
});
