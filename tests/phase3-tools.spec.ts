import { runFixture } from './workbench-fixtures';
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

function trackExternalOrUploadRequests(page: Page) {
  const suspicious: string[] = [];
  const origin = new URL(page.url()).origin;
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || url.origin !== origin || request.postDataBuffer()) {
      suspicious.push(`${request.method()} ${request.url()}`);
    }
  });
  return suspicious;
}

test('phase-3 image workbench generates PNG, animated GIF89a, ZIP tiles, and extracts palette colors offline', async ({ page }) => {
  await page.goto('/image-tools/placeholder-image/');
  const uploads = trackExternalOrUploadRequests(page);
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('link', { name: 'Download placeholder-800x450.png' })).toBeVisible();

  await page.goto('/image-tools/gif-maker/');
  await runFixture(page);
  const gifPromise = page.waitForEvent('download');
  const gifLink = page.getByRole('link', { name: 'Download animated.gif' });
  await expect(gifLink).toBeVisible();
  await gifLink.click();
  const gifBytes = await readFile((await (await gifPromise).path())!);
  expect(gifBytes.subarray(0, 6).toString()).toBe('GIF89a');

  await page.goto('/image-tools/image-split/');
  await runFixture(page);
  const zipPromise = page.waitForEvent('download');
  const zipLink = page.getByRole('link', { name: 'Download scribbleminds-sample-tiles.zip' });
  await expect(zipLink).toBeVisible();
  await zipLink.click();
  const zipBytes = await readFile((await (await zipPromise).path())!);
  expect(zipBytes.subarray(0, 2).toString()).toBe('PK');

  await page.goto('/image-tools/color-extractor/');
  await runFixture(page);
  await expect(page.locator('[data-wb-output] table')).toContainText('#');

  expect(uploads).toEqual([]);
});

test('phase-3 PDF workbench inspects metadata, scrubs tags, imposes N-Up sheets, and Bates stamps locally', async ({ page }) => {
  await page.goto('/pdf-tools/pdf-inspector/');
  const uploads = trackExternalOrUploadRequests(page);
  await runFixture(page);
  await expect(page.locator('[data-wb-output] table')).toContainText('Scribbleminds Offline Suite Sample');

  await page.goto('/pdf-tools/pdf-remove-metadata/');
  await runFixture(page);
  const cleanPdfPromise = page.waitForEvent('download');
  const cleanPdfLink = page.getByRole('link', { name: 'Download scribbleminds-sample-clean.pdf' });
  await expect(cleanPdfLink).toBeVisible();
  await cleanPdfLink.click();
  const cleanBytes = await readFile((await (await cleanPdfPromise).path())!);
  expect(cleanBytes.subarray(0, 4).toString()).toBe('%PDF');

  await page.goto('/pdf-tools/pdf-n-up/');
  await runFixture(page);
  await expect(page.getByRole('link', { name: 'Download scribbleminds-sample-n-up.pdf' })).toBeVisible();

  await page.goto('/pdf-tools/pdf-bates/');
  await runFixture(page);
  await expect(page.getByRole('link', { name: 'Download scribbleminds-sample-bates.pdf' })).toBeVisible();

  expect(uploads).toEqual([]);
});

test('phase-3 developer, barcode, data, design, and business tools work offline without 320px overflow', async ({ page }) => {
  await page.goto('/developer-tools/subnet-calculator/');
  const uploads = trackExternalOrUploadRequests(page);
  await page.locator('input[name="input"]').fill('192.168.10.25/24');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-output] table')).toContainText('192.168.10.0');
  await expect(page.locator('[data-wb-output] table')).toContainText('255.255.255.0');

  await page.goto('/developer-tools/chmod-calculator/');
  await page.locator('input[name="input"]').fill('755');
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('region', { name: 'Output' })).toContainText('rwxr-xr-x');

  await page.goto('/developer-tools/hmac-generator/');
  await runFixture(page);
  await expect(page.locator('[data-wb-output] pre')).toContainText('Hex:');

  await page.goto('/developer-tools/jwt-generator/');
  await runFixture(page);
  await expect(page.locator('[data-wb-output] pre')).toContainText('eyJ');

  await page.goto('/developer-tools/totp-generator/');
  await page.locator('input[name="input"]').fill('JBSWY3DPEHPK3PXP');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-output] pre')).toHaveText(/^\d{6}$/);

  await page.goto('/data-tools/json-path/');
  await runFixture(page);
  await expect(page.locator('[data-wb-output] pre')).toContainText('"Alice"');

  await page.goto('/utilities-tools/ean-barcode/');
  await page.locator('input[name="input"]').fill('400638133393');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-output] pre')).toContainText('4006381333931');
  await expect(page.getByRole('link', { name: /Download ean-barcode-4006381333931\.svg/i })).toBeVisible();

  await page.goto('/business-tools/purchase-order/');
  await runFixture(page);
  await expect(page.locator('[data-wb-output] pre')).toContainText('PURCHASE ORDER');

  await page.goto('/design-tools/palette-generator/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-output] pre')).toContainText('--color-500');

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/utilities-tools/barcode-generator/');
  const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(noOverflow).toBe(true);

  expect(uploads).toEqual([]);
});
