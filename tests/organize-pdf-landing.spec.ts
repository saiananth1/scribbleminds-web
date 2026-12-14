import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Worked example from the Node probe (.scratch/organize-pdf-probe/probe.mjs):
// a synthetic 4-page PDF (240 × 360 pt, one Helvetica word per page) whose pages
// were copied with pdf-lib copyPages — the same approach as copyPdfPages in
// src/tools/pdf/edit-pdf.ts — in the order 4, 1, 2, 3. Probe sizes: 1,424 bytes
// before, 1,426 bytes after (+2). The landing quotes those probe numbers; the
// replay below drives the real browser tool and asserts page texts, not bytes.
const beforeOrder = ['Alpha', 'Beta', 'Appendix', 'Cover'];
const afterOrder = ['Cover', 'Alpha', 'Beta', 'Appendix'];

async function sourcePdf(name: string, labels: string[]) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const label of labels) {
    pdf.addPage([240, 360]).drawText(label, { x: 60, y: 240, font, size: 14 });
  }
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) };
}

async function pick(page: Page, file: Awaited<ReturnType<typeof sourcePdf>>) {
  const [picker] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Choose PDF', exact: true }).click(),
  ]);
  await picker.setFiles([file]);
}

async function download(page: Page, link: Locator) {
  const [file] = await Promise.all([page.waitForEvent('download'), link.click()]);
  return { name: file.suggestedFilename(), bytes: await readFile((await file.path())!) };
}

async function readTexts(bytes: Buffer) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    return await Promise.all(Array.from({ length: pdf.numPages }, async (_, index) => {
      const page = await pdf.getPage(index + 1);
      const content = await page.getTextContent();
      return content.items.flatMap((item) => ('str' in item && item.str ? [item.str] : [])).join('');
    }));
  } finally {
    await task.destroy();
  }
}

function watchUploads(page: Page) {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  return uploads;
}

const sectionIds = ['worked-example', 'reorder-steps', 'file-requirements', 'check-the-download', 'if-it-fails'];

test('organize landing shows the worked example, steps, requirements and failure path, with aligned FAQs and 320px layout', async ({ page }) => {
  const uploads = watchUploads(page);

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/organize-pdf/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/organize-pdf\/$/);
  await expect(page.getByRole('heading', { name: 'Reorder PDF Pages', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);

  // Section shell: sticky jump nav, section headings focusable, back-to-tool links.
  for (const id of sectionIds) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  await expect(page.locator('.org-back')).toHaveCount(2);

  // Worked example matches the probe: before order, after order, and sizes.
  const before = page.locator('.org-order-before > li');
  await expect(before).toHaveCount(4);
  for (const [index, label] of beforeOrder.entries()) {
    await expect(before.nth(index)).toContainText(label);
    await expect(before.nth(index)).toContainText(`Source page ${index + 1}`);
  }
  await expect(before.nth(3)).toContainText('Move up ×3');
  await expect(page.locator('.org-stage').first()).toContainText('1,424 bytes');

  const after = page.locator('.org-order-after > li');
  await expect(after).toHaveCount(4);
  for (const [index, label] of afterOrder.entries()) {
    await expect(after.nth(index)).toContainText(label);
  }
  await expect(after.nth(0)).toContainText('Was source page 4');
  await expect(after.nth(0)).toContainText('Position 1');
  await expect(after.nth(1)).toContainText('Was source page 1');
  await expect(page.locator('.org-stage').nth(1)).toContainText('1,426 bytes');
  await expect(page.locator('.org-stage').nth(1)).toContainText('(+2 bytes)');
  await expect(page.locator('.org-facts')).toContainText('240 × 360 pt');
  await expect(page.locator('.org-facts')).toContainText('copyPages');

  // Steps quote the real controls; requirements carry the verified limits.
  const steps = page.locator('.org-steps');
  await expect(steps).toContainText('Choose PDF');
  await expect(steps).toContainText('Move up');
  await expect(steps).toContainText('Page 4 moved to position 1.');
  await expect(steps).toContainText('Reset order');
  await expect(steps).toContainText('Page order reset to the original sequence.');
  await expect(steps).toContainText('Save page order');
  await expect(steps).toContainText('packet-reordered.pdf');

  const requirements = page.locator('section[aria-labelledby="file-requirements"]');
  await expect(requirements).toContainText('20 MB');
  await expect(requirements).toContainText('100 pages');
  await expect(requirements).toContainText('80 MB');
  await expect(requirements).toContainText('The output exceeds 80 MB. Try fewer pages or smaller files.');
  await expect(requirements).toContainText('bookmarks, interactive forms and digital signatures may not carry over');
  await expect(page.locator('section[aria-labelledby="check-the-download"]')).toContainText('Cover, Alpha, Beta, Appendix');
  await expect(requirements.locator('a[href="/pdf-tools/delete-pdf-pages/"]')).toBeVisible();

  // Failure path: the locked-file message the workspace really shows, and its fix.
  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('This PDF is password-protected. Unlock it first, then try again.');
  await expect(failures.getByRole('link', { name: 'Unlock PDF' })).toHaveAttribute('href', '/pdf-tools/unlock-pdf/');

  // Visible FAQs and structured data align 1:1.
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faqNode).toBeTruthy();
  expect(faqNode.mainEntity).toHaveLength(6);
  expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
    await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
  );
  expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
    await page.locator('.faq-answer p').allTextContents(),
  );

  expect(uploads).toEqual([]);
});

