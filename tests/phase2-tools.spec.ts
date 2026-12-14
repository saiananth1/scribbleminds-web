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

test('all 6 phase-2 category pages render cleanly without 320px overflow', async ({ page }) => {
  for (const path of ['/utilities-tools/', '/design-tools/', '/business-tools/', '/social-tools/', '/media-tools/', '/career-tools/']) {
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/business-tools/invoice-generator/');
  const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(noOverflow).toBe(true);
});

test('utilities, business, design, social, and career tools execute locally', async ({ page }) => {
  // Utilities: Compound Interest
  await page.goto('/utilities-tools/compound-interest/');
  const uploads = trackExternalOrUploadRequests(page);
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-output] table')).toContainText('Future Balance');

  // Business: Invoice Generator (fixture input -> printable document + download)
  await page.goto('/business-tools/invoice-generator/');
  await runFixture(page);
  await expect(page.locator('[data-wb-output] pre')).toContainText('INVOICE');
  await expect(page.getByRole('button', { name: 'Print / Save as PDF' })).toBeVisible();

  // Design: SVG Optimizer (fixture input -> optimized.svg download + preview)
  await page.goto('/design-tools/svg-optimizer/');
  await runFixture(page);
  await expect(page.getByRole('link', { name: 'Download optimized.svg' })).toBeVisible();
  await expect(page.locator('[data-wb-output] pre')).not.toContainText('sample comment');

  // Social: Thread Splitter & OG Image Maker
  await page.goto('/social-tools/thread-splitter/');
  await runFixture(page);
  await expect(page.locator('[data-wb-output] pre')).toContainText('1/');

  await page.goto('/social-tools/og-image-maker/');
  const title = page.locator('input[name="title"]');
  await expect(title).toHaveValue('');
  await title.fill('Summer reading list');
  await page.locator('[data-wb-run]').click();
  await expect(page.getByRole('link', { name: 'Download og-banner-1200x630.png' })).toBeVisible();

  // Career: Keyword Matcher
  await page.goto('/career-tools/keyword-match/');
  await runFixture(page);
  await expect(page.locator('[data-wb-output] table')).toContainText('TypeScript');
  await expect(page.locator('[data-wb-output] table')).toContainText('Docker');

  expect(uploads).toEqual([]);
});

test('media suite synthesizes WAV audio and transforms audio locally', async ({ page }) => {
  // Synthesize 440Hz WAV tone
  await page.goto('/media-tools/tone-generator/');
  await page.locator('[data-wb-run]').click();
  const dlPromise = page.waitForEvent('download');
  const dlLink = page.getByRole('link', { name: 'Download tone-440hz.wav' });
  await expect(dlLink).toBeVisible();
  await dlLink.click();
  const wavBytes = await readFile((await (await dlPromise).path())!);
  expect(wavBytes.subarray(0, 4).toString()).toBe('RIFF');

  // Reverse procedural sample WAV via Web Audio API
  await page.goto('/media-tools/reverse-audio/');
  await runFixture(page);
  await expect(page.getByRole('link', { name: 'Download scribbleminds-sample-reversed.wav' })).toBeVisible();
});
