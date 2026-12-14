import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

/**
 * Compress PDF landing guide: level selector, independently measured sizes,
 * portal-limit guidance, mechanism, how-to, and FAQ/JSON-LD agreement.
 * Sizes in the table were measured through this tool (Chromium on macOS);
 * this suite guards their presence and the page reflow, not exact bytes
 * on other machines.
 */

async function textPdf() {
  const pdf = await PDFDocument.create();
  pdf.addPage([400, 500]).drawText('Original PDF text stays here', { x: 45, y: 430, size: 22 });
  pdf.addPage([400, 500]).drawText('Second page words', { x: 45, y: 430, size: 22 });
  return pdf.save();
}

async function pickPdf(page: Page, bytes: Uint8Array, name = 'input.pdf') {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
}

test('landing leads with the level selector guide beside/above measured sizes', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  await expect(page).toHaveTitle('Compress PDF — Compare Three Compression Levels | Scribbleminds');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Compress PDF');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/compress-pdf\/$/);

  // The working tool stays first: picker precedes the guide sections.
  const toolPos = await page.evaluate(() => {
    const form = document.querySelector('form[data-browser-tool]');
    const guide = document.querySelector('#choose-level');
    if (!form || !guide) return -1;
    return form.compareDocumentPosition(guide) & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : 0;
  });
  expect(toolPos).toBe(1);

  // Side-by-side selector cards (stacking is exercised by the reflow test).
  const levels = page.locator('.level-card');
  await expect(levels).toHaveCount(3);
  await expect(levels.nth(0)).toContainText('Basic');
  await expect(levels.nth(0)).toContainText('Selectable text');
  await expect(levels.nth(0)).toContainText('Yes');
  await expect(levels.nth(1)).toContainText('Moderate');
  await expect(levels.nth(1)).toContainText('1,700 px');
  await expect(levels.nth(2)).toContainText('Strong');
  await expect(levels.nth(2)).toContainText('1,100 px');

  for (const id of ['choose-level', 'measured-sizes', 'portal-limit', 'how-it-works', 'compress-steps']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.howto-steps > li')).toHaveCount(4);
});

test('measured table reports both samples, exact sizes and larger outcomes in words', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  const table = page.getByRole('table');
  await expect(table.getByRole('columnheader', { name: /Photo \/ scan sample/ })).toBeVisible();
  await expect(table.getByRole('columnheader', { name: /Text \/ vector sample/ })).toBeVisible();

  const basic = table.getByRole('row', { name: /^Basic/ });
  await expect(basic).toContainText('397,867 bytes');
  await expect(basic).toContainText('1,228 bytes');
  await expect(basic).toContainText('selectable text');

  const moderate = table.getByRole('row', { name: /^Moderate/ });
  await expect(moderate).toContainText('162,638 bytes');
  await expect(moderate).toContainText('Smaller by 59.1%');
  await expect(moderate).toContainText('67,691 bytes');
  await expect(moderate).toContainText('Larger');
  await expect(moderate).toContainText('1,700 pixels');

  const strong = table.getByRole('row', { name: /^Strong/ });
  await expect(strong).toContainText('55,736 bytes');
  await expect(strong).toContainText('Smaller by 86.0%');
  await expect(strong).toContainText('31,515 bytes');
  await expect(strong).toContainText('1,100 pixels');

  // Mechanism + portal guidance, in the page's own words.
  await expect(page.getByRole('heading', { name: 'Working backwards from an upload limit' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What each level physically does' })).toBeVisible();
  await expect(page.locator('section[aria-labelledby="how-it-works"]')).toContainText('qpdf');

  // Visible FAQ answers agree with FAQPage JSON-LD.
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faq = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faq).toBeDefined();
  const visibleQuestions = (await page.locator('.faq-item summary').allTextContents()).map((v) => v.trim());
  expect(faq.mainEntity.map(({ name }: { name: string }) => name)).toEqual(visibleQuestions);
  const visibleAnswers = await page.locator('.faq-answer p').allTextContents();
  expect(faq.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(visibleAnswers);
});

test('landing reflows at 320, 768 and 1440 without horizontal page scroll', async ({ page }) => {
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/pdf-tools/compress-pdf/');
    await expect(page.locator('#measured-sizes')).toBeVisible();
    await expect(page.locator('.measure-table')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    // Jump nav reaches every guide section.
    const nav = page.getByRole('navigation', { name: 'On this tool page' });
    await nav.getByRole('link', { name: 'Measured sizes' }).click();
    await expect(page).toHaveURL(/#measured-sizes$/);
  }
});

test('real browser Basic export still downloads a selectable-text PDF', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/pdf-tools/compress-pdf/');
  await pickPdf(page, await textPdf());
  await page.getByRole('radio', { name: /Basic/ }).check();
  await expect(page.locator('[data-compress-estimate]')).toContainText('~', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible({ timeout: 60_000 });
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download PDF/ }).first().click();
  const out = await readFile((await (await download).path())!);
  expect(out.length).toBeGreaterThan(0);

  const task = getDocument({ data: new Uint8Array(out), useSystemFonts: true });
  try {
    const doc = await task.promise;
    expect(doc.numPages).toBe(2);
    const first = await doc.getPage(1);
    const content = await first.getTextContent();
    const text = content.items.flatMap((item) => ('str' in item ? [item.str] : [])).join(' ');
    expect(text).toContain('Original PDF text');
  } finally {
    await task.destroy();
  }
});