test('organize worked example replays through the real controls: Cover moves to position 1 and the download reads back in the new order', async ({ page }) => {
  test.setTimeout(90_000);
  const uploads = watchUploads(page);
  await page.goto('/pdf-tools/organize-pdf/');
  await pick(page, await sourcePdf('packet.pdf', beforeOrder));
  await expect(page.locator('[data-status]')).toContainText('packet.pdf · 4 pages');

  // One move up, then Reset order restores the original sequence before saving.
  await page.getByRole('button', { name: 'Move page 4 up' }).click();
  await expect(page.locator('[data-status]')).toContainText('Page 4 moved to position 3.');
  await page.getByRole('button', { name: 'Reset pages to original order' }).click();
  await expect(page.locator('[data-status]')).toContainText('Page order reset to the original sequence.');

  // Cover (source page 4) to the front: three Move up presses, as the guide says.
  await page.getByRole('button', { name: 'Move page 4 up' }).click();
  await page.getByRole('button', { name: 'Move page 4 up' }).click();
  await page.getByRole('button', { name: 'Move page 4 up' }).click();
  await expect(page.locator('[data-status]')).toContainText('Page 4 moved to position 1.');
  await expect(page.getByRole('button', { name: 'Move page 4 up' })).toBeDisabled();
  const list = page.locator('[data-list] > li');
  await expect(list.nth(0)).toContainText('Position 1 · Page 4');

  await page.getByRole('button', { name: /Save page order/ }).click();
  const result = await download(page, page.getByRole('link', { name: /Download PDF/ }).first());
  expect(result.name).toBe('packet-reordered.pdf');
  expect(await readTexts(result.bytes)).toEqual(afterOrder);
  expect(uploads).toEqual([]);
});

test('organize landing refuses a password-protected PDF with the published message and builds no page list', async ({ page }) => {
  await page.goto('/pdf-tools/organize-pdf/');
  const encrypted = await readFile(new URL('./fixtures/protected.pdf', import.meta.url));
  const [picker] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Choose PDF', exact: true }).click(),
  ]);
  await picker.setFiles([{ name: 'locked.pdf', mimeType: 'application/pdf', buffer: encrypted }]);
  await expect(page.getByRole('alert')).toHaveText('This PDF is password-protected. Unlock it first, then try again.');
  await expect(page.locator('[data-list] > li')).toHaveCount(0);
});

test('organize landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/organize-pdf/');
    await expect(page.locator('.org-order-before')).toBeVisible();
    await expect(page.locator('.org-order-after')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for organize-pdf stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/organize-pdf/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.org-example')).toHaveCount(0);
});
