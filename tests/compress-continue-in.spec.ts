import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

/**
 * Ticket 03 seam: the public website (public + app routes) driven as a
 * guest, following the compress-result-export suite as prior art. Unit seams
 * are deliberately untested: behaviour must hold end to end in the browser.
 */

async function textPdf(name = 'input.pdf') {
  const pdf = await PDFDocument.create();
  pdf.addPage([400, 500]).drawText('Original PDF text', { x: 45, y: 430, size: 22 });
  pdf.addPage([400, 500]).drawText('Second page words', { x: 45, y: 430, size: 22 });
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) };
}

async function runBasic(page: Page, name = 'input.pdf') {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles(await textPdf(name));
  await page.getByRole('radio', { name: /Basic/ }).check();
  await expect(page.locator('[data-estimate-delta]')).toHaveText(/^-?\d+%$/, { timeout: 30_000 });
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  await expect(page.locator('[data-compress-done]')).toBeVisible({ timeout: 60_000 });
}

const FIRST_FIVE = ['Merge', 'PDF Converter', 'Sign', 'Rotate', 'Split'] as const;
const EXPANDED_REST = [
  'Compress',
  'Protect',
  'Unlock',
  'Flatten',
  'Watermark',
  'Number Pages',
  'Crop',
  'Delete Pages',
  'Extract Pages',
  'Fill PDF Form',
  'Make PDF Searchable',
  'PDF to JPG',
  'PDF to PNG',
  'Images to PDF',
  'Scan to PDF',
  'PDF Viewer',
] as const;
const OMITTED = [
  'Annotate',
  'Edit Text',
  'Request Signatures',
  'Word',
  'Excel',
  'PowerPoint',
  'PDF/A',
] as const;

test('upload from the landing page opens the app and the continue list expands', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  await runBasic(page);
  await expect(page).toHaveURL('/app/compress-pdf/');
  const nav = page.locator('[data-compress-continue]');
  await expect(nav).toBeVisible();
  await expect(nav).toContainText(/Or continue in/);
  const rows = nav.locator('li a');
  await expect(rows).toHaveCount(5);
  for (const [index, label] of FIRST_FIVE.entries()) {
    const row = rows.nth(index);
    await expect(row).toContainText(label);
    await expect(row.locator('img')).toHaveCount(1);
    // Chevron affordance per row.
    await expect(row).toContainText('›');
    const box = await row.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    const href = await row.getAttribute('href');
    expect(href).toMatch(/^\/app\/.+\/$/);
    expect(href).not.toContain('blob:');
  }
  // First-five order and destinations.
  await expect(rows.nth(0)).toHaveAttribute('href', /merge-pdf/);
  await expect(rows.nth(1)).toHaveAttribute('href', /pdf-converter/);
  await expect(rows.nth(2)).toHaveAttribute('href', /sign-pdf/);
  await expect(rows.nth(3)).toHaveAttribute('href', /rotate-pdf-pages/);
  await expect(rows.nth(4)).toHaveAttribute('href', /split-pdf/);

  for (const label of OMITTED) {
    await expect(nav).not.toContainText(label);
  }

  const toggle = nav.getByRole('button', { name: /Show more/ });
  await expect(toggle).toBeVisible();
  const toggleBox = await toggle.boundingBox();
  expect(toggleBox?.height).toBeGreaterThanOrEqual(44);
  await toggle.click();
  await expect(nav.getByRole('button', { name: /Show less/ })).toBeVisible();
  await expect(nav.locator('li a')).toHaveCount(21);
  for (const label of [...FIRST_FIVE, ...EXPANDED_REST]) {
    await expect(nav.locator('li a', { hasText: label }).first()).toBeVisible();
  }
  for (const label of OMITTED) {
    await expect(nav).not.toContainText(label);
  }
  // Expanded rows navigate to real tool pages with no blob carry.
  const mergeHref = await nav.locator('li a', { hasText: 'Merge' }).first().getAttribute('href');
  expect(mergeHref).toBe('/app/merge-pdf/');
  await nav.locator('li a', { hasText: 'Merge' }).first().click();
  await expect(page).toHaveURL('/app/merge-pdf/');

  await page.goto('/pdf-tools/compress-pdf/');
  await runBasic(page, 'again.pdf');
  const navAgain = page.locator('[data-compress-continue]');
  await navAgain.getByRole('button', { name: /Show more/ }).click();
  await expect(navAgain.locator('li a')).toHaveCount(21);
  await navAgain.getByRole('button', { name: /Show less/ }).click();
  await expect(navAgain.locator('li a')).toHaveCount(5);
});

test('app route continue list navigates to app tool pages', async ({ page }) => {
  await page.goto('/app/compress-pdf/');
  await runBasic(page);
  const nav = page.locator('[data-compress-continue]');
  await expect(nav).toBeVisible();
  const rows = nav.locator('li a');
  await expect(rows).toHaveCount(5);
  for (let index = 0; index < 5; index += 1) {
    const href = await rows.nth(index).getAttribute('href');
    expect(href).toMatch(/^\/app\/.+\/$/);
  }
  await nav.getByRole('button', { name: /Show more/ }).click();
  await expect(nav.locator('li a')).toHaveCount(21);
  const signHref = await nav.locator('li a', { hasText: 'Sign' }).first().getAttribute('href');
  expect(signHref).toBe('/app/sign-pdf/');
});

test('continue list stays narrow-friendly and keyboard operable', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/pdf-tools/compress-pdf/');
  await runBasic(page);
  const nav = page.locator('[data-compress-continue]');
  await expect(nav).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const toggle = nav.getByRole('button', { name: /Show more/ });
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(nav.locator('li a')).toHaveCount(21);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await nav.locator('li a').first().focus();
  await expect(nav.locator('li a').first()).toBeFocused();
});
