import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Published example: a generated 3-page 612 x 792 pt PDF (1,536 bytes).
// exhibit-input-numbered.pdf beside it is the probe output for the defaults
// (Bottom center / Standard / start 1): 2,339 bytes, stamps "1"/"2"/"3"
// at x = 302.664 pt, y = 24 pt. See .scratch/number-pdf-pages-probe/probe.mjs.
const exampleInput = fileURLToPath(new URL('../public/examples/number-pdf-pages/exhibit-input.pdf', import.meta.url));
const exampleOutput = fileURLToPath(new URL('../public/examples/number-pdf-pages/exhibit-input-numbered.pdf', import.meta.url));

async function pick(page: Page, filePath: string) {
  const [picker] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Choose PDF', exact: true }).click(),
  ]);
  await picker.setFiles(filePath);
}

async function download(page: Page, link: Locator) {
  const [file] = await Promise.all([page.waitForEvent('download'), link.click()]);
  return { name: file.suggestedFilename(), bytes: await readFile((await file.path())!) };
}

/** Extract text items with PDF-space positions to verify stamp geometry. */
async function readPlaced(bytes: Buffer) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    return await Promise.all(Array.from({ length: pdf.numPages }, async (_, index) => {
      const page = await pdf.getPage(index + 1);
      const content = await page.getTextContent();
      return content.items.flatMap((item) => {
        if (!('str' in item) || !item.str) return [];
        return [{ text: item.str, x: item.transform[4], y: item.transform[5] }];
      });
    }));
  } finally {
    await task.destroy();
  }
}

function stampOn(items: { text: string; x: number; y: number }[], text: string) {
  const stamp = items.find((item) => item.text === text);
  expect(stamp, `stamp "${text}" present`).toBeTruthy();
  return stamp!;
}

test('number-pdf-pages landing shows the worked example, position table, start offset and recovery, with aligned FAQs and 320px layout', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/number-pdf-pages/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/number-pdf-pages\/$/);
  await expect(page.getByRole('heading', { name: 'Number PDF Pages', level: 1 })).toBeVisible();

  // Section shell: sticky jump nav, section headings focusable, back-to-tool links.
  for (const id of ['worked-example', 'position-margin', 'start-number', 'number-steps', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Schematic pages: three default stamps plus the offset pair.
  await expect(page.locator('.np-page')).toHaveCount(5);
  await expect(page.locator('section[aria-labelledby="worked-example"]')).toContainText('302.664');
  await expect(page.locator('section[aria-labelledby="worked-example"]')).toContainText('6.672 pt');
  await expect(page.locator('a[href="/examples/number-pdf-pages/exhibit-input.pdf"]')).toBeVisible();
  await expect(page.locator('a[href="/examples/number-pdf-pages/exhibit-input-numbered.pdf"]')).toBeVisible();
  await expect(page.locator('section[aria-labelledby="worked-example"]')).toContainText('1,536 bytes');
  await expect(page.locator('section[aria-labelledby="worked-example"]')).toContainText('2,339 bytes');
  await expect(page.locator('section[aria-labelledby="worked-example"]')).toContainText('Numbered 3 pages, 1–3.');

  // Position table quotes the verified probe coordinates; margins quote the pt presets.
  const table = page.locator('.np-table');
  await expect(table).toContainText('Bottom center (default)');
  await expect(table).toContainText('302.664');
  await expect(table).toContainText('581.328');
  await expect(page.locator('section[aria-labelledby="position-margin"]')).toContainText('Close is 12 pt');
  await expect(page.locator('section[aria-labelledby="position-margin"]')).toContainText('Standard 24 pt');
  await expect(page.locator('section[aria-labelledby="position-margin"]')).toContainText('Generous 40 pt');
  await expect(page.locator('section[aria-labelledby="position-margin"]')).toContainText('no size, font or colour field');

  // Start offset: no skip switch, plain digits only, offset probe numbers.
  await expect(page.locator('section[aria-labelledby="start-number"]')).toContainText('No skip-first-page switch');
  await expect(page.locator('section[aria-labelledby="start-number"]')).toContainText('558.656');
  await expect(page.locator('section[aria-labelledby="start-number"]')).toContainText('2,348 bytes');
  await expect(page.locator('section[aria-labelledby="start-number"]')).toContainText('Numbered 3 pages, 10–12.');

  // Steps quote the real controls; recovery names the locked and limit messages.
  const steps = page.locator('.np-steps');
  await expect(steps).toContainText('Choose PDF');
  await expect(steps).toContainText('Where should numbers appear?');
  await expect(steps).toContainText('First page number');
  await expect(steps).toContainText('Add page numbers');
  await expect(steps).toContainText('name-numbered.pdf');
  await expect(page.locator('section[aria-labelledby="if-it-fails"]')).toContainText('This PDF is encrypted. Choose an unlocked copy and try again.');
  await expect(page.locator('section[aria-labelledby="if-it-fails"]')).toContainText('The output exceeds 80 MB.');
  await expect(page.locator('section[aria-labelledby="if-it-fails"] a[href="/pdf-tools/unlock-pdf/"]')).toBeVisible();
  await expect(page.locator('section[aria-labelledby="if-it-fails"]')).toContainText('Enter a starting number from 1 to 999,999.');

  // Visible FAQs and structured data align 1:1.
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faqNode).toBeTruthy();
  expect(faqNode.mainEntity).toHaveLength(6);
  expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
    await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
  );
  expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
    await page.locator('.faq-answer p').allTextContents(),
  );

  expect(uploads).toEqual([]);
});

