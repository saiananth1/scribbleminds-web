import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { Buffer } from 'node:buffer';
import { createHmac, timingSafeEqual } from 'node:crypto';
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

// jwt-generator is a developer-suite workbench tool: a "JWT payload JSON"
// textarea, an "HS256 secret" plain text field and the "Sign JWT" action
// ([data-wb-run]). The processor branch (src/tools/suite/dev-suite.ts
// jwt-generator) checks the secret first ('Enter an HS256 signing secret.'),
// parses the payload field as JSON ('Payload must be valid JSON.'), fixes the
// header as {"alg":"HS256","typ":"JWT"}, re-emits the parsed payload with
// JSON.stringify (compact), base64url-encodes both (UTF-8, +/ -> -_, no '='
// padding), then signs `${header}.${payload}` with crypto.subtle HMAC-SHA-256
// using the UTF-8 bytes of the secret as a raw, non-exportable, sign-only key.
// It adds no iat/exp or any other claim and reads no clock, so the fixed
// iat/exp in the fixture are literal payload claims. Every token segment,
// payload and error string below comes from
// tests/fixtures/examples/jwt-generator/cases.json, produced by replicating
// that branch in .scratch/jwt-generator-probe/probe.mjs. The secret used here
// is a throwaway fixture value; it is deliberately not quoted in the landing
// copy or in cases.json. Playwright runs in Node, so each browser-produced
// token is verified independently below by recomputing its HMAC with
// node:crypto createHmac('sha256', secret) — never by trusting the page.
const ROUTE = '/developer-tools/jwt-generator/';
const casesFile = fileURLToPath(
  new URL('./fixtures/examples/jwt-generator/cases.json', import.meta.url),
);
// Throwaway fixture secret (the fixture payload protects nothing). Keep in
// sync with .scratch/jwt-generator-probe/probe.mjs.
const FIXTURE_SECRET = 'probe-throwaway-secret-7';

const BANNED_PHRASES = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;

interface JwtCases {
  payloadInput: string;
  payloadInputSpaced: string;
  payloadObject: Record<string, unknown>;
  payloadJsonCompact: string;
  headerJson: string;
  headerSegment: string;
  payloadSegment: string;
  signingInput: string;
  signatureSegment: string;
  signaturePrefix: string;
  signatureLength: number;
  token: string;
  meta: string;
  decodedHeader: Record<string, unknown>;
  decodedPayload: Record<string, unknown>;
  spacedInputYieldsSameToken: boolean;
  emptyPayload: { payloadJson: string; payloadSegment: string; token: string };
  nonObjectPayload123: { payloadJson: string; payloadSegment: string; token: string };
  errors: {
    emptySecret: string;
    invalidJson: string;
    emptySecretBeforeInvalidJson: string;
  };
}

async function loadCases(): Promise<JwtCases> {
  return JSON.parse(await readFile(casesFile, 'utf8')) as JwtCases;
}

const payloadField = (page: Page) => page.getByLabel('JWT payload JSON');
const secretField = (page: Page) => page.getByLabel('HS256 secret');

// Fields past the primary one can be hidden until the landing stage is
// opened; the first [data-wb-run] click opens the workspace, after which the
// field is visible and can be filled.
async function ensureFieldVisible(page: Page, field: Locator) {
  if (await field.isVisible().catch(() => false)) return;
  await page.locator('[data-wb-run]').click();
  await expect(field).toBeVisible();
}

async function sign(page: Page, payload: string, secret: string) {
  await ensureFieldVisible(page, payloadField(page));
  await payloadField(page).fill(payload);
  await ensureFieldVisible(page, secretField(page));
  await secretField(page).fill(secret);
  await page.locator('[data-wb-run]').click();
}

// Raw textContent, not toContainText: the produced token must match exactly.
async function outputText(page: Page): Promise<string | null> {
  return page.evaluate(() => document.querySelector('[data-wb-output] pre')?.textContent ?? null);
}

async function expectExactToken(page: Page, expected: string) {
  await expect.poll(() => outputText(page), { timeout: 20_000 }).toBe(expected);
  await expect(page.locator('[data-wb-meta]')).toContainText('Signed HS256 JWT');
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

// Independent verification in Node: split the browser-produced token, decode
// both JSON segments exactly, and recompute the signature with node:crypto.
function verifyHs256Independently(
  token: string,
  cases: JwtCases,
  expectedPayloadJson: string,
  expectedPayloadSegment: string,
) {
  const parts = token.trim().split('.');
  expect(parts).toHaveLength(3);
  expect(parts[0]).toBe(cases.headerSegment);
  expect(parts[1]).toBe(expectedPayloadSegment);
  expect(parts[2]).toHaveLength(cases.signatureLength);

  const headerText = Buffer.from(parts[0], 'base64url').toString('utf8');
  const payloadText = Buffer.from(parts[1], 'base64url').toString('utf8');
  expect(headerText).toBe(cases.headerJson);
  expect(payloadText).toBe(expectedPayloadJson);
  expect(JSON.parse(headerText)).toEqual(cases.decodedHeader);

  const signingInput = `${parts[0]}.${parts[1]}`;
  const expectedSignature = createHmac('sha256', FIXTURE_SECRET)
    .update(signingInput, 'utf8')
    .digest('base64url');
  expect(parts[2]).toBe(expectedSignature);
  expect(
    timingSafeEqual(Buffer.from(parts[2], 'base64url'), Buffer.from(expectedSignature, 'base64url')),
  ).toBe(true);
  return parts;
}

async function expectRefusal(page: Page, message: string) {
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText(message);
}

test('jwt-generator landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/developer-tools/jwt-generator/');
});

