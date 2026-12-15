import { expectPublicGuide } from './public-guide';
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

test('encrypt-file landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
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
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/files-tools\/encrypt-file\/$/);
  await expect(page.getByRole('heading', { name: 'Encrypt File', level: 1 })).toBeVisible();

  for (const id of ['encrypt-a-file', 'worked-example', 'file-format', 'passphrase-and-limits']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // No downloadable examples in the guide, and no trust phrases in the guide copy.
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local|never uploaded|not uploaded|leaves your device|stays on (your|this) device/i,
  );

  // Steps quote the real controls: file picker, Passphrase field, Encrypt File action.
  const steps = page.locator('.ef-steps');
  await expect(steps).toContainText('Choose file');
  await expect(steps).toContainText('Passphrase');
  await expect(steps).toContainText('Encrypt File');
  await expect(page.locator('section[aria-labelledby="file-format"] a[href$="/files-tools/decrypt-file/"]').first()).toBeVisible();

  // Worked example is structural: plaintext size/hash, deterministic +51 size,
  // and the verbatim result line. No ciphertext hash is published.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('memo.txt');
  await expect(worked).toContainText(`${PLAIN_SIZE} B`);
  await expect(worked).toContainText(PLAIN_SHA256);
  await expect(worked).toContainText(`${ENC_SIZE} B`);
  await expect(worked).toContainText('Encrypted memo.txt with AES-256-GCM (PBKDF2, 120k iterations).');
  await expect(page.locator('.ef-rows').first()).toContainText('Download');

  // Container layout table matches the code offsets: 0-6 magic, 7-22 salt, 23-34 IV, 35-end segment.
  const format = page.locator('section[aria-labelledby="file-format"]');
  await expect(format.locator('.ef-table tbody tr')).toHaveCount(4);
  await expect(format).toContainText('SMENC1');
  await expect(format).toContainText('16 bytes');
  await expect(format).toContainText('12 bytes');
  await expect(format).toContainText('120,000 iterations');
  await expect(format).toContainText('memo.txt.enc.enc');
  await expect(format).toContainText('crypto.getRandomValues');

  // The guide itself never carries the fixture passphrase value.
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(FIXTURE_PASSPHRASE);

  // Main passphrase rows quote the processor message and the no-recovery fact; detail stays closed.
  const limits = page.locator('section[aria-labelledby="passphrase-and-limits"]');
  await expect(limits).toContainText('Enter a passphrase of at least 8 characters.');
  await expect(limits).toContainText('Forgotten passphrase');
  await expect(limits).toContainText('no confirmation');

  const details = page.locator('.ef-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(details).toContainText('Choose at least one file first.');
  await expect(details).toContainText('no streaming or chunking');
  await expect(details).toContainText('51-byte');

  // Plaintext fixture on disk matches the published size and hash.
  const plain = await readFile(plainFixture);
  expect(plain.length).toBe(PLAIN_SIZE);
  expect(sha256(plain)).toBe(PLAIN_SHA256);
  expect(ENC_SIZE - PLAIN_SIZE).toBe(51);
  expect(ENC_SIZE - 35).toBe(PLAIN_SIZE + 16);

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
