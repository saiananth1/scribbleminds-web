import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Expected downloads were produced by replicating the tool's own code
// (src/tools/suite/calc-extras.ts vcard-qr branch + qrOutput, and
// src/tools/suite/qr-code.ts) in .scratch/vcard-qr-probe/probe.mjs, which
// wrote the fixtures in tests/fixtures/examples/vcard-qr/ and asserted the
// exact payload strings there. The probe copies the QR encoder logic with
// only TypeScript types stripped, so downloaded SVGs should match
// byte-for-byte.
const fixture = (name: string) =>
  fileURLToPath(new URL(`./fixtures/examples/vcard-qr/${name}`, import.meta.url));
const ROUTE = '/utilities-tools/vcard-qr/';
const ACTION = 'Contact QR Code (vCard)';
const ADA_PAYLOAD =
  'BEGIN:VCARD\nVERSION:3.0\nFN:Ada Lovelace\nORG:Scribbleminds\nTEL;TYPE=CELL:+1-555-0100\nEMAIL:ada@example.com\nEND:VCARD';
const SPECIAL_PAYLOAD =
  'BEGIN:VCARD\nVERSION:3.0\nFN:Doe, Jane; Ops\nORG:Foo, Inc.; Ltd \\ Co\nTEL;TYPE=CELL:+1-555-0100\nEND:VCARD';
const MINIMAL_PAYLOAD = 'BEGIN:VCARD\nVERSION:3.0\nFN:Contact\nEND:VCARD';
const TOO_LONG_ERROR =
  'Text is too long for a local QR code (max 180 bytes at ECC medium). Shorten it or split it across codes.';

// Name is the primary field, so it is usable on the landing stage. Phone,
// Email and Organization are secondary fields and may be hidden there until
// the first run opens the workspace, so open the stage first when hidden
// and wait for the field to be visible. Locators are by input name (not by
// label text) so the guide paragraphs quoting those labels cannot collide.
async function ensureWorkspace(page: Page) {
  const phone = page.locator('input[name="phone"]');
  if (!(await phone.isVisible().catch(() => false))) {
    await page.locator('[data-wb-run]').click();
    await expect(phone).toBeVisible({ timeout: 15000 });
  }
}

async function generate(
  page: Page,
  values: { name: string; phone?: string; email?: string; org?: string },
) {
  await page.locator('input[name="name"]').fill(values.name);
  await ensureWorkspace(page);
  if (values.phone !== undefined) await page.locator('input[name="phone"]').fill(values.phone);
  if (values.email !== undefined) await page.locator('input[name="email"]').fill(values.email);
  if (values.org !== undefined) await page.locator('input[name="org"]').fill(values.org);
  await page.locator('[data-wb-run]').click();
}

async function download(page: Page, filename: string) {
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 15000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(dl.suggestedFilename()).toBe(filename);
  return readFile((await dl.path())!);
}

function svgShape(svg: string) {
  const [, width, height] = svg.match(/<svg[^>]*width="(\d+)" height="(\d+)"/)!;
  return {
    width: Number(width),
    height: Number(height),
    darkRects: (svg.match(/<rect x="/g) || []).length,
  };
}

test('vcard-qr landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/utilities-tools/vcard-qr/');
});

test('vcard-qr replay through the real controls: full and special-character downloads match the verified fixtures', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(ROUTE);

  await generate(page, {
    name: 'Ada Lovelace',
    phone: '+1-555-0100',
    email: 'ada@example.com',
    org: 'Scribbleminds',
  });
  await expect(page.locator('[data-wb-meta]')).toContainText('vCard for Ada Lovelace QR (45×45, version 7). Payload: BEGIN:VCARD');
  await expect(page.locator('[data-wb-output] pre')).toContainText('<svg');
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  const adaSvg = await download(page, 'contact-qr.svg');
  expect(adaSvg.equals(await readFile(fixture('ada-full.svg')))).toBe(true);
  expect(svgShape(adaSvg.toString('utf8'))).toEqual({ width: 424, height: 424, darkRects: 1038 });

  const adaTxt = await download(page, 'contact-qr.txt');
  expect(adaTxt.equals(await readFile(fixture('ada-full.txt')))).toBe(true);
  expect(adaTxt.toString('utf8')).toBe(ADA_PAYLOAD);
  expect(adaTxt.toString('utf8')).not.toContain('\r');
  // Payload line order is FN, ORG, TEL, EMAIL regardless of form field order.
  expect(adaTxt.toString('utf8').split('\n')).toEqual([
    'BEGIN:VCARD',
    'VERSION:3.0',
    'FN:Ada Lovelace',
    'ORG:Scribbleminds',
    'TEL;TYPE=CELL:+1-555-0100',
    'EMAIL:ada@example.com',
    'END:VCARD',
  ]);

  await generate(page, {
    name: 'Doe, Jane; Ops',
    phone: '+1-555-0100',
    email: '',
    org: 'Foo, Inc.; Ltd \\ Co',
  });
  await expect(page.locator('[data-wb-meta]')).toContainText('vCard for Doe, Jane; Ops QR (41×41, version 6). Payload: BEGIN:VCARD');
  const specialSvg = await download(page, 'contact-qr.svg');
  expect(specialSvg.equals(await readFile(fixture('special-chars.svg')))).toBe(true);
  expect(svgShape(specialSvg.toString('utf8'))).toEqual({ width: 392, height: 392, darkRects: 858 });

  const specialTxt = await download(page, 'contact-qr.txt');
  expect(specialTxt.equals(await readFile(fixture('special-chars.txt')))).toBe(true);
  // No escaping is added: comma, semicolon and backslash pass through verbatim,
  // and the blank Email field leaves no EMAIL line.
  expect(specialTxt.toString('utf8')).toBe(SPECIAL_PAYLOAD);
  expect(specialTxt.toString('utf8')).not.toContain('\\,');
  expect(specialTxt.toString('utf8')).not.toContain('\\;');
  expect(specialTxt.toString('utf8')).not.toContain('EMAIL:');
});

test('vcard-qr defines a blank-form minimum: FN:Contact only, version 4', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(ROUTE);
  // One run on the untouched landing stage: every field is at its default.
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-meta]')).toContainText('vCard for Contact QR (33×33, version 4). Payload: BEGIN:VCARD');
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  const svg = await download(page, 'contact-qr.svg');
  expect(svg.equals(await readFile(fixture('minimal-empty.svg')))).toBe(true);
  expect(svgShape(svg.toString('utf8'))).toEqual({ width: 328, height: 328, darkRects: 582 });

  const txt = await download(page, 'contact-qr.txt');
  expect(txt.equals(await readFile(fixture('minimal-empty.txt')))).toBe(true);
  expect(txt.toString('utf8')).toBe(MINIMAL_PAYLOAD);
});

test('vcard-qr refuses payloads over 180 UTF-8 bytes with the published message', async ({ page }) => {
  await page.goto(ROUTE);
  await page.locator('input[name="name"]').fill('A'.repeat(200));
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText(TOO_LONG_ERROR);
  await expect(page.getByRole('link', { name: 'Download contact-qr.svg', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Download contact-qr.txt', exact: true })).toHaveCount(0);
});

test('vcard-qr landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for vcard-qr stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/vcard-qr/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.vc-section')).toHaveCount(0);
});