test('jwt-generator replay: fixed payload and secret produce the exact token with an independently verified signature', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = await loadCases();
  // The signing branch reads no clock and adds no timestamps; the advancing
  // frozen clock only keeps workbench timers moving (sibling pattern).
  await installFrozenClock(page, '2026-12-15T12:00:00Z');
  await page.goto(ROUTE);
  await sign(page, cases.payloadInput, FIXTURE_SECRET);
  await expectExactToken(page, cases.token);
  const parts = verifyHs256Independently(
    (await outputText(page)) ?? '',
    cases,
    cases.payloadJsonCompact,
    cases.payloadSegment,
  );
  expect(JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))).toEqual(cases.decodedPayload);
  expect(`${parts[0]}.${parts[1]}`).toBe(cases.signingInput);
  expect(parts[2]).toBe(cases.signatureSegment);
});

test('jwt-generator replay: spaced payload JSON produces the same token', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = await loadCases();
  expect(cases.spacedInputYieldsSameToken).toBe(true);
  await installFrozenClock(page, '2026-12-15T12:00:00Z');
  await page.goto(ROUTE);
  await sign(page, cases.payloadInputSpaced, FIXTURE_SECRET);
  await expectExactToken(page, cases.token);
  verifyHs256Independently((await outputText(page)) ?? '', cases, cases.payloadJsonCompact, cases.payloadSegment);
});

test('jwt-generator replay: empty payload field signs the empty object', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = await loadCases();
  await installFrozenClock(page, '2026-12-15T12:00:00Z');
  await page.goto(ROUTE);
  await sign(page, '', FIXTURE_SECRET);
  await expectExactToken(page, cases.emptyPayload.token);
  verifyHs256Independently(
    (await outputText(page)) ?? '',
    cases,
    cases.emptyPayload.payloadJson,
    cases.emptyPayload.payloadSegment,
  );
});

test('jwt-generator replay: a non-object JSON payload is signed as-is', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = await loadCases();
  await installFrozenClock(page, '2026-12-15T12:00:00Z');
  await page.goto(ROUTE);
  await sign(page, cases.nonObjectPayload123.payloadJson, FIXTURE_SECRET);
  await expectExactToken(page, cases.nonObjectPayload123.token);
  verifyHs256Independently(
    (await outputText(page)) ?? '',
    cases,
    cases.nonObjectPayload123.payloadJson,
    cases.nonObjectPayload123.payloadSegment,
  );
});

test('jwt-generator refuses invalid JSON with the published message and shows no token', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = await loadCases();
  await installFrozenClock(page, '2026-12-15T12:00:00Z');
  await page.goto(ROUTE);
  await sign(page, '{"sub":', FIXTURE_SECRET);
  await expectRefusal(page, cases.errors.invalidJson);
  expect((await outputText(page)) ?? '').not.toContain(cases.token);
  expect((await outputText(page)) ?? '').not.toContain('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.');
});

test('jwt-generator refuses an empty secret with the published message, before the payload is parsed', async ({ page }) => {
  test.setTimeout(120_000);
  const cases = await loadCases();
  await installFrozenClock(page, '2026-12-15T12:00:00Z');
  await page.goto(ROUTE);
  await sign(page, cases.payloadInput, '');
  await expectRefusal(page, cases.errors.emptySecret);
  expect((await outputText(page)) ?? '').not.toContain(cases.token);

  // Secret is checked first: invalid JSON with an empty secret still reports
  // the secret message, matching cases.errors.emptySecretBeforeInvalidJson.
  expect(cases.errors.emptySecretBeforeInvalidJson).toBe(cases.errors.emptySecret);
  await sign(page, '{"sub":', '');
  await expectRefusal(page, cases.errors.emptySecretBeforeInvalidJson);
});

test('jwt-generator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for jwt-generator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/jwt-generator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.jwt-guide')).toHaveCount(0);
  await expect(page.locator('.jwt-section')).toHaveCount(0);
});
