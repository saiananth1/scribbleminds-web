import { expectPublicGuide } from './public-guide';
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

// encrypt-text is a security-suite workbench tool: a "Plaintext message"
// textarea, an "Encryption passphrase (min 4 chars)" password field and the
// "Encrypt Text" action ([data-wb-run]). The processor branch
// (src/tools/suite/security-suite.ts encrypt-text) refuses empty plaintext
// first, then any passphrase shorter than 4 characters, into a generated
// 16-byte salt and 12-byte IV (crypto.getRandomValues), derives an AES-256 key
// with PBKDF2-HMAC-SHA-256 (120,000 iterations) and calls
// subtle.encrypt({ name: 'AES-GCM', iv }), packs salt||iv||cipher+tag and
// returns `sm1:${toBase64(packed, true)}` (base64url, padding stripped). That
// branch was replicated in .scratch/encrypt-text-probe/probe.mjs with fresh
// random salt/IV per run — the same inputs produced different strings that
// both decrypt — and tests/fixtures/examples/encrypt-text/cases.json stores
// the structural expectations (plaintext byte count, packed byte count,
// character counts, error strings) the live tool is checked against here.
// The passphrase used here is a throwaway fixture value; it is deliberately
// not quoted in the landing copy. Correctness of a live ciphertext is proved
// by decrypting it in this spec with mirrored decrypt logic (below), not by
// comparing it with any stored string. The asserted outputs do not depend on
// the clock; the page clock is installed with shouldAdvanceTime so workbench
// timers keep advancing.
const ROUTE = '/security-tools/encrypt-text/';
const casesFile = fileURLToPath(
  new URL('./fixtures/examples/encrypt-text/cases.json', import.meta.url),
);
// Throwaway fixture passphrase (the fixture plaintext protects nothing).
// Keep in sync with .scratch/encrypt-text-probe/probe.mjs.
const FIXTURE_PASSPHRASE = 'probe-throwaway-passphrase-7';
const WRONG_PASSPHRASE = 'probe-wrong-passphrase-9';

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface EncryptCases {
  plaintext: string;
  plaintextUtf8Bytes: number;
  packedBytes: number;
  base64urlChars: number;
  totalOutputChars: number;
  errors: {
    emptyText: string;
    shortPassphrase: string;
  };
}

async function loadCases(): Promise<EncryptCases> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as EncryptCases;
}

const plaintextField = (page: Page) => page.getByLabel('Plaintext message');
const passphraseField = (page: Page) => page.getByLabel(/Encryption passphrase/);

// The passphrase field can be hidden until the landing stage is opened; the
// first [data-wb-run] click opens the workspace (running with an empty
// passphrase), after which the field is visible and can be filled.
async function ensurePassphraseVisible(page: Page) {
  const field = passphraseField(page);
  if (await field.isVisible().catch(() => false)) return;
  await page.locator('[data-wb-run]').click();
  await expect(field).toBeVisible();
}

async function encrypt(page: Page, plaintext: string, passphrase: string) {
  await plaintextField(page).fill(plaintext);
  await ensurePassphraseVisible(page);
  await passphraseField(page).fill(passphrase);
  await page.locator('[data-wb-run]').click();
}

// Raw textContent, not toContainText: the sm1: output must match exactly.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function pollOutput(page: Page): Promise<string> {
  let value: string | null = null;
  await expect
    .poll(async () => {
      value = await outputText(page);
      return value;
    }, { timeout: 20_000 })
    .toMatch(/^sm1:/);
  return (value ?? '').trim();
}

async function expectRefusal(page: Page, message: string) {
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText(message);
}

