import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
// Installed Playwright types lag the runtime option; timers must keep
// advancing or the workbench stage never opens.
async function installFrozenClock(page: Page, time: string) {
  await (page.clock.install as (options: { time: Date; shouldAdvanceTime: boolean }) => Promise<void>)({
    time: new Date(time),
    shouldAdvanceTime: true,
  });
}

// decrypt-text is a security-suite workbench tool: a "Ciphertext (sm1:...)"
// textarea, a "Decryption passphrase" password field and the "Decrypt Text"
// action ([data-wb-run]). The processor branch
// (src/tools/suite/security-suite.ts decrypt-text) trims the input, strips an
// optional "sm1:" prefix, base64-decodes (mapping -_ to +/ and re-padding),
// refuses decoded payloads shorter than 29 bytes, then derives an AES-256 key
// with PBKDF2-HMAC-SHA-256 (120,000 iterations, salt = packed bytes 0-15) and
// calls subtle.decrypt({ name: 'AES-GCM', iv }) with iv = bytes 16-27 and the
// remaining bytes as ciphertext+tag. Every ciphertext, plaintext and error
// string below comes from tests/fixtures/examples/decrypt-text/cases.json,
// produced by replicating the encrypt/decrypt branches in
// .scratch/decrypt-text-probe/probe.mjs with fixed salt/IV bytes for a
// deterministic fixture. The passphrase used here is a throwaway fixture
// value; it is deliberately not quoted in the landing copy. The asserted
// outputs do not depend on the clock; the page clock is installed with
// shouldAdvanceTime so workbench timers keep advancing.
const ROUTE = '/security-tools/decrypt-text/';
const casesFile = fileURLToPath(
  new URL('./fixtures/examples/decrypt-text/cases.json', import.meta.url),
);
// Throwaway fixture passphrase (the fixture plaintext/ciphertext protect
// nothing). Keep in sync with .scratch/decrypt-text-probe/probe.mjs.
const FIXTURE_PASSPHRASE = 'probe-throwaway-passphrase-7';
const WRONG_PASSPHRASE = 'probe-wrong-passphrase-9';

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface DecryptCases {
  plaintext: string;
  plaintextUtf8Bytes: number;
  ciphertext: string;
  ciphertextWithoutPrefix: string;
  packedBytes: number;
  truncatedCiphertext: string;
  tamperedCiphertext: string;
  malformedCiphertext: string;
  shortCiphertext: string;
  errors: {
    wrongPassphraseOrTamperedOrTruncated: string;
    malformed: string;
    tooShort: string;
    emptyCiphertext: string;
    emptyPassphrase: string;
  };
}

async function loadCases(): Promise<DecryptCases> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as DecryptCases;
}

const ciphertextField = (page: Page) => page.getByLabel('Ciphertext (sm1:...)');
const passphraseField = (page: Page) => page.getByLabel('Decryption passphrase');

// The passphrase field can be hidden until the landing stage is opened; the
// first [data-wb-run] click opens the workspace (running with an empty
// passphrase), after which the field is visible and can be filled.
async function ensurePassphraseVisible(page: Page) {
  const field = passphraseField(page);
  if (await field.isVisible().catch(() => false)) return;
  await page.locator('[data-wb-run]').click();
  await expect(field).toBeVisible();
}

async function decrypt(page: Page, ciphertext: string, passphrase: string) {
  await ciphertextField(page).fill(ciphertext);
  await ensurePassphraseVisible(page);
  await passphraseField(page).fill(passphrase);
  await page.locator('[data-wb-run]').click();
}

// Raw textContent, not toContainText: the recovered output must match exactly.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectExactPlaintext(page: Page, expected: string) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected);
  await expect(page.locator('[data-wb-meta]')).toContainText('Decrypted successfully');
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

async function expectRefusal(page: Page, message: string) {
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText(message);
}

test('decrypt-text landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/security-tools/decrypt-text/');
});

test('decrypt-text replay: fixture ciphertext with matching passphrase returns the exact plaintext', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = await loadCases();
  await installFrozenClock(page, '2026-12-15T12:00:00Z');
  await page.goto(ROUTE);
  await decrypt(page, cases.ciphertext, FIXTURE_PASSPHRASE);
  await expectExactPlaintext(page, cases.plaintext);
});

test('decrypt-text replay: the same payload without the sm1: prefix also decrypts', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = await loadCases();
  await installFrozenClock(page, '2026-12-15T12:00:00Z');
  await page.goto(ROUTE);
  await decrypt(page, cases.ciphertextWithoutPrefix, FIXTURE_PASSPHRASE);
  await expectExactPlaintext(page, cases.plaintext);
});

test('decrypt-text refuses a wrong passphrase with the published message and shows no plaintext', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = await loadCases();
  await installFrozenClock(page, '2026-12-15T12:00:00Z');
  await page.goto(ROUTE);
  await decrypt(page, cases.ciphertext, WRONG_PASSPHRASE);
  await expectRefusal(page, cases.errors.wrongPassphraseOrTamperedOrTruncated);
  expect((await outputText(page)) ?? '').not.toContain(cases.plaintext);
});

test('decrypt-text refuses a truncated ciphertext with the same published message', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = await loadCases();
  await installFrozenClock(page, '2026-12-15T12:00:00Z');
  await page.goto(ROUTE);
  await decrypt(page, cases.truncatedCiphertext, FIXTURE_PASSPHRASE);
  await expectRefusal(page, cases.errors.wrongPassphraseOrTamperedOrTruncated);
  expect((await outputText(page)) ?? '').not.toContain(cases.plaintext);
});

test('decrypt-text refuses malformed base64 with the published message', async ({ page }) => {
  const cases = await loadCases();
  await installFrozenClock(page, '2026-12-15T12:00:00Z');
  await page.goto(ROUTE);
  await decrypt(page, cases.malformedCiphertext, FIXTURE_PASSPHRASE);
  await expectRefusal(page, cases.errors.malformed);
});

test('decrypt-text refuses a payload shorter than 29 bytes with the published message', async ({ page }) => {
  const cases = await loadCases();
  await installFrozenClock(page, '2026-12-15T12:00:00Z');
  await page.goto(ROUTE);
  await decrypt(page, cases.shortCiphertext, FIXTURE_PASSPHRASE);
  await expectRefusal(page, cases.errors.tooShort);
});

test('decrypt-text refuses empty ciphertext and empty passphrase with the published messages', async ({ page }) => {
  const cases = await loadCases();
  await installFrozenClock(page, '2026-12-15T12:00:00Z');
  await page.goto(ROUTE);
  await decrypt(page, '', FIXTURE_PASSPHRASE);
  await expectRefusal(page, cases.errors.emptyCiphertext);

  await decrypt(page, cases.ciphertext, '');
  await expectRefusal(page, cases.errors.emptyPassphrase);
});

test('decrypt-text landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for decrypt-text stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/decrypt-text/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.dt-guide')).toHaveCount(0);
  await expect(page.locator('.dt-section')).toHaveCount(0);
});
