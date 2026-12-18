import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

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

test('landing leads with the level selector guide', async ({ page }) => {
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

  const levels = page.locator('.level-card');
  await expect(levels.locator('h3')).toHaveText(['Basic', 'Moderate', 'Strong']);
  await expect(levels.locator('svg[aria-hidden="true"]')).toHaveCount(3);
  await expect(levels.nth(0)).toContainText('selectable text');
  await expect(levels.nth(1)).toContainText('keeping searchable text');
  await expect(levels.nth(2)).toContainText('Fine print');
  await expect(page.getByRole('radio')).toHaveCount(0);

  for (const id of ['choose-level', 'portal-limit', 'how-it-works', 'compress-steps']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.howto-steps > li')).toHaveCount(3);
});

test('compression guide explains limits and keeps FAQs aligned with structured data', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  await expect(page.locator('.tool-example, [href^="/examples/"], [src^="/examples/"]')).toHaveCount(0);

  const technical = page.locator('.technical');
  await expect(technical.locator('summary, details, ul, ol')).toHaveCount(0);
  for (const fact of ['qpdf', '1,700 px', '1,100 px', 'digital signature']) {
    await expect(technical).toContainText(fact);
  }
  await expect(page.locator('.tool-cards a')).toHaveCount(5);
  await expect(page.locator('.guides a')).toHaveCount(2);
  for (const link of await page.locator('.tool-cards a, .guides a').all()) {
    const response = await page.request.get((await link.getAttribute('href'))!);
    expect(response.ok()).toBe(true);
  }

  // Visible FAQ answers agree with FAQPage JSON-LD.
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faq = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faq).toBeDefined();
  const visibleQuestions = (await page.locator('.faq-item summary').allTextContents()).map((v) => v.trim());
  expect(faq.mainEntity.map(({ name }: { name: string }) => name)).toEqual(visibleQuestions);
  const visibleAnswers = await page.locator('.faq-answer p').allTextContents();
  expect(faq.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(visibleAnswers);
});

test('lower guide and FAQs read top to bottom at phone, tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/pdf-tools/compress-pdf/');
    await expect(page.locator('#portal-limit')).toBeVisible();
    const image = page.locator('.screen img');
    await image.scrollIntoViewIfNeeded();
    const dimensions = await image.evaluate(async (el: HTMLImageElement) => {
      await el.decode();
      return el.naturalWidth / el.naturalHeight;
    });
    expect(dimensions).toBeCloseTo(width < 576 ? 486 / 305 : 1000 / 560, 1);
    if (width < 576) {
      expect((await page.locator('.level-guide').boundingBox())!.height).toBeLessThan(500);
    }
    const blocks = await page.locator(
      '#how-it-works, .zoom, .technical, #portal-limit, .tool-cards, #everything, #faq-title, .faq-list, #guides-title, .guides',
    ).evaluateAll(nodes => nodes.map(node => {
      const { left, top, bottom } = node.getBoundingClientRect();
      return { left, top, bottom };
    }));
    expect(blocks).toHaveLength(10);
    for (const [index, block] of blocks.entries()) {
      expect(block.left).toBeCloseTo(blocks[0].left, 0);
      if (index) expect(block.top).toBeGreaterThanOrEqual(blocks[index - 1].bottom);
    }
    // The how-to heading sits inside the tinted band, inset by its padding —
    // aligned with the steps, above them.
    const heading = await page.locator('#compress-steps').evaluate(node => {
      const { left, top } = node.getBoundingClientRect();
      return { left, top };
    });
    // Steps + screenshot read stacked on phones, side by side on tablet/desktop.
    const pair = await page.locator('.howto-steps, .screen').evaluateAll(nodes => nodes.map(node => {
      const { left, top, bottom } = node.getBoundingClientRect();
      return { left, top, bottom };
    }));
    expect(pair).toHaveLength(2);
    expect(heading.left).toBeCloseTo(pair[0].left, 0);
    expect(heading.top).toBeLessThan(pair[0].top);
    if (width < 768) {
      expect(pair[1].left).toBeCloseTo(pair[0].left, 0);
      expect(pair[1].top).toBeGreaterThanOrEqual(pair[0].bottom);
    } else {
      expect(pair[1].left).toBeGreaterThan(pair[0].left);
      expect(pair[1].top).toBeLessThan(pair[0].bottom);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(page.locator('.tool-section-links')).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'On this tool page' })).toHaveCount(0);
  }
});

test('real browser Basic export still downloads a selectable-text PDF', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/pdf-tools/compress-pdf/');
  await pickPdf(page, await textPdf());
  await expect(page).toHaveURL('/app/compress-pdf/');
  await expect(page.locator('.tool-marketing-stack')).toBeHidden();
  await page.getByRole('radio', { name: /Basic/ }).check();
  await expect(page.locator('[data-estimate-delta]')).toHaveText(/^-?\d+%$/, { timeout: 30_000 });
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
