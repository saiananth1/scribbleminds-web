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

// hmac-generator is a developer-suite workbench tool: a "Message payload"
// textarea, a "Secret key" text field and a "Hash algorithm" select
// (SHA-256 / SHA-512), run with "Compute HMAC" ([data-wb-run]). The processor
// branch (src/tools/suite/dev-suite.ts hmac-generator) UTF-8-encodes the
// secret as a raw HMAC key and the message as the signed data via
// crypto.subtle.importKey / crypto.subtle.sign, then renders lowercase hex
// and standard Base64 lines with an "HMAC-<algorithm>" status. Every digest
// and error string below comes from
// tests/fixtures/examples/hmac-generator/cases.json, produced by
// .scratch/hmac-generator-probe/probe.mjs, which asserts the mirrored
// WebCrypto path matches Node crypto.createHmac (same RFC 2104 HMAC
// specification) byte-for-byte. All fixture keys/messages are throwaway
// probe values. HMAC is deterministic, so the asserted digests are exact.
// The asserted outputs do not depend on the clock; the page clock is
// installed with shouldAdvanceTime so workbench timers keep advancing.
const ROUTE = '/developer-tools/hmac-generator/';
const casesFile = fileURLToPath(
  new URL('./fixtures/examples/hmac-generator/cases.json', import.meta.url),
);

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface HmacCase {
  id: string;
  algorithm: 'SHA-256' | 'SHA-512';
  message: string;
  secret: string;
  messageUtf8Bytes: number;
  secretUtf8Bytes: number;
  digestBytes: number;
  hexLength: number;
  hex: string;
  base64: string;
  text: string;
  meta: string;
}

interface HmacCases {
  cases: HmacCase[];
  errors: { emptySecret: string };
}

async function loadCases(): Promise<HmacCases> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as HmacCases;
}

function caseById(cases: HmacCases, id: string): HmacCase {
  const found = cases.cases.find((c) => c.id === id);
  if (!found) throw new Error(`missing fixture case ${id}`);
  return found;
}

const messageField = (page: Page) => page.getByLabel('Message payload');
const secretField = (page: Page) => page.getByLabel('Secret key');
const algorithmField = (page: Page) => page.getByLabel('Hash algorithm');

// Fields can be hidden until the landing stage is opened; the first
// [data-wb-run] click opens the workspace (running with an empty secret),
// after which the fields are visible and can be filled.
async function ensureVisible(page: Page, field: ReturnType<typeof secretField>) {
  if (await field.isVisible().catch(() => false)) return;
  await page.locator('[data-wb-run]').click();
  await expect(field).toBeVisible();
}

async function compute(page: Page, c: Pick<HmacCase, 'message' | 'secret' | 'algorithm'>) {
  await messageField(page).fill(c.message);
  await ensureVisible(page, secretField(page));
  await secretField(page).fill(c.secret);
  await ensureVisible(page, algorithmField(page));
  await algorithmField(page).selectOption(c.algorithm);
  await page.locator('[data-wb-run]').click();
}

// Raw textContent, not toContainText: the output must match exactly.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectExactDigest(page: Page, expected: HmacCase) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected.text);
  await expect(page.locator('[data-wb-meta]')).toContainText(expected.meta);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

async function expectRefusal(page: Page, message: string) {
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText(message);
}

test('hmac-generator landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/developer-tools/hmac-generator/');
});

test('hmac-generator replay: worked message and throwaway secret return the exact SHA-256 digest', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = await loadCases();
  await installFrozenClock(page, '2026-12-15T12:00:00Z');
  await page.goto(ROUTE);
  await compute(page, caseById(cases, 'sha256-worked'));
  await expectExactDigest(page, caseById(cases, 'sha256-worked'));
});

test('hmac-generator replay: same inputs with SHA-512 return the exact 128-character hex digest', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = await loadCases();
  await installFrozenClock(page, '2026-12-15T12:00:00Z');
  await page.goto(ROUTE);
  await compute(page, caseById(cases, 'sha512-worked'));
  await expectExactDigest(page, caseById(cases, 'sha512-worked'));
});

test('hmac-generator replay: unicode message and secret are signed as UTF-8 bytes in both algorithms', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = await loadCases();
  await installFrozenClock(page, '2026-12-15T12:00:00Z');
  await page.goto(ROUTE);

  const unicode256 = caseById(cases, 'sha256-unicode');
  expect(unicode256.messageUtf8Bytes).toBe(34);
  await compute(page, unicode256);
  await expectExactDigest(page, unicode256);

  const unicode512 = caseById(cases, 'sha512-unicode');
  await compute(page, unicode512);
  await expectExactDigest(page, unicode512);
});

test('hmac-generator replay: an empty message still signs zero bytes in both algorithms', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = await loadCases();
  await installFrozenClock(page, '2026-12-15T12:00:00Z');
  await page.goto(ROUTE);

  const empty256 = caseById(cases, 'sha256-empty-message');
  expect(empty256.message).toBe('');
  await compute(page, empty256);
  await expectExactDigest(page, empty256);

  const empty512 = caseById(cases, 'sha512-empty-message');
  await compute(page, empty512);
  await expectExactDigest(page, empty512);
});

test('hmac-generator refuses an empty secret with the published message and shows no digest', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = await loadCases();
  const worked = caseById(cases, 'sha256-worked');
  await installFrozenClock(page, '2026-12-15T12:00:00Z');
  await page.goto(ROUTE);
  await compute(page, { message: worked.message, secret: '', algorithm: 'SHA-256' });
  await expectRefusal(page, cases.errors.emptySecret);
  expect((await outputText(page)) ?? '').not.toContain(worked.hex);
});

test('hmac-generator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for hmac-generator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/hmac-generator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.hm-guide')).toHaveCount(0);
  await expect(page.locator('.hm-section')).toHaveCount(0);
});
