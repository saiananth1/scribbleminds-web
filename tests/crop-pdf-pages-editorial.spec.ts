import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

async function pageText(bytes: Uint8Array) {
  const task = getDocument({ data: bytes, useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const page = await pdf.getPage(1);
    const content = await page.getTextContent();
    return content.items.flatMap((item) => ('str' in item && item.str ? [item.str] : []));
  } finally {
    await task.destroy();
  }
}

async function pick(page: Page, bytes: Uint8Array) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name: 'synthetic.pdf', mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
}

test('crop-pdf-pages landing has distinct SEO metadata, crop-vs-redact comparison, verified example, guide FAQ, and 320px layout', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/crop-pdf-pages/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page).toHaveTitle('Crop PDF Pages — Trim Margins on Selected Pages | Scribbleminds');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    /Trim the top, bottom, or sides of selected PDF pages by percentage\. See the new page area before exporting\. The saved PDF keeps the hidden content\./,
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/crop-pdf-pages\/$/);
  await expect(page.getByRole('heading', { name: 'Crop PDF Pages', level: 1 })).toBeVisible();

  const comparison = page.locator('.tool-comparison table');
  await expect(comparison).toContainText('Crop PDF Pages');
  await expect(comparison).toContainText('can return if the box is reset');
  await expect(comparison).toContainText('Redact PDF');

  const example = page.getByRole('region', { name: 'Trim the top off one page only' });
  await expect(example.locator('pre').last()).toContainText('240 × 288 pt');

  await expect(page.getByText('Why doesn’t the dashed crop guide appear after I type a margin?')).toBeVisible();
  await expect(page.locator('.features-section')).toContainText('nearest 0.1%');
  await expect(page.locator('.faq-section')).toContainText('Delete PDF Pages when whole pages should be dropped instead');

  // Bespoke guide: crop-vs-redact decision precedes the steps, every declared
  // section heading is a tabindex="-1" anchor target, and the schematic sits
  // beside the worked example with original and cropped dimensions as text.
  const sectionOrder = await page.evaluate(() =>
    ['crop-or-redact', 'worked-example', 'how-to-crop', 'percentages-and-rotation', 'limits-before-you-run'].map(
      (id) => document.getElementById(id)?.ownerDocument === document,
    ),
  );
  expect(sectionOrder).toEqual([true, true, true, true, true]);
  const decisionPrecedesInstructions = await page.evaluate(() => {
    const decision = document.getElementById('crop-or-redact')!;
    const instructions = document.getElementById('how-to-crop')!;
    // 4 is DOCUMENT_POSITION_FOLLOWING; referencing the Node constructor is
    // not reliable inside a WebKit evaluate context.
    return Boolean(decision.compareDocumentPosition(instructions) & 4);
  });
  expect(decisionPrecedesInstructions).toBe(true);
  for (const id of ['crop-or-redact', 'worked-example', 'how-to-crop', 'percentages-and-rotation', 'limits-before-you-run']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.getByRole('navigation', { name: 'On this tool page' }).getByRole('link', { name: 'Crop or redact?' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'On this tool page' }).getByRole('link', { name: 'Worked example' })).toBeVisible();

  const schematic = page.locator('.trim-figure');
  await expect(schematic).toContainText('240 × 360 pt');
  await expect(schematic).toContainText('Visible: 240 × 288 pt');
  await expect(schematic).toContainText('hatched top strip is 20% of the 360 pt height (72 pt)');
  await expect(schematic).toContainText('unchecked page 2 stays 240 × 360 pt');
  // The schematic panels are proportionate to the 240 × 360 pt page.
  const panelRatio = await schematic.locator('.trim-page').first().evaluate((el) => {
    const rect = el.getBoundingClientRect();
    return rect.height / rect.width;
  });
  expect(Math.abs(panelRatio - 360 / 240)).toBeLessThan(0.05);

  // Public-entry controls described truthfully: checked pages, one percentage
  // set per run, and the Crop selected pages button. No app-only scope radios.
  await expect(page.locator('main')).toContainText('Crop selected pages');
  await expect(page.locator('main')).toContainText('pages start unchecked');
  await expect(page.locator('.crop-rules')).toContainText('keeps its rotation in the output');

  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 320, height: 568 });

  const app = await page.goto('/app/crop-pdf-pages/');
  expect(app?.status()).toBe(200);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
});

test('crop guide hint names the missing condition until the viewed page is checked', async ({ page }) => {
  const pdf = await PDFDocument.create();
  pdf.addPage([240, 360]).drawText('Kept text', { x: 24, y: 180, size: 14 });
  pdf.addPage([240, 360]);

  await page.goto('/pdf-tools/crop-pdf-pages/');
  await pick(page, await pdf.save());

  // Pages start unchecked on the public page: a margin alone shows no guide.
  await page.getByRole('spinbutton', { name: 'Top (%)' }).fill('10');
  await expect(page.getByText('Check this page to preview its crop guide.', { exact: true })).toBeVisible();
  await expect(page.locator('[data-crop-mask]')).toBeHidden();

  await page.getByRole('checkbox', { name: 'Select page 1' }).check();
  await expect(page.locator('[data-crop-mask]')).toBeVisible();
});

test('crop-pdf-pages synthetic artifact from the public tool keeps hidden text recoverable and page 2 unchanged', async ({ page }) => {
  const pdf = await PDFDocument.create();
  const first = pdf.addPage([240, 360]);
  first.drawText('Hidden header', { x: 24, y: 325, size: 14 });
  first.drawText('Kept text', { x: 24, y: 180, size: 14 });
  pdf.addPage([240, 360]);

  await page.goto('/pdf-tools/crop-pdf-pages/');
  await pick(page, await pdf.save());
  await page.getByRole('checkbox', { name: 'Select page 1' }).check();
  await page.getByRole('spinbutton', { name: 'Top (%)' }).fill('20');

  await page.getByRole('button', { name: 'Crop selected pages' }).click();
  const downloadLink = page.getByRole('link', { name: /Download PDF/ });
  await expect(downloadLink).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), downloadLink.click()]);
  expect(download.suggestedFilename()).toBe('synthetic-cropped.pdf');
  const bytes = await readFile((await download.path())!);

  const restored = await PDFDocument.load(bytes);
  expect(restored.getPageCount()).toBe(2);
  expect(restored.getPage(0).getCropBox()).toMatchObject({ x: 0, y: 0, width: 240, height: 288 });
  expect(restored.getPage(1).getCropBox()).toMatchObject({ x: 0, y: 0, width: 240, height: 360 });
  await expect(pageText(new Uint8Array(bytes))).resolves.toEqual(['Kept text']);
  // Resetting page 1's CropBox reveals the hidden header text again: cropping
  // hid it, it did not delete it.
  restored.getPage(0).setCropBox(0, 0, 240, 360);
  await expect(pageText(new Uint8Array(await restored.save()))).resolves.toContain('Hidden header');
});
