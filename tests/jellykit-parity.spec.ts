import { runFixture } from './workbench-fixtures';
import { expect, test } from '@playwright/test';

test('new text/data/dev workbench tools respond to fixture input offline', async ({ page }) => {
  await page.goto('/text-tools/text-analyzer/');
  await runFixture(page);
  await expect(page.locator('[data-wb-output]')).toContainText('Words');

  await page.goto('/data-tools/csv-analyzer/');
  await runFixture(page);
  await expect(page.locator('[data-wb-output] table')).toContainText('score');

  await page.goto('/developer-tools/cidr-splitter/');
  await runFixture(page);
  await expect(page.locator('[data-wb-output]')).toContainText('192.168.1.64');

  await page.goto('/developer-tools/javascript-playground/');
  await runFixture(page);
  await expect(page.locator('[data-wb-output] pre')).toContainText('total = 6');
});

test('new QR, design, files, and social tools work from samples', async ({ page }) => {
  await page.goto('/utilities-tools/qr-generator/');
  await runFixture(page);
  await expect(page.locator('[data-wb-output] pre')).toContainText('<svg');
  await expect(page.getByRole('link', { name: 'Download qr-code.svg' })).toBeVisible();

  await page.goto('/utilities-tools/wifi-qr/');
  await runFixture(page);
  await expect(page.getByRole('link', { name: 'Download wifi-qr.svg' })).toBeVisible();

  await page.goto('/design-tools/contrast-checker/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-output]')).toContainText('AA');

  await page.goto('/files-tools/zip-tool/');
  await runFixture(page);
  await expect(page.getByRole('link', { name: /Download .*\.zip/ })).toBeVisible();

  await page.goto('/social-tools/youtube-thumbnail-image/');
  await runFixture(page);
  await expect(page.getByRole('link', { name: /Download .*1280x720\.png/ })).toBeVisible();
});

test('new image, pdf, and media tools respond to fixture input', async ({ page }) => {
  await page.goto('/image-tools/edge-detection/');
  await runFixture(page);
  await expect(page.getByRole('link', { name: /Download .*edges\.png/ })).toBeVisible();

  await page.goto('/pdf-tools/pdf-page-counter/');
  await runFixture(page);
  await expect(page.locator('[data-wb-output]')).toContainText('Pages');

  await page.goto('/media-tools/audio-waveform/');
  await runFixture(page);
  await expect(page.getByRole('link', { name: /Download .*waveform\.png/ })).toBeVisible();
});

test('realtime video trim produces a download from the sample', async ({ page }) => {
  test.setTimeout(180000);
  await page.goto('/media-tools/video-trim/');
  await runFixture(page);
  await expect(page.getByRole('link', { name: /Download .*trim\.webm/ })).toBeVisible({ timeout: 90000 });
});

test('pdf-restrict encrypts the sample PDF with permissions', async ({ page }) => {
  await page.goto('/pdf-tools/pdf-restrict/');
  await runFixture(page);
  await page.locator('input[name="password"]').fill('test-password-123');
  await page.getByRole('button', { name: /Restrict/i }).first().click();
  await expect(page.getByRole('link', { name: /Download .*restricted\.pdf/ })).toBeVisible({ timeout: 90000 });
});

test('new interactive studios mount and respond', async ({ page }) => {
  await page.goto('/text-tools/markdown-preview/');
  await expect(page.getByRole('heading', { name: 'Markdown Preview', exact: true }).first()).toBeVisible();
  await page.locator('[data-entry-for="input"]').fill('## Scribbleminds Markdown');
  await page.locator('[data-studio-launch]').click();
  await expect(page.locator('[data-preview]')).toContainText('Scribbleminds Markdown');

  await page.goto('/developer-tools/keyboard-tester/');
  await page.locator('[data-studio-launch]').click();
  await page.locator('[data-pad]').click();
  await page.keyboard.press('a');
  await expect(page.locator('[data-readout]')).toHaveText('a');

  await page.goto('/utilities-tools/stopwatch/');
  await page.locator('[data-studio-launch]').click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.locator('[data-clock]')).not.toHaveText('00:00.0');

  await page.goto('/developer-tools/html-playground/');
  await page.locator('[data-entry-for="html"]').fill('<h1>Hello, local preview</h1>');
  await page.locator('[data-studio-launch]').click();
  const srcdoc = await page.frameLocator('iframe[data-preview]').locator('body').textContent({ timeout: 10000 });
  expect(srcdoc).toContain('Hello, local preview');

  await page.goto('/media-tools/voice-recorder/');
  await expect(page.getByRole('heading', { name: 'Voice Recorder', exact: true }).first()).toBeVisible();
  await page.locator('[data-studio-launch]').click();
  await expect(page.getByRole('button', { name: 'Start Recording' })).toBeVisible();
});
