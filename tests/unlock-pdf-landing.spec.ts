import { createHash } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

/**
 * Unlock PDF landing guide: open-vs-owner password choice, the verified
 * wrong-then-known-password replay, copy-vs-original, grounded limits and
 * errors, steps, and FAQ/JSON-LD agreement. Metadata and app behaviour are
 * guarded by tests/unlock-editorial.spec.ts and tests/advanced-pdf.spec.ts.
 */

const FIXTURE = '.scratch/workflow-audits/unlock-pdf/sample-3page-locked-test1234.pdf';
const KNOWN_PASSWORD = 'test1234';

async function pickPdf(page: Page, path: string) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles(path);
}

async function readPages(bytes: Uint8Array, password?: string) {
  const task = getDocument({ data: new Uint8Array(bytes), password, useSystemFonts: true });
  try {
    const document = await task.promise;
    return await Promise.all(Array.from({ length: document.numPages }, async (_, index) => {
      const text = await (await document.getPage(index + 1)).getTextContent();
      return text.items.flatMap((item) => 'str' in item ? [item.str] : []).join(' ');
    }));
  } finally {
    await task.destroy();
  }
}

const sectionIds = ['which-password', 'verified-example', 'copy-vs-original', 'limits-and-errors', 'unlock-steps'];

test('landing guides the known-password choice with focusable headings and the tool first', async ({ page }) => {
  await page.goto('/pdf-tools/unlock-pdf/');
  await expect(page).toHaveTitle(/Unlock PDF — Remove a Password You Know/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Unlock PDF');

  // The working tool stays above the guide.
  const toolPos = await page.evaluate(() => {
    const form = document.querySelector('form[data-browser-tool]');
    const guide = document.querySelector('#which-password');
    if (!form || !guide) return -1;
    return form.compareDocumentPosition(guide) & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : 0;
  });
  expect(toolPos).toBe(1);

  for (const id of sectionIds) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }

  const nav = page.getByRole('navigation', { name: 'On this tool page' });
  await nav.getByRole('link', { name: 'Copy vs original' }).click();
  await expect(page).toHaveURL(/#copy-vs-original$/);

  // Open vs owner, and the authorized-recipient framing.
  const comparison = page.locator('.tool-comparison table');
  await expect(comparison).toContainText('Open (user) password');
  await expect(comparison).toContainText('Owner password');
  await expect(comparison).toContainText('A password prompt appears before any page.');
  await expect(page.locator('section[aria-labelledby="which-password"]')).toContainText(
    'already knows the PDF’s password',
  );

  // The original stays protected; only the copy is unlocked.
  const copySection = page.locator('section[aria-labelledby="copy-vs-original"]');
  await expect(copySection).toContainText('never rewrites the document you picked');
  await expect(copySection).toContainText('-unlocked.pdf');
  await expect(copySection).toContainText('Password Protect PDF');

  // Grounded limits and exact error wording from the processor/worker.
  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('up to 10 MB and 100 pages');
  await expect(limits).toContainText('1 to 127 UTF-8 bytes');
  await expect(limits).toContainText('Certificate-encrypted (public-key) PDFs');
  await expect(limits).toContainText('Enter the correct PDF password.');
  await expect(limits).toContainText('This PDF already opens without encryption.');

  // The guide frames this as known-password use only, with an explicit refusal
  // to recover, guess, or crack — no such instructions are offered.
  await expect(page.locator('section[aria-labelledby="which-password"]')).toContainText(
    'does not try to recover, guess, or crack one',
  );
});

test('verified example records the fixture replay and FAQs match JSON-LD', async ({ page }) => {
  await page.goto('/pdf-tools/unlock-pdf/');
  const example = page.locator('section[aria-labelledby="verified-example"]');
  await expect(example).toContainText('statement-unlocked.pdf');
  await expect(example).toContainText('sample-3page-locked-test1234.pdf');
  await expect(example).toContainText('4,882 bytes');
  await expect(example).toContainText('sample-3page-locked-test1234-unlocked.pdf');
  await expect(example).toContainText('4,587 bytes');
  await expect(example).toContainText('no Download PDF link appeared');

  await expect(page.locator('.howto-steps > li')).toHaveCount(4);

  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faq = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faq).toBeDefined();
  const visibleQuestions = (await page.locator('.faq-item summary').allTextContents()).map((v) => v.trim());
  expect(faq.mainEntity.map(({ name }: { name: string }) => name)).toEqual(visibleQuestions);
  const visibleAnswers = await page.locator('.faq-answer p').allTextContents();
  expect(faq.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(visibleAnswers);
});

test('landing reflows at 320, 768 and desktop widths without horizontal page scroll', async ({ page }) => {
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/pdf-tools/unlock-pdf/');
    await expect(page.locator('#copy-vs-original')).toBeVisible();
    await expect(page.locator('.replay-table')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test('existing synthetic protected fixture: wrong password downloads nothing, known password opens without a prompt', async ({ page }) => {
  test.setTimeout(120_000);
  let present = true;
  try { await access(FIXTURE); } catch { present = false; }
  test.skip(!present, `fixture not present at ${FIXTURE}`);

  const before = await readFile(FIXTURE);
  const hashBefore = createHash('sha256').update(before).digest('hex');
  await expect(readPages(before)).rejects.toMatchObject({ name: 'PasswordException' });
  const lockedPages = await readPages(before, KNOWN_PASSWORD);
  expect(lockedPages).toHaveLength(3);
  expect(lockedPages[0]).toContain('Scribbleminds Sample Document');

  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.goto('/pdf-tools/unlock-pdf/');
  await pickPdf(page, FIXTURE);
  await expect(page.getByText('Preview unavailable. You can still process this file.')).toBeVisible();
  const input = page.getByLabel('PDF password', { exact: true });

  await input.fill('wrong-password');
  await page.getByRole('button', { name: 'Unlock PDF', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Enter the correct PDF password.');
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  await input.fill(KNOWN_PASSWORD);
  await page.getByRole('button', { name: 'Unlock PDF', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible({ timeout: 60_000 });
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download PDF/ }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('sample-3page-locked-test1234-unlocked.pdf');
  const unlocked = await readFile((await download.path())!);
  expect(unlocked.length).toBe(4587);
  // The downloaded copy opens with no password and carries the same text.
  expect(await readPages(unlocked)).toEqual(lockedPages);
  expect(uploads).toEqual([]);

  // The original fixture is untouched and still protected.
  const after = await readFile(FIXTURE);
  expect(createHash('sha256').update(after).digest('hex')).toBe(hashBefore);
  await expect(readPages(after)).rejects.toMatchObject({ name: 'PasswordException' });
});
