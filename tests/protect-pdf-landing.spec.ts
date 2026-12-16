import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { createHash } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

/**
 * Password Protect PDF landing guide: open-vs-owner behaviour (your password
 * is the open/user password; the worker adds a random, discarded owner
 * password and sets no permission flags), the verified AES-256/AESv3
 * encryption, the sample-statement.pdf replay (mismatch first, then success),
 * the already-encrypted error, how to verify the downloaded copy, and
 * FAQ/JSON-LD agreement. Encryption itself is also covered by
 * tests/advanced-pdf.spec.ts; the Node probe evidence lives in
 * .scratch/protect-pdf-probe/probe.mjs.
 */

const EXAMPLE = 'tests/fixtures/examples/protect-pdf/sample-statement.pdf';
const DEMO_PASSWORD = 'Montréal-étoile'; // 17 UTF-8 bytes; demo/sample file only
const sectionIds = ['open-vs-owner', 'password-limits', 'verify-protection', 'protect-steps'];

async function pickPdf(page: Page, path: string) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles(path);
}

async function pickPdfBytes(page: Page, bytes: Uint8Array, name: string) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
}

async function readText(bytes: Uint8Array, password?: string) {
  const task = getDocument({ data: new Uint8Array(bytes), password, useSystemFonts: true });
  try {
    const document = await task.promise;
    return await Promise.all(Array.from({ length: document.numPages }, async (_, index) => {
      const text = await (await document.getPage(index + 1)).getTextContent();
      return text.items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' ');
    }));
  } finally {
    await task.destroy();
  }
}

test('protect-pdf landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/pdf-tools/protect-pdf/');
});

test('FAQs match JSON-LD with no public samples', async ({ page }) => {
  await page.goto('/pdf-tools/protect-pdf/');
  await expect(page.locator('.tool-example, [href^="/examples/"], [src^="/examples/"]')).toHaveCount(0);

  // The published example really is the unlocked synthetic it claims to be.
  const published = await readFile(EXAMPLE);
  expect(published.length).toBe(1141);
  const pages = await readText(published);
  expect(pages).toHaveLength(1);
  expect(pages[0]).toContain('Sample statement');
  expect(pages[0]).toContain('Balance shown for the demo: 42.00');

  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faq = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faq).toBeDefined();
  expect(faq.mainEntity).toHaveLength(6);
  const visibleQuestions = (await page.locator('.faq-item summary').allTextContents()).map((v) => v.trim());
  expect(faq.mainEntity.map(({ name }: { name: string }) => name)).toEqual(visibleQuestions);
  const visibleAnswers = await page.locator('.faq-answer p').allTextContents();
  expect(faq.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(visibleAnswers);
});

test('landing reflows at 320, 768 and desktop widths without horizontal page scroll', async ({ page }) => {
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/pdf-tools/protect-pdf/');
    await expectPublicGuide(page);
    await expect(page.locator('.guide-tip')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test('live replay: mismatched confirmation downloads nothing, matching UTF-8 password protects the sample, and a protected file cannot be re-protected', async ({ page }) => {
  test.setTimeout(120_000);
  await access(EXAMPLE);

  const before = await readFile(EXAMPLE);
  const hashBefore = createHash('sha256').update(before).digest('hex');
  const sourcePages = await readText(before);
  expect(sourcePages).toHaveLength(1);

  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.goto('/pdf-tools/protect-pdf/');
  await pickPdf(page, EXAMPLE);
  const openField = page.getByLabel('Open password', { exact: true });
  const confirmField = page.getByLabel('Confirm password', { exact: true });

  // Mismatched confirmation first: verbatim error, no download.
  await openField.fill(DEMO_PASSWORD);
  await confirmField.fill('different-secret-2');
  await page.getByRole('button', { name: 'Protect PDF', exact: true }).click();
  await expect(page.locator('#field-confirm-password-error')).toBeVisible();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // Correcting the confirmation protects the same selected file.
  await confirmField.fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Protect PDF', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible({ timeout: 60_000 });
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download PDF/ }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('sample-statement-protected.pdf');
  expect(download.suggestedFilename()).toMatch(/-protected\.pdf$/);
  const protectedBytes = await readFile((await download.path())!);
  expect(protectedBytes.length).toBeGreaterThan(0);

  // Verification the landing describes: no/wrong password refused, correct opens.
  await expect(readText(protectedBytes)).rejects.toMatchObject({ name: 'PasswordException' });
  await expect(readText(protectedBytes, 'wrong')).rejects.toMatchObject({ name: 'PasswordException' });
  const opened = await readText(protectedBytes, DEMO_PASSWORD);
  expect(opened).toEqual(sourcePages);
  expect(opened[0]).toContain('Sample statement');

  // Feeding the protected copy back in is refused with the published message.
  await page.goto('/pdf-tools/protect-pdf/');
  await pickPdfBytes(page, protectedBytes, 'sample-statement-protected.pdf');
  await page.getByLabel('Open password', { exact: true }).fill(DEMO_PASSWORD);
  await page.getByLabel('Confirm password', { exact: true }).fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Protect PDF', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Choose an unlocked PDF to protect.' })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  expect(uploads).toEqual([]);

  // The original sample file is untouched.
  const after = await readFile(EXAMPLE);
  expect(createHash('sha256').update(after).digest('hex')).toBe(hashBefore);
});

test('app workspace for protect-pdf stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/protect-pdf/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.pp-replay-table')).toHaveCount(0);
});
