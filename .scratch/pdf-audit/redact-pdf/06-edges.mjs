// Edge cases: clamped drag past the page edge, full-page coordinates, save gating,
// download invalidation, replace/reset, and the 10 MB limit message.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { launch, openPdf, corpus, addCoordinates, waitCanvas, writeJson, shot, BASE } from './lib/harness.mjs';

const { browser, page, issues } = await launch();
const out = {};
try {
  await openPdf(page, corpus('simple-3p'));
  await waitCanvas(page, 0);
  issues.length = 0;

  out.saveDisabledWithNoMarks = await page.getByRole('button', { name: 'Apply redactions' }).isDisabled();

  // Drag starting mid-page and ending outside the sheet: pointer capture should clamp to 100%.
  const sheet = page.locator('[data-stage] [data-page-index="0"]').first();
  await sheet.scrollIntoViewIfNeeded();
  const box = await sheet.locator('[data-overlay]').boundingBox();
  const start = { x: box.x + box.width * 0.5, y: box.y + box.height * 0.5 };
  const viewport = page.viewportSize();
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(viewport.width - 5, viewport.height - 5, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  out.clampedDrag = await page.evaluate(() => {
    const mark = document.querySelector('[data-stage] [data-page-index="0"] .redact-mark');
    return mark ? { left: mark.style.left, top: mark.style.top, width: mark.style.width, height: mark.style.height } : null;
  });

  // Full-page coordinate mark is accepted.
  await addCoordinates(page, { left: 0, top: 0, width: 100, height: 100 });
  await page.waitForTimeout(150);
  out.fullPageMark = {
    marks: await page.locator('[data-marks] li').count(),
    error: (await page.locator('[data-error]').first().textContent())?.trim(),
  };

  // Export, then change a mark: the old download must disappear.
  await page.getByRole('button', { name: 'Apply redactions' }).click();
  const link = page.getByRole('link', { name: /Download PDF/ });
  await link.waitFor({ state: 'visible', timeout: 180_000 });
  out.downloadVisible = await link.isVisible();
  await addCoordinates(page, { left: 5, top: 5, width: 10, height: 10 });
  await page.waitForTimeout(150);
  out.downloadAfterEdit = await link.isVisible();

  // Replace the PDF: marks reset.
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Upload again' }).click();
  await (await chooser).setFiles(corpus('twelve-pages'));
  await page.waitForTimeout(1500);
  out.afterReplace = {
    marks: await page.locator('[data-marks] li').count(),
    sheets: await page.locator('[data-stage] [data-page-index]').count(),
    filename: (await page.locator('[data-editor-meta]').first().textContent())?.trim(),
  };
  out.issues = [...issues];
  await shot(page, 'edges-simple3p');

  // 10 MB limit: pad simple-3p to 11 MB.
  const dir = '.scratch/pdf-audit/redact-pdf/downloads';
  await mkdir(dir, { recursive: true });
  const original = await readFile(corpus('simple-3p'));
  const target = 11 * 1024 * 1024;
  const padding = Buffer.alloc(target - original.length - 8, 0x20);
  const padded = Buffer.concat([original, padding, Buffer.from('% end\n')]);
  const paddedPath = join(dir, 'oversize-11mb.pdf');
  await writeFile(paddedPath, padded);
  issues.length = 0;
  await page.goto(`${BASE}/app/redact-pdf/`, { waitUntil: 'networkidle' });
  const oversize = await openPdf(page, paddedPath);
  out.oversize = { ...oversize, issues: [...issues] };
  console.log(JSON.stringify(out));
} finally {
  await browser.close();
}
await writeJson('edges.json', out);
