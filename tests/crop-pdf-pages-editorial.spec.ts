import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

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
