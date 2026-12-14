import { expectPublicGuide } from './public-guide';
import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Probe fixtures (see .scratch/pdf-header-footer-probe/probe.mjs, mirroring the
// pdf-header-footer branch in src/tools/suite/pdf-workbench-suite.ts):
// a generated 3-page 612 x 792 pt PDF (1,527 bytes). agreement-confidential-header.pdf
// beside it is the probe output for the default label CONFIDENTIAL: 2,313 bytes,
// stamps at x = 48 pt, y = 764 pt (height - 28) on every page.
const exampleInput = fileURLToPath(new URL('./fixtures/examples/pdf-header-footer/agreement-input.pdf', import.meta.url));
const exampleOutput = fileURLToPath(new URL('./fixtures/examples/pdf-header-footer/agreement-confidential-header.pdf', import.meta.url));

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

function expectStamps(pages: Awaited<ReturnType<typeof readPlaced>>, text: string) {
  expect(pages).toHaveLength(3);
  for (const items of pages) {
    const stamp = stampOn(items, text);
    expect(stamp.x).toBeCloseTo(48, 3);
    expect(stamp.y).toBeCloseTo(764, 3);
  }
}

async function runAndDownload(page: Page, label: string) {
  await page.getByLabel('Header label', { exact: true }).fill(label);
  const run = page.getByRole('button', { name: /Add Header\/Footer/ });
  await run.click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('Stamped 3 page(s).', { timeout: 60_000 });
  await expect(run).toBeEnabled();
  const link = page.getByRole('link', { name: 'Download agreement-input-header-footer.pdf', exact: true });
  await expect(link).toBeVisible();
  return download(page, link);
}

test('pdf-header-footer landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/pdf-header-footer/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/pdf-header-footer\/$/);
  await expect(page.getByRole('heading', { name: 'Add PDF Header & Footer Stamp', level: 1 })).toBeVisible();

  // Section shell: section headings focusable, back-to-tool links.
  for (const id of ['label-position', 'header-steps', 'literal-text', 'collision-check', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Neither wider top/bottom placement nor page numbers exist despite the tool name.
  const position = page.locator('section[aria-labelledby="label-position"]');
  await expect(position).toContainText('48 pt from the left edge');
  await expect(position).toContainText('baseline 28 pt below the top edge');
  await expect(position).toContainText('does not add a footer line');
  await expect(position).toContainText('does not add page numbers');
  await expect(position).toContainText('1,527 bytes');
  await expect(position).toContainText('2,313-byte');
  await expect(position).toContainText('x = 224 pt');

  // Steps quote the real controls; no downloadable examples anywhere in the guide.
  const steps = page.locator('.hf-steps');
  await expect(steps).toContainText('Choose PDF');
  await expect(steps).toContainText('Choose file');
  await expect(steps).toContainText('Header label');
  await expect(steps).toContainText('CONFIDENTIAL');
  await expect(steps).toContainText('Add Header/Footer');
  await expect(steps).toContainText('-header-footer.pdf');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads/i,
  );

  // Literal text: no tokens, DOC fallback, ASCII replacement, fixed-size overflow.
  const literal = page.locator('section[aria-labelledby="literal-text"]');
  await expect(literal).toContainText('No page, date or total tokens');
  await expect(literal).toContainText('{page}');
  await expect(literal).toContainText('{total}');
  await expect(literal).toContainText('{date}');
  await expect(literal).toContainText('falls back to DOC');
  await expect(literal).toContainText('replaced with spaces');

  // Collision warning and the verbatim refusal messages.
  await expect(page.locator('section[aria-labelledby="collision-check"]')).toContainText('drawn over the page content at a fixed spot');
  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('Could not read "notes.pdf" as an unlocked PDF.');
  await expect(failures).toContainText('Choose an unlocked PDF file first.');
  await expect(failures.locator('a[href="/pdf-tools/unlock-pdf/"]')).toBeVisible();

  // This tool defines no FAQs: visible list and structured data agree on none.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  expect(jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBeUndefined();

  expect(uploads).toEqual([]);
});

test('private fixture files match the probe: input has no stamps, output carries CONFIDENTIAL at the probed position', async () => {
  const inputBytes = await readFile(exampleInput);
  const outputBytes = await readFile(exampleOutput);
  expect(inputBytes.length).toBe(1527);
  expect(outputBytes.length).toBe(2313);

  const inputPages = await readPlaced(inputBytes);
  expect(inputPages).toHaveLength(3);
  for (const items of inputPages) {
    expect(items.map((item) => item.text)).not.toContain('CONFIDENTIAL');
  }

  const outputPages = await readPlaced(outputBytes);
  expectStamps(outputPages, 'CONFIDENTIAL');
  for (const items of outputPages) {
    expect(items.some((item) => item.text.startsWith('Agreement'))).toBe(true);
  }
});

test('test fixture runs through the real controls: default, custom and empty labels stamp every page at top left', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/pdf-tools/pdf-header-footer/');
  await page.locator('input[type=file]').setInputFiles(exampleInput);

  // Untouched field: the registry default CONFIDENTIAL.
  await expect(page.getByLabel('Header label', { exact: true })).toHaveValue('CONFIDENTIAL');
  const run = page.getByRole('button', { name: /Add Header\/Footer/ });
  await run.click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('Stamped 3 page(s).', { timeout: 60_000 });
  await expect(run).toBeEnabled();
  const defaults = await download(page, page.getByRole('link', { name: 'Download agreement-input-header-footer.pdf', exact: true }));
  expect(defaults.name).toBe('agreement-input-header-footer.pdf');
  expectStamps(await readPlaced(defaults.bytes), 'CONFIDENTIAL');

  // Custom label: same fixed spot, new text on all three pages.
  const custom = await runAndDownload(page, 'ACME Legal - Confidential Draft 2026');
  expect(custom.name).toBe('agreement-input-header-footer.pdf');
  expectStamps(await readPlaced(custom.bytes), 'ACME Legal - Confidential Draft 2026');

  // Cleared field: the processor falls back to DOC.
  const emptied = await runAndDownload(page, '');
  expect(emptied.name).toBe('agreement-input-header-footer.pdf');
  expectStamps(await readPlaced(emptied.bytes), 'DOC');
});

test('a non-PDF named .pdf is refused with the published message and no download', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/pdf-tools/pdf-header-footer/');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a pdf') });
  await page.getByRole('button', { name: /Add Header\/Footer/ }).click();
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText('Could not read "notes.pdf" as an unlocked PDF.');
  await expect(page.locator('[data-wb-actions] a')).toHaveCount(0);
});

test('pdf-header-footer landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/pdf-header-footer/');
    await expectPublicGuide(page);
    await expect(page.locator('#label-position')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for pdf-header-footer stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/pdf-header-footer/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.hf-section')).toHaveCount(0);
});
