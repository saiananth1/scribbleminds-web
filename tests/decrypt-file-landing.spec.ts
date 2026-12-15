import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Scheme verified from src/tools/suite/files-extras.ts (encrypt-file and
// decrypt-file branches share deriveKey): magic "SMENC1\n" (7 bytes), then a
// 16-byte PBKDF2 salt, a 12-byte AES-GCM IV, then the encrypted segment.
// Passphrase is UTF-8 (TextEncoder, untrimmed), PBKDF2-HMAC-SHA-256 at a fixed
// 120,000 iterations (not stored in the file) derives a non-extractable 256-bit
// AES-GCM key; no tagLength/additionalData is passed. The fixture pair in
// tests/fixtures/examples/decrypt-file/ was produced by
// .scratch/decrypt-file-probe/probe.mjs mirroring that code with fixed
// salt/IV bytes for reproducibility (real encryption draws fresh random ones);
// the probe round-trip, wrong-passphrase and tamper cases all matched the
// published messages below.
const ROUTE = '/files-tools/decrypt-file/';

const encFixture = fileURLToPath(new URL('./fixtures/examples/decrypt-file/notes.txt.enc', import.meta.url));
const plainFixture = fileURLToPath(new URL('./fixtures/examples/decrypt-file/notes.txt', import.meta.url));

// Throwaway fixture-only values matching the encrypted fixture; kept out of the
// landing copy. Never used for any real file.
const FIXTURE_PASSPHRASE = 'fixture-passphrase-4821';
const WRONG_PASSPHRASE = 'fixture-passphrase-9999';

const PLAIN_SIZE = 108;
const PLAIN_SHA256 = 'a7b4c0a446390d80f46e1129c435bdca2cc1cdf7f142d9891d3ec0f5ab07ef75';
const ENC_SIZE = 159;
const ENC_SHA256 = '21879077b909c136da4f437fc36130e22a5d7299e5c2bfffaa35062a740d8bac';

const sha256 = (buf: Buffer) => createHash('sha256').update(buf).digest('hex');

// Selecting the file on the landing stage opens the workspace, where the
// Passphrase field (registry id "passphrase") and the run button appear.
async function chooseEncryptedFile(page: Page, file: string) {
  await page.locator('[data-wb-file]').setInputFiles(file);
  await expect(page.locator('[data-wb-run]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('input[name="passphrase"]')).toBeVisible({ timeout: 20_000 });
}

async function runDecrypt(page: Page) {
  await page.locator('[data-wb-run]').click();
}

async function downloadResult(page: Page, filename: string): Promise<Buffer> {
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('decrypt-file landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/files-tools\/decrypt-file\/$/);
  await expect(page.getByRole('heading', { name: 'Decrypt File', level: 1 })).toBeVisible();

  for (const id of ['open-encrypted-file', 'worked-example', 'file-format', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // No downloadable examples in the guide, and no trust phrases in the guide copy.
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local|never uploaded|not uploaded|leaves your device|stays on (your|this) device/i,
  );

  // Steps quote the real controls: file picker, Passphrase field, Decrypt File action.
  const steps = page.locator('.df-steps');
  await expect(steps).toContainText('Choose file');
  await expect(steps).toContainText('Passphrase');
  await expect(steps).toContainText('Decrypt File');
  await expect(page.locator('section[aria-labelledby="open-encrypted-file"] a[href$="/files-tools/encrypt-file/"]')).toBeVisible();

  // Worked example carries the probe-verified sizes and hashes exactly.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('notes.txt.enc');
  await expect(worked).toContainText(`${ENC_SIZE} bytes`);
  await expect(worked).toContainText(ENC_SHA256);
  await expect(worked).toContainText('Decrypted to notes.txt (108 B).');
  await expect(worked).toContainText(PLAIN_SHA256);
  await expect(page.locator('.df-rows').first()).toContainText('Download');

  // Format layout table matches the code offsets: 0-6 magic, 7-22 salt, 23-34 IV, 35-end segment.
  const format = page.locator('section[aria-labelledby="file-format"]');
  await expect(format.locator('.df-table tbody tr')).toHaveCount(4);
  await expect(format).toContainText('SMENC1');
  await expect(format).toContainText('16 bytes');
  await expect(format).toContainText('12 bytes');
  await expect(format).toContainText('120,000 iterations');
  await expect(format).toContainText('encrypted-notes.txt.enc');
  await expect(format).toContainText('notes.txt');

  // The guide itself never carries the fixture passphrase value.
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(FIXTURE_PASSPHRASE);

  // Main error rows quote the processor messages verbatim; detail stays closed.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('Decryption failed — wrong passphrase or corrupted file.');
  await expect(limits).toContainText('This file does not start with the Scribbleminds SMENC1 header. Choose a file produced by Encrypt File.');
  await expect(limits).toContainText('Enter the passphrase used to encrypt the file.');

  const details = page.locator('.df-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(details).toContainText('Choose at least one file first.');
  await expect(details).toContainText('no streaming or chunking');
  await expect(details).toContainText('51-byte');

  // Fixture pair on disk matches the published sizes, hashes and layout.
  const plain = await readFile(plainFixture);
  const enc = await readFile(encFixture);
  expect(plain.length).toBe(PLAIN_SIZE);
  expect(sha256(plain)).toBe(PLAIN_SHA256);
  expect(enc.length).toBe(ENC_SIZE);
  expect(sha256(enc)).toBe(ENC_SHA256);
  expect(enc.subarray(0, 7).toString('utf8')).toBe('SMENC1\n');
  expect(enc.length - 35).toBe(PLAIN_SIZE + 16);
  expect(enc.includes(Buffer.from('worked-example', 'utf8'))).toBe(false);

  // FAQ structured data aligns with any visible FAQs (none expected for this tool).
  const faqCount = await page.locator('.faq-item').count();
  const jsonLdText = await page.locator('script[type="application/ld+json"]').textContent();
  if (jsonLdText) {
    const jsonLd = JSON.parse(jsonLdText);
    const graph = jsonLd['@graph'] ?? [jsonLd];
    const faqNode = graph.find((node: { '@type': string }) => node['@type'] === 'FAQPage');
    if (faqCount > 0) {
      expect(faqNode).toBeTruthy();
      expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
        await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
      );
      expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
        await page.locator('.faq-answer p').allTextContents(),
      );
    } else {
      expect(faqNode).toBeFalsy();
    }
  }

  expect(uploads).toEqual([]);
});

test('decrypt-file fixture pair replays through the real controls: byte-equal recovery and verbatim refusals', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  const plain = await readFile(plainFixture);

  // Correct passphrase: result line, download name and bytes match the published example.
  await page.goto(ROUTE);
  await chooseEncryptedFile(page, encFixture);
  await expect(page.locator('input[name="passphrase"]')).toHaveAttribute('type', 'password');
  await page.locator('input[name="passphrase"]').fill(FIXTURE_PASSPHRASE);
  await runDecrypt(page);
  await expect(page.locator('[data-wb-meta]')).toHaveText('Decrypted to notes.txt (108 B).', { timeout: 60_000 });
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  const recovered = await downloadResult(page, 'notes.txt');
  expect(recovered.length).toBe(PLAIN_SIZE);
  expect(sha256(recovered)).toBe(PLAIN_SHA256);
  expect(recovered.equals(plain)).toBe(true);

  // Wrong passphrase: the single decryption-failed message, and no download.
  await page.goto(ROUTE);
  await chooseEncryptedFile(page, encFixture);
  await page.locator('input[name="passphrase"]').fill(WRONG_PASSPHRASE);
  await runDecrypt(page);
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('[data-wb-error]')).toHaveText('Decryption failed — wrong passphrase or corrupted file.');
  await expect(page.getByRole('link', { name: /Download notes\.txt/ })).toHaveCount(0);

  // Bad file: the plaintext fixture has no SMENC1 header and is refused as such.
  await page.goto(ROUTE);
  await chooseEncryptedFile(page, plainFixture);
  await page.locator('input[name="passphrase"]').fill(FIXTURE_PASSPHRASE);
  await runDecrypt(page);
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('[data-wb-error]')).toHaveText(
    'This file does not start with the Scribbleminds SMENC1 header. Choose a file produced by Encrypt File.',
  );
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // Empty passphrase: refused before the header check, with no download.
  await page.goto(ROUTE);
  await chooseEncryptedFile(page, encFixture);
  await runDecrypt(page);
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('[data-wb-error]')).toHaveText('Enter the passphrase used to encrypt the file.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  expect(uploads).toEqual([]);
});

test('decrypt-file with no file selected is refused in the app workspace with the processor message', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/app/decrypt-file/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-wb-error]')).toHaveText('Choose at least one file first.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);
});

test('decrypt-file landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for decrypt-file stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/decrypt-file/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.df-section')).toHaveCount(0);
});
