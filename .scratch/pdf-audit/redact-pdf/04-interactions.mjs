// Coordinates, apply-to-all, delete, review navigation, invalid input, mark limit.
import { launch, openPdf, corpus, addCoordinates, applyAndDownload, dragMark, waitCanvas, writeJson, shot } from './lib/harness.mjs';
import { inspectText, inspectImages, blackBlocks } from './lib/verify.mjs';

const { browser, page, issues } = await launch();
const out = {};
const errorText = () => page.locator('[data-error]').first().textContent().then((t) => t?.trim() ?? '');

try {
  const opened = await openPdf(page, corpus('simple-3p'));
  await waitCanvas(page, 0);
  out.opened = opened;
  issues.length = 0;

  // 1. Zero-area drag.
  const sheet = page.locator('[data-stage] [data-page-index="0"]').first();
  const overlayBox = await sheet.locator('[data-overlay]').boundingBox();
  await page.mouse.move(overlayBox.x + overlayBox.width * 0.3, overlayBox.y + overlayBox.height * 0.3);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(200);
  out.zeroAreaDrag = { error: await errorText(), marks: await page.locator('[data-marks] li').count() };

  // 2. Coordinates with zero width.
  await addCoordinates(page, { left: 10, top: 10, width: 0, height: 10 });
  await page.waitForTimeout(100);
  out.zeroWidthCoordinates = { error: await errorText(), marks: await page.locator('[data-marks] li').count() };

  // 3. Coordinates past the page edge.
  await addCoordinates(page, { left: 90, top: 10, width: 20, height: 10 });
  await page.waitForTimeout(100);
  out.outOfBoundsCoordinates = { error: await errorText(), marks: await page.locator('[data-marks] li').count() };

  // 4. Submit with nothing filled in (native required validation).
  const form = page.locator('[data-coordinate-form]').first();
  for (const input of await form.locator('input').all()) await input.fill('');
  await page.getByRole('button', { name: 'Add redaction area' }).click();
  await page.waitForTimeout(100);
  out.emptySubmit = {
    marks: await page.locator('[data-marks] li').count(),
    validationMessage: await form.locator('input').first().evaluate((input) => input.validationMessage),
  };

  // 5. Valid mark, then apply to every page.
  await addCoordinates(page, { left: 10, top: 15, width: 50, height: 12 });
  out.afterAdd = {
    marks: await page.locator('[data-marks] li').count(),
    count: (await page.locator('[data-mark-count]').textContent())?.trim(),
    reviewSummary: (await page.locator('[data-review-summary]').textContent())?.trim(),
    overlays: await page.evaluate(() => [...document.querySelectorAll('[data-stage] [data-page-index]')].map((s) => s.querySelectorAll('.redact-mark').length)),
  };
  await page.getByRole('button', { name: 'Copy area 1 to every page' }).click();
  await page.waitForTimeout(100);
  out.afterCopyAll = {
    marks: await page.locator('[data-marks] li').count(),
    count: (await page.locator('[data-mark-count]').textContent())?.trim(),
    overlays: await page.evaluate(() => [...document.querySelectorAll('[data-stage] [data-page-index]')].map((s) => s.querySelectorAll('.redact-mark').length)),
  };

  // 6. Delete the first mark.
  await page.getByRole('button', { name: 'Remove area 1 on page 1' }).click();
  await page.waitForTimeout(100);
  out.afterDelete = {
    marks: await page.locator('[data-marks] li').count(),
    count: (await page.locator('[data-mark-count]').textContent())?.trim(),
    overlays: await page.evaluate(() => [...document.querySelectorAll('[data-stage] [data-page-index]')].map((s) => s.querySelectorAll('.redact-mark').length)),
    labels: await page.locator('[data-marks] li span').allTextContents(),
  };

  // 7. Review list "Go to" the remaining mark on page 2.
  await page.locator('[data-review] summary').click();
  await page.getByRole('button', { name: /Go to area 1 on page 2/ }).click();
  await page.waitForTimeout(400);
  out.reviewGoTo = await page.evaluate(() => {
    const active = document.querySelector('[data-stage] [data-sheet]');
    const sheet = document.querySelector('[data-stage] [data-page-index="1"]');
    return {
      activePageIndex: active?.dataset.pageIndex,
      page2HasSheetAttr: sheet?.hasAttribute('data-sheet'),
      scrollTop: Math.round(window.scrollY),
    };
  });

  // 8. Export and verify only pages 2-3 carry the box.
  const download = await applyAndDownload(page);
  const text = await inspectText(download.bytes);
  const images = await inspectImages(download.bytes);
  out.export = {
    summary: download.summary,
    pages: text.pageCount,
    textKept: text.pages.flatMap((p) => p.text),
    blocks: images.map((img) => blackBlocks(img.images[0], 20, 25, 0.03).length),
  };
  out.issues = [...issues];
  await shot(page, 'interactions-simple3p');
  console.log(JSON.stringify(out));

  // 9. Mark limit on twelve-pages.
  issues.length = 0;
  await page.goto('http://127.0.0.1:4361/app/redact-pdf/', { waitUntil: 'networkidle' });
  await openPdf(page, corpus('twelve-pages'));
  await waitCanvas(page, 0);
  await addCoordinates(page, { left: 10, top: 10, width: 20, height: 10 });
  const limit = { copies: [], finalError: '', finalCount: '' };
  for (let i = 0; i < 10; i += 1) {
    const button = page.getByRole('button', { name: 'Copy area 1 to every page' });
    if (!(await button.count())) break;
    await button.click();
    await page.waitForTimeout(50);
    limit.copies.push({
      marks: await page.locator('[data-marks] li').count(),
      error: await errorText(),
    });
  }
  limit.finalError = await errorText();
  limit.finalCount = (await page.locator('[data-mark-count]').textContent())?.trim();
  out.limit = limit;
  out.limitIssues = [...issues];
  console.log(JSON.stringify({ limit }));
} finally {
  await browser.close();
}
await writeJson('interactions.json', out);
