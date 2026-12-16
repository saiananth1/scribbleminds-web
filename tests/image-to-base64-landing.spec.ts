import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Fixture and expected outputs come from .scratch/image-to-base64-probe/probe.mjs,
// which replicates src/tools/suite/images-workbench-suite.ts:254-265 (raw
// arrayBuffer bytes, 32768-byte String.fromCharCode chunks, btoa(), mime from
// file.type with an image/png fallback) and cross-checks Node btoa() against
// Buffer base64. dot.png is a hand-rolled 73-byte 1x1 opaque red PNG (manual
// CRC32 + stored zlib block), never served from the landing page.
const fixturePng = fileURLToPath(new URL('./fixtures/examples/image-to-base64/dot.png', import.meta.url));
const casesPath = fileURLToPath(new URL('./fixtures/examples/image-to-base64/cases.json', import.meta.url));

interface ProbeOutput {
  mimeUsed: string;
  payload: string;
  dataUri: string;
  imgSnippet: string;
  text: string;
  meta: string;
}
interface TinyCase extends ProbeOutput {
  name: string;
  filename: string;
  fileType: string;
  byteCount: number;
}
interface CasesFile {
  fixture: ProbeOutput & {
    file: string;
    type: string;
    byteCount: number;
    bytesHex: string;
    payloadChars: number;
    dataUriChars: number;
    textChars: number;
  };
  cases: TinyCase[];
  overhead: { prefixChars: number; checks: { fileBytes: number; payloadChars: number; dataUriChars: number }[] };
}

async function loadCases(): Promise<CasesFile> {
  return JSON.parse(await readFile(casesPath, 'utf8')) as CasesFile;
}

const BANNED = [
  /runs in your browser/i,
  /no sign[-\s]?up required/i,
  /original (?:stays|remains) intact/i,
  /no uploads? required/i,
  /zero uploads?/i,
];

async function outputText(page: Page): Promise<string> {
  return (await page.locator('[data-wb-output] pre').textContent()) ?? '';
}

async function encode(page: Page, expectedText: string, expectedMeta: string) {
  await page.locator('[data-wb-run]').click();
  await expect.poll(() => outputText(page), { timeout: 60000 }).toBe(expectedText);
  await expect(page.locator('[data-wb-meta]')).toContainText(expectedMeta, { timeout: 60000 });
}

test('image-to-base64 landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/image-tools/image-to-base64/');
});

test('image-to-base64 fixture runs through the real controls: exact Data URI and img snippet output', async ({ page }) => {
  test.setTimeout(90_000);
  const cases = await loadCases();
  await page.goto('/image-tools/image-to-base64/');
  await page.locator('input[type=file]').setInputFiles(fixturePng);

  await encode(page, cases.fixture.text, cases.fixture.meta);

  // The guide's printed output and the live output are the same bytes.
  expect(await page.locator('.enc-output').textContent()).toBe(cases.fixture.text);
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);
});

test('image-to-base64 encodes an empty file to the empty payload and refuses a run with no file', async ({ page }) => {
  test.setTimeout(90_000);
  const cases = await loadCases();
  const empty = cases.cases.find((c) => c.name === 'empty file, image/png')!;

  await page.goto('/image-tools/image-to-base64/');
  await page.locator('input[type=file]').setInputFiles({ name: 'empty.png', mimeType: 'image/png', buffer: Buffer.alloc(0) });
  await encode(page, empty.text, empty.meta);

  // Running with no file selected is refused with the processor's own message.
  await page.goto('/app/image-to-base64/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Choose an image file first.', { timeout: 60000 });
});

test('image-to-base64 landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/image-tools/image-to-base64/');
    await expectPublicGuide(page);
    await expect(page.locator('.landing-howto .howto-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for image-to-base64 stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/image-to-base64/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.enc-section')).toHaveCount(0);
});