// Mirrored decrypt branch (security-suite.ts decrypt-text + deriveAesKey),
// used only to prove a live encrypt output opens with the fixture passphrase
// and rejects a wrong one. Node's global crypto is WebCrypto with the same
// algorithm parameters as the browser branch.
function fromBase64(input: string): Uint8Array<ArrayBuffer> {
  const normalized = input.trim().replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function deriveAesKey(passphrase: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 120_000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function decryptInSpec(rawInput: string, passphrase: string): Promise<string> {
  const raw = String(rawInput || '').trim();
  const pass = String(passphrase || '');
  if (!raw) throw new Error('Paste encrypted ciphertext to decrypt.');
  if (!pass) throw new Error('Enter the decryption passphrase.');
  const payload = raw.startsWith('sm1:') ? raw.slice(4) : raw;
  let packed: Uint8Array<ArrayBuffer>;
  try {
    packed = fromBase64(payload);
  } catch {
    throw new Error('Invalid ciphertext format.');
  }
  if (packed.length < 29) throw new Error('Ciphertext is too short or corrupted.');
  const salt = new Uint8Array(packed.slice(0, 16));
  const iv = new Uint8Array(packed.slice(16, 28));
  const cipher = new Uint8Array(packed.slice(28));
  try {
    const key = await deriveAesKey(pass, salt);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
    return new TextDecoder().decode(plain);
  } catch {
    throw new Error('Decryption failed. Verify your passphrase and ciphertext.');
  }
}

test('encrypt-text landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  const cases = await loadCases();

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/security-tools\/encrypt-text\/$/);
  await expect(page.getByRole('heading', { name: 'Encrypt Text (AES-GCM)', level: 1 })).toBeVisible();

  for (const id of ['encrypt-steps', 'worked-example', 'output-format', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; there is no example download.
  const steps = page.locator('.et-steps');
  await expect(steps).toContainText('Plaintext message');
  await expect(steps).toContainText('Encryption passphrase (min 4 chars)');
  await expect(steps).toContainText('Encrypt Text');
  await expect(page.locator('.et-guide a[href^="/examples/"], .et-guide [download]')).toHaveCount(0);
  // Scoped to .et-guide: workspace chrome outside this section is not landing copy.
  await expect(page.locator('.et-guide')).not.toContainText(BANNED_PHRASES);
  const guideText = ((await page.locator('.et-guide').textContent()) ?? '').toLowerCase();
  for (const banned of [
    'runs in your browser',
    'no sign-up required',
    'no sign up required',
    'original stays intact',
    'no uploads required',
    'zero uploads',
    'never leaves your browser',
    'not uploaded',
  ]) {
    expect(guideText).not.toContain(banned);
  }

  // Worked example fixes the plaintext and structural counts only: salt/IV
  // are fresh per run, so no fixed ciphertext is (or can be) quoted, and the
  // fixture passphrase is not printed in the guide.
  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText(cases.plaintext);
  await expect(worked).toContainText('57 UTF-8 bytes');
  await expect(worked).toContainText('135 base64url');
  await expect(worked).toContainText('139 characters in total');
  expect(guideText).not.toContain(FIXTURE_PASSPHRASE);

  // Output-format section: byte layout, KDF constants and size arithmetic from the code.
  expect(cases.plaintextUtf8Bytes).toBe(57);
  expect(cases.packedBytes).toBe(57 + 16 + 12 + 16);
  expect(cases.base64urlChars).toBe(135);
  expect(cases.totalOutputChars).toBe(139);
  const format = page.locator('section[aria-labelledby="output-format"]');
  await expect(format).toContainText('Bytes 0–15: salt (16 bytes)');
  await expect(format).toContainText('120,000');
  await expect(format).toContainText('Bytes 16–27: IV (12 bytes)');
  await expect(format).toContainText('Bytes 28 to the end');
  await expect(format).toContainText('128-bit');
  await expect(format).toContainText('101 packed');
  await expect(format).toContainText('getRandomValues');

  // Technical detail stays in a single closed disclosure.
  const details = page.locator('.et-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

  // Failures quote the processor messages verbatim; the passphrase rule is the coded <4 check.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText(cases.errors.emptyText);
  await expect(limits).toContainText(cases.errors.shortPassphrase);
  await expect(limits).toContainText('Minimum passphrase length: 4');
  await expect(limits).toContainText('Exactly 4');

  // Visible FAQs and structured data align 1:1 when FAQs exist.
  const visibleQuestions = (await page.locator('.faq-item summary').allTextContents()).map((v) => v.trim());
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  if (visibleQuestions.length > 0) {
    const visibleAnswers = await page.locator('.faq-answer p').allTextContents();
    expect(faqNode).toBeTruthy();
    expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(visibleQuestions);
    expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(visibleAnswers);
  } else {
    expect(faqNode).toBeUndefined();
  }
  const appNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'WebApplication');
  expect(appNode).toMatchObject({ name: 'Encrypt Text (AES-GCM)', isAccessibleForFree: true });

  expect(uploads).toEqual([]);
});

test('encrypt-text replay: live output is an sm1: base64url string of exact decoded length that decrypts in spec to the plaintext', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = await loadCases();
  await installFrozenClock(page, '2026-12-15T12:00:00Z');
  await page.goto(ROUTE);

  await encrypt(page, cases.plaintext, FIXTURE_PASSPHRASE);
  const first = await pollOutput(page);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  await expect(page.locator('[data-wb-meta]')).toContainText('AES-256-GCM + PBKDF2 (120,000 SHA-256 iterations)');

  // Shape: sm1: prefix, base64url charset only, padding stripped, exact counts.
  expect(first).toMatch(/^sm1:[A-Za-z0-9_-]+$/);
  expect(first.slice(4)).not.toContain('=');
  expect(first.slice(4)).not.toContain('+');
  expect(first.slice(4)).not.toContain('/');
  expect(first.length).toBe(cases.totalOutputChars);
  expect(first.slice(4).length).toBe(cases.base64urlChars);
  expect(fromBase64(first.slice(4)).length).toBe(cases.plaintextUtf8Bytes + 16 + 12 + 16);
  expect(fromBase64(first.slice(4)).length).toBe(cases.packedBytes);

  // Interop: mirrored decrypt recovers the exact plaintext; a wrong
  // passphrase fails instead of returning altered text.
  await expect(decryptInSpec(first, FIXTURE_PASSPHRASE)).resolves.toBe(cases.plaintext);
  await expect(decryptInSpec(first, WRONG_PASSPHRASE)).rejects.toThrow(
    'Decryption failed. Verify your passphrase and ciphertext.',
  );

  // Fresh salt/IV per run: the same inputs encrypt to a different string of
  // the same length, which also decrypts to the same plaintext.
  await encrypt(page, cases.plaintext, FIXTURE_PASSPHRASE);
  // Poll until the output actually changes (a stale first-run value can linger briefly).
  await expect.poll(async () => pollOutput(page), { timeout: 30_000 }).not.toBe(first);
  const second = await pollOutput(page);
  expect(second.length).toBe(cases.totalOutputChars);
  expect(fromBase64(second.slice(4)).length).toBe(cases.packedBytes);
  await expect(decryptInSpec(second, FIXTURE_PASSPHRASE)).resolves.toBe(cases.plaintext);
});

test('encrypt-text refuses empty plaintext with the published message', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = await loadCases();
  await installFrozenClock(page, '2026-12-15T12:00:00Z');
  await page.goto(ROUTE);

  // Empty plaintext is checked before passphrase length: both fields empty
  // still reports the empty-text message, as does empty text with a valid
  // passphrase.
  await encrypt(page, '', '');
  await expectRefusal(page, cases.errors.emptyText);

  await encrypt(page, '', FIXTURE_PASSPHRASE);
  await expectRefusal(page, cases.errors.emptyText);
  expect((await outputText(page)) ?? '').not.toMatch(/^sm1:/);
});

test('encrypt-text refuses an empty or under-4-character passphrase with the published message', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = await loadCases();
  await installFrozenClock(page, '2026-12-15T12:00:00Z');
  await page.goto(ROUTE);

  // The encrypt branch has a single passphrase check (length < 4), so an
  // empty passphrase and a 3-character passphrase get the same message.
  await encrypt(page, cases.plaintext, '');
  await expectRefusal(page, cases.errors.shortPassphrase);
  expect((await outputText(page)) ?? '').not.toMatch(/^sm1:/);

  await encrypt(page, cases.plaintext, 'abc');
  await expectRefusal(page, cases.errors.shortPassphrase);
  expect((await outputText(page)) ?? '').not.toMatch(/^sm1:/);
});

test('encrypt-text landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for encrypt-text stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/encrypt-text/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.et-guide')).toHaveCount(0);
  await expect(page.locator('.et-section')).toHaveCount(0);
});