test('published example files match the probe: input has no stamps, output carries 1-3 at the probed position', async () => {
  const inputBytes = await readFile(exampleInput);
  const outputBytes = await readFile(exampleOutput);
  expect(inputBytes.length).toBe(1536);
  expect(outputBytes.length).toBe(2339);

  const inputPages = await readPlaced(inputBytes);
  expect(inputPages).toHaveLength(3);
  for (const items of inputPages) {
    expect(items.map((item) => item.text)).not.toContain('1');
    expect(items.map((item) => item.text)).not.toContain('2');
    expect(items.map((item) => item.text)).not.toContain('3');
  }

  const outputPages = await readPlaced(outputBytes);
  expect(outputPages).toHaveLength(3);
  const expected = ['1', '2', '3'];
  outputPages.forEach((items, index) => {
    const stamp = stampOn(items, expected[index]);
    expect(stamp.x).toBeCloseTo(302.664, 3);
    expect(stamp.y).toBeCloseTo(24, 3);
    expect(items.some((item) => item.text.startsWith('Exhibit A'))).toBe(true);
  });
});

test('worked example replays through the real controls: defaults stamp 1-3, offset start stamps 10-12 at bottom right', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/pdf-tools/number-pdf-pages/');
  await pick(page, exampleInput);

  // Defaults: Bottom center / Standard / start 1.
  await expect(page.getByRole('radio', { name: /bottom c/i }).first()).toBeChecked();
  await expect(page.locator('[data-number-preview]').first()).toContainText('1');
  await page.getByRole('button', { name: 'Add page numbers' }).click();
  const defaults = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  expect(defaults.name).toBe('exhibit-input-numbered.pdf');
  await expect(page.locator('.result-note')).toContainText('Numbered 3 pages, 1–3.');
  const placedDefaults = await readPlaced(defaults.bytes);
  expect(placedDefaults).toHaveLength(3);
  placedDefaults.forEach((items, index) => {
    const stamp = stampOn(items, String(index + 1));
    expect(stamp.x).toBeCloseTo(302.664, 3);
    expect(stamp.y).toBeCloseTo(24, 3);
  });

  // Offset: start 10, Bottom right, Generous margin.
  await page.getByRole('button', { name: 'Start over' }).click();
  await page.goto('/pdf-tools/number-pdf-pages/');
  await pick(page, exampleInput);
  await page.getByRole('radio', { name: /bottom right/i }).first().check();
  await page.getByLabel('Margin', { exact: true }).selectOption('generous');
  await page.getByRole('spinbutton', { name: 'First page number', exact: true }).fill('10');
  await expect(page.locator('[data-number-preview]').first()).toContainText('10');
  await page.getByRole('button', { name: 'Add page numbers' }).click();
  const offset = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  expect(offset.name).toBe('exhibit-input-numbered.pdf');
  await expect(page.locator('.result-note')).toContainText('Numbered 3 pages, 10–12.');
  const placedOffset = await readPlaced(offset.bytes);
  expect(placedOffset).toHaveLength(3);
  placedOffset.forEach((items, index) => {
    const stamp = stampOn(items, String(10 + index));
    expect(stamp.x).toBeCloseTo(558.656, 3);
    expect(stamp.y).toBeCloseTo(40, 3);
  });
});

test('a non-PDF named .pdf is refused without a download', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/pdf-tools/number-pdf-pages/');
  const [picker] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Choose PDF', exact: true }).click(),
  ]);
  await picker.setFiles({ name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a pdf') });
  const run = page.getByRole('button', { name: 'Add page numbers' });
  if (await run.isEnabled()) await run.click();
  await expect(page.locator('[data-error]')).toHaveText(/readable PDF|could not be read|invalid/i, { timeout: 30_000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
});

test('number-pdf-pages landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/number-pdf-pages/');
    await expect(page.locator('.np-page').first()).toBeVisible();
    await expect(page.locator('.np-table')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for number-pdf-pages stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/number-pdf-pages/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.np-page')).toHaveCount(0);
});
