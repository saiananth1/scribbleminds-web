import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { degrees, PDFDocument, StandardFonts } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const sectionIds = [
  'orientation-fix',
  'three-page-example',
  'permanent-or-temporary',
  'how-to-rotate',
  'limits-before-you-run',
] as const;

async function pick(page: Page, bytes: Uint8Array) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({
    name: 'synthetic-scan.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(bytes),
  });
}

async function syntheticScan() {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const label of ['Page one upright', 'Page two sideways', 'Page three stored rotated']) {
    pdf.addPage([240, 360]).drawText(label, { x: 24, y: 180, font, size: 14 });
  }
  pdf.getPage(2).setRotation(degrees(90));
  return pdf.save();
}

async function readRotationsAndText(bytes: Buffer) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    return await Promise.all(
      Array.from({ length: pdf.numPages }, async (_, index) => {
        const page = await pdf.getPage(index + 1);
        const content = await page.getTextContent();
        return {
          rotation: page.rotate,
          text: content.items.flatMap((item) => ('str' in item && item.str ? [item.str] : [])),
        };
      }),
    );
  } finally {
    await task.destroy();
  }
}

test('rotate-pdf-pages landing leads with orientation correction, a verified three-page map, permanent-vs-temporary-vs-deskew, and 320px layout', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/rotate-pdf-pages/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page).toHaveTitle(/Rotate PDF Pages — Permanently Turn One or More Pages/);
  await expect(page.getByRole('heading', { name: 'Rotate PDF Pages', level: 1 })).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/rotate-pdf-pages\/$/);

  // Every declared guide section is a focusable anchor target and the
  // orientation lead precedes the worked example and the steps.
  for (const id of sectionIds) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.getByRole('navigation', { name: 'On this tool page' }).getByRole('link', { name: 'Fix the orientation' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'On this tool page' }).getByRole('link', { name: 'Three-page example' })).toBeVisible();
  const precedes = await page.evaluate(
    (ids) => ids.every((id, index) => index === 0 || Boolean(document.getElementById(ids[index - 1])!.compareDocumentPosition(document.getElementById(id)!) & 4)),
    [...sectionIds],
  );
  expect(precedes).toBe(true);

  const map = page.locator('.turn-map');
  await expect(map).toContainText('Stored 0° + 0° → output 0°');
  await expect(map).toContainText('Stored 0° + 90° → output 90°');
  await expect(map).toContainText('Stored 90° + 180° → output 270°');
  await expect(map).toContainText('synthetic-scan-rotated.pdf');
  await expect(map).toContainText('0°, 90° and 270°');
  await expect(map.locator('.turn-card')).toHaveCount(3);
  // The TOP bar positions rotate 0° / 90° / 270° respectively.
  const transforms = await map.locator('.turn-content').evaluateAll((els) =>
    els.map((el) => getComputedStyle(el).transform),
  );
  expect(transforms).toHaveLength(3);
  expect(new Set(transforms).size).toBe(3);

  await expect(page.locator('.rotation-choice')).toContainText('A page tilted by a few degrees is not a quarter-turn problem');
  await expect(page.locator('.rotation-choice')).toContainText('still skewed by 3°');
  await expect(page.locator('.rotation-choice table')).toContainText('Rotate view in a reader');
  await expect(page.locator('.rotate-steps')).toContainText('Clear page selection');
  await expect(page.locator('.rotate-steps')).toContainText('Select one or more pages and choose Rotate left or Rotate right.');

  // FAQ parity with the definition copy is preserved by ToolLandingGuide.
  await expect(page.locator('.faq-section')).toContainText('Why did my rotation disappear when I reopened the PDF?');
  await expect(page.locator('.faq-section')).toContainText('straighten a scan that is tilted by a few degrees');

  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 320, height: 568 });

  const app = await page.goto('/app/rotate-pdf-pages/');
  expect(app?.status()).toBe(200);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
});

test('rotate-pdf-pages synthetic browser download stores 0°, 90° and 270° when subsets are turned one at a time', async ({ page }) => {
  await page.goto('/pdf-tools/rotate-pdf-pages/');
  await pick(page, await syntheticScan());
  await expect(page.getByRole('img', { name: 'Preview of page 1' })).toBeVisible();

  // Nothing starts checked: both turn buttons stay disabled.
  await expect(page.getByRole('checkbox', { name: 'Select page 2' })).not.toBeChecked();
  await expect(page.getByRole('button', { name: 'Rotate right' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Rotate left' })).toBeDisabled();

  // Page 2 alone: one quarter turn.
  await page.getByRole('checkbox', { name: 'Select page 2' }).check();
  await expect(page.getByText('1 of 3 pages selected.')).toBeVisible();
  await page.getByRole('button', { name: 'Rotate right' }).click();
  await expect(page.getByText('Rotation updated. Save rotations to download the PDF.')).toBeVisible();
  await expect(page.locator('[data-list]')).toContainText('+90°');

  // Page 3 alone (page 2 cleared first, or it would turn again): two
  // quarter turns on top of its stored 90°.
  await page.getByRole('button', { name: 'Clear page selection' }).click();
  await page.getByRole('checkbox', { name: 'Select page 3' }).check();
  await page.getByRole('button', { name: 'Rotate right' }).click();
  await page.getByRole('button', { name: 'Rotate right' }).click();
  await expect(page.locator('[data-list]')).toContainText('+180°');

  await page.getByRole('button', { name: 'Save rotations' }).click();
  const downloadLink = page.getByRole('link', { name: /Download PDF/ });
  await expect(downloadLink).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), downloadLink.click()]);
  expect(download.suggestedFilename()).toBe('synthetic-scan-rotated.pdf');
  const bytes = await readFile((await download.path())!);

  const pages = await readRotationsAndText(bytes);
  expect(pages.map(({ rotation }) => rotation)).toEqual([0, 90, 270]);
  expect(pages.map(({ text }) => text.join(' '))).toEqual([
    'Page one upright',
    'Page two sideways',
    'Page three stored rotated',
  ]);

  // pdf-lib agrees with the independent reader.
  const restored = await PDFDocument.load(bytes);
  expect(restored.getPageCount()).toBe(3);
  expect([0, 1, 2].map((index) => restored.getPage(index).getRotation().angle)).toEqual([0, 90, 270]);
});
