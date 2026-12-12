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

test('new category pages and offline PWA manifest/service worker load cleanly', async ({ page }) => {
  for (const path of ['/files-tools/', '/security-tools/', '/text-tools/', '/data-tools/', '/developer-tools/']) {
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }

  const swRes = await page.request.get('/sw.js');
  expect(swRes.status()).toBe(200);
  const manifestRes = await page.request.get('/manifest.webmanifest');
  expect(manifestRes.status()).toBe(200);

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/developer-tools/json-formatter/');
  const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(noOverflow).toBe(true);
});

test('landing pages carry no cross-sell widgets (no smart dropzone, Cmd+K, related tools, guides, or directory)', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-smart-dropzone]')).toHaveCount(0);
  await expect(page.locator('#command-search-dialog')).toHaveCount(0);
  await expect(page.locator('[data-open-command-search]')).toHaveCount(0);
  await expect(page.locator('.catalog-launch')).toHaveCount(0);
  await expect(page.locator('.tool-directory')).toHaveCount(0);
  await expect(page.locator('.guides-section')).toHaveCount(0);
  // Homepage finder still works
  await page.getByRole('searchbox', { name: 'Search tools' }).fill('jwt');
  await expect(page.getByRole('link', { name: /JWT Decoder/i }).first()).toBeVisible();

  for (const path of ['/pdf-tools/', '/image-tools/compress-image/', '/developer-tools/json-formatter/', '/guides/', '/guides/compress-pdf-for-portal-limits/']) {
    await page.goto(path);
    await expect(page.locator('.tool-directory'), path).toHaveCount(0);
    await expect(page.locator('.related-section'), path).toHaveCount(0);
    await expect(page.locator('.guides-section'), path).toHaveCount(0);
    await expect(page.locator('[data-smart-dropzone]'), path).toHaveCount(0);
    await expect(page.locator('#command-search-dialog'), path).toHaveCount(0);
  }
});

test('workbench tools execute 100% locally with Try sample and zero uploads', async ({ page }) => {
  // 1. ZIP create + extract
  await page.goto('/files-tools/zip-create/');
  const uploads = trackExternalOrUploadRequests(page);
  await page.getByRole('button', { name: 'Try sample' }).click();
  const zipDownloadPromise = page.waitForEvent('download');
  const zipLink = page.getByRole('link', { name: 'Download archive.zip' });
  await expect(zipLink).toBeVisible();
  await zipLink.click();
  const zipBytes = await readFile((await (await zipDownloadPromise).path())!);
  expect(zipBytes.subarray(0, 2).toString()).toBe('PK');

  await page.goto('/files-tools/zip-extract/');
  await page.getByRole('button', { name: 'Try sample' }).click();
  await expect(page.getByRole('link', { name: 'Download notes.txt' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Download sample.json' })).toBeVisible();

  // 2. Encrypt -> Decrypt AES-256-GCM round-trip
  await page.goto('/security-tools/encrypt-text/');
  await page.getByRole('button', { name: 'Try sample' }).click();
  const preOut = page.locator('[data-wb-output] pre');
  await expect(preOut).toContainText(/^sm1:/);
  const cipher = (await preOut.textContent())!.trim();

  await page.goto('/security-tools/decrypt-text/');
  await page.locator('textarea[name="input"]').fill(cipher);
  await page.locator('input[name="passphrase"]').fill('correct-horse-battery');
  await page.getByRole('button', { name: 'Decrypt Text' }).click();
  await expect(page.locator('[data-wb-output] pre')).toContainText('Confidential draft notes');

  // 3. CSV to JSON & Word Counter & Regex Tester
  await page.goto('/data-tools/csv-to-json/');
  await page.getByRole('button', { name: 'Try sample' }).click();
  await expect(page.locator('[data-wb-output] pre')).toContainText('"New York"');

  await page.goto('/text-tools/word-count/');
  await page.getByRole('button', { name: 'Try sample' }).click();
  await expect(page.locator('[data-wb-output] table')).toContainText('Words');

  await page.goto('/developer-tools/regex-tester/');
  await page.getByRole('button', { name: 'Try sample' }).click();
  await expect(page.locator('[data-wb-output] pre')).toContainText('alice@example.com');

  expect(uploads).toEqual([]);
});
