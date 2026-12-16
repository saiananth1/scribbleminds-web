import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Scheme verified from src/tools/suite/files-extras.ts (encrypt-file branch
// and the shared deriveKey helper): magic "SMENC1\n" (7 bytes), then a fresh
// 16-byte PBKDF2 salt and a fresh 12-byte AES-GCM IV drawn with
// crypto.getRandomValues per encryption, then the encrypted segment.
// Passphrase minimum is 8 characters (length < 8 refused); the value is
// UTF-8 encoded untrimmed. PBKDF2-HMAC-SHA-256 at a fixed 120,000 iterations
// (not stored in the file) derives a non-extractable 256-bit AES-GCM key;
// no tagLength/additionalData is passed, so the segment is plaintext + 16.
// The plaintext fixture in tests/fixtures/examples/encrypt-file/ was written
// by .scratch/encrypt-file-probe/probe.mjs mirroring that code with fresh
// random salt/IV per run; encrypted bytes differ per run, only the +51 size
// is deterministic. This spec decrypts live browser output with a WebCrypto
// mirror of the decrypt-file branch and never asserts exact ciphertext.
const ROUTE = '/files-tools/encrypt-file/';

const plainFixture = fileURLToPath(new URL('./fixtures/examples/encrypt-file/memo.txt', import.meta.url));

// Throwaway fixture-only values kept out of the landing copy. Never used for
// any real file.
const FIXTURE_PASSPHRASE = 'fixture-passphrase-4821';
const WRONG_PASSPHRASE = 'fixture-passphrase-9999';
const SHORT_PASSPHRASE = '1234567';

const PLAIN_SIZE = 117;
const PLAIN_SHA256 = 'c73bf7154600c81e9e522c9a8f8a0416d26bb64245e845711a42bf976ae86cb9';
const ENC_SIZE = 168;

const sha256 = (buf: Buffer) => createHash('sha256').update(buf).digest('hex');

// Mirrored decrypt logic (decrypt-file branch of files-extras.ts) run in the
// spec via Node WebCrypto: slice salt/IV/segment, re-derive, decrypt.
async function decryptMirror(enc: Buffer, passphrase: string): Promise<Buffer> {
  expect(enc.subarray(0, 7).toString('utf8')).toBe('SMENC1\n');
  const salt = new Uint8Array(enc.subarray(7, 23));
  const iv = new Uint8Array(enc.subarray(23, 35));
  const cipher = new Uint8Array(enc.subarray(35));
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 120_000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
  return Buffer.from(plain);
}

// Selecting the file on the landing stage opens the workspace, where the
// Passphrase field (registry id "passphrase") and the run button appear.
async function choosePlainFile(page: Page, file: string) {
  await page.locator('[data-wb-file]').setInputFiles(file);
  await expect(page.locator('[data-wb-run]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('input[name="passphrase"]')).toBeVisible({ timeout: 20_000 });
}

async function runEncrypt(page: Page) {
  await page.locator('[data-wb-run]').click();
}

async function downloadResult(page: Page, filename: string): Promise<Buffer> {
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('encrypt-file landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/files-tools/encrypt-file/');
});

test('encrypt-file replays through the real controls: structure holds and spec-side decrypt recovers the plaintext', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  const plain = await readFile(plainFixture);

  // Valid passphrase: result line, download name and container structure match
  // the published example; ciphertext bytes themselves are random per run.
  await page.goto(ROUTE);
  await choosePlainFile(page, plainFixture);
  await expect(page.locator('input[name="passphrase"]')).toHaveAttribute('type', 'password');
  await page.locator('input[name="passphrase"]').fill(FIXTURE_PASSPHRASE);
  await runEncrypt(page);
  await expect(page.locator('[data-wb-meta]')).toHaveText('Encrypted memo.txt with AES-256-GCM (PBKDF2, 120k iterations).', { timeout: 60_000 });
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  const enc = await downloadResult(page, 'memo.txt.enc');
  expect(enc.length).toBe(PLAIN_SIZE + 51);
  expect(enc.length).toBe(ENC_SIZE);
  expect(enc.subarray(0, 7).toString('utf8')).toBe('SMENC1\n');
  expect(enc.length - 35).toBe(PLAIN_SIZE + 16);
  expect(enc.includes(Buffer.from('worked-example', 'utf8'))).toBe(false);

  // Decrypt the live browser output in-spec with the mirrored scheme: the
  // plaintext comes back byte-equal, and a wrong passphrase fails the tag.
  const recovered = await decryptMirror(enc, FIXTURE_PASSPHRASE);
  expect(recovered.length).toBe(PLAIN_SIZE);
  expect(sha256(recovered)).toBe(PLAIN_SHA256);
  expect(recovered.equals(plain)).toBe(true);
  await expect(decryptMirror(enc, WRONG_PASSPHRASE)).rejects.toThrow();

  // Empty passphrase: refused with the at-least-8 message, and no download.
  await page.goto(ROUTE);
  await choosePlainFile(page, plainFixture);
  await runEncrypt(page);
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('[data-wb-error]')).toHaveText('Enter a passphrase of at least 8 characters.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  // Short passphrase (7 characters): same refusal, as coded.
  await page.goto(ROUTE);
  await choosePlainFile(page, plainFixture);
  await page.locator('input[name="passphrase"]').fill(SHORT_PASSPHRASE);
  await runEncrypt(page);
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('[data-wb-error]')).toHaveText('Enter a passphrase of at least 8 characters.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);

  expect(uploads).toEqual([]);
});

test('encrypt-file with no file selected is refused in the app workspace with the processor message', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/app/encrypt-file/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-wb-error]')).toHaveText('Choose at least one file first.');
  await expect(page.getByRole('link', { name: /Download/ })).toHaveCount(0);
});

test('encrypt-file landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for encrypt-file stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/encrypt-file/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ef-section')).toHaveCount(0);
});
