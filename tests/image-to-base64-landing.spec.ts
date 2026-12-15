import { expectPublicGuide } from './public-guide';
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

test('image-to-base64 landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const cases = await loadCases();
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/image-tools/image-to-base64/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/image-tools\/image-to-base64\/$/);
  await expect(page.getByRole('heading', { name: 'Image to Base64 Data URI', level: 1 })).toBeVisible();

  for (const id of ['encode-steps', 'worked-example', 'size-and-use', 'limits-and-output']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // No downloadable examples in the guide, and none of the banned trust phrases in this guide's own copy.
  await expect(page.locator('.tool-marketing-stack a[download]')).toHaveCount(0);
  const guideText = await page.locator('.enc-section').evaluateAll((els) => els.map((el) => el.textContent || '').join('\n'));
  for (const phrase of BANNED) expect(guideText).not.toMatch(phrase);

  // The fixture on disk is the 73-byte PNG the worked example describes, and its
  // probe-computed output is what the guide prints (byte-exact, untruncated).
  const fixture = await readFile(fixturePng);
  expect(fixture.length).toBe(73);
  expect(fixture.toString('hex')).toBe(cases.fixture.bytesHex);
  expect(cases.fixture.byteCount).toBe(73);
  expect(cases.fixture.payloadChars).toBe(100);
  expect(cases.fixture.dataUriChars).toBe(122);
  expect(cases.fixture.textChars).toBe(288);
  expect(await page.locator('.enc-output').textContent()).toBe(cases.fixture.text);
  expect(await page.locator('.enc-output').textContent()).toContain(cases.fixture.imgSnippet);

  // Probe facts the guide states: empty file, '+'/'/'/'=' payloads, mime fallback.
  const byName = (name: string) => cases.cases.find((c) => c.name === name)!;
  expect(byName('empty file, image/png').dataUri).toBe('data:image/png;base64,');
  expect(byName('empty file, image/png').meta).toBe('empty.png → 22 chars');
  expect(byName("'>' x3 -> payload contains '+'").payload).toBe('Pj4+');
  expect(byName("'?' x3 -> payload contains '/'").payload).toBe('Pz8/');
  expect(byName("'A' x1 -> '==' padding").payload).toBe('QQ==');
  expect(byName('mime fallback: empty File.type falls back to image/png').mimeUsed).toBe('image/png');
  expect(cases.overhead.prefixChars).toBe(22);
  expect(cases.overhead.checks.find((o) => o.fileBytes === 73)).toMatchObject({ payloadChars: 100, dataUriChars: 122 });
  expect(cases.overhead.checks.find((o) => o.fileBytes === 3000)).toMatchObject({ payloadChars: 4000, dataUriChars: 4022 });
  expect(cases.overhead.checks.find((o) => o.fileBytes === 100000)).toMatchObject({ payloadChars: 133336, dataUriChars: 133358 });

  // Steps quote the real controls: one file field (image/*), the run action, the exact output shape.
  const steps = page.locator('.enc-steps');
  await expect(steps).toContainText('Choose image');
  await expect(steps).toContainText('image/*');
  await expect(steps).toContainText('Encode Image');
  await expect(steps).toContainText('Copy the Data URI or the img snippet');

  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('dot.png → 122 chars');
  await expect(worked).toContainText('73 bytes');
  await expect(worked).toContainText('288-character');
  await expect(worked).toContainText('100 characters');
  await expect(worked).toContainText('122 characters');
  await expect(worked).toContainText('22 characters');
  await expect(worked).toContainText('Pj4+');
  await expect(worked).toContainText('Pz8/');
  await expect(worked).toContainText('QQ==');
  await expect(worked).toContainText('QUI=');
  await expect(worked).toContainText('QUJD');

  // Size arithmetic is stated as the formula, with the small-file prefix effect kept separate.
  const size = page.locator('section[aria-labelledby="size-and-use"]');
  await expect(size).toContainText('4 × ceil(bytes / 3)');
  await expect(size).toContainText('33⅓% larger');
  await expect(size).toContainText('1,368-character payload');
  await expect(size).toContainText('4,000 payload characters');
  await expect(size).toContainText('133,336 payload characters');

  // Limits live in a closed disclosure until opened, with the verbatim refusal.
  const limits = page.locator('section[aria-labelledby="limits-and-output"]');
  const details = limits.locator('details.enc-technical');
  await expect(details).not.toHaveAttribute('open', '');
  await expect(details.locator('> div')).toBeHidden();
  await details.locator('summary').click();
  await expect(details.locator('> div')).toBeVisible();
  await expect(details).toContainText('120,000 characters');
  await expect(details).toContainText('Copy output');
  await expect(details).toContainText('file.type');
  await expect(details).toContainText('image/png');
  await expect(details).toContainText('data:image/png;base64,');
  await expect(details).toContainText('empty.png → 22 chars');
  await expect(details).toContainText('Choose an image file first.');
  await expect(details).toContainText('image/*');

  // Visible FAQs and structured data align 1:1 when the tool ships FAQs; otherwise neither is present.
  const faqCount = await page.locator('.faq-item').count();
  const jsonLdText = await page.locator('script[type="application/ld+json"]').textContent();
  if (jsonLdText) {
    const jsonLd = JSON.parse(jsonLdText);
    const graph = jsonLd['@graph'] ?? [jsonLd];
    const faqNode = graph.find((node: { '@type': string }) => node['@type'] === 'FAQPage');
    if (faqCount > 0) {
      expect(faqNode).toBeTruthy();
      expect(faqNode.mainEntity).toHaveLength(faqCount);
      expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
        await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
      );
      expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
        await page.locator('.faq-answer p').allTextContents(),
      );
    } else {
      expect(faqNode).toBeUndefined();
    }
  }

  expect(uploads).toEqual([]);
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
    await expect(page.locator('.enc-steps')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for image-to-base64 stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/image-to-base64/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.enc-section')).toHaveCount(0);
});
