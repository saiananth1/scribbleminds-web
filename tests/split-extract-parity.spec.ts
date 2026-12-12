import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

async function sourcePdf(name: string, labels: string[]) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const label of labels) {
    pdf.addPage([240, 360]).drawText(label, { x: 60, y: 240, font });
  }
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) };
}

async function pick(page: Page, button: string, files: Awaited<ReturnType<typeof sourcePdf>>[]) {
  const [picker] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: button, exact: true }).click(),
  ]);
  await picker.setFiles(files);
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
      return content.items.flatMap((item) => 'str' in item && item.str ? [item.str] : []).join('');
    }));
  } finally {
    await task.destroy();
  }
}

function watchUploads(page: Page) {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' && request.url().startsWith(new URL(page.url()).origin)) {
      uploads.push(`${request.method()} ${request.url()}`);
    }
  });
  return uploads;
}

test('split exports the three page groups shown in the landing example', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/pdf-tools/split-pdf/');
  await expect(page).toHaveTitle('Split PDF by Page, Interval, or Custom Range | Scribbleminds');
  await expect(page.getByRole('table').getByRole('row', { name: /Visual breaks/ })).toBeVisible();
  const example = page.getByRole('region', { name: 'Split a 12-page packet into three files' });
  await expect(example.locator('pre').last()).toContainText('q3-board-packet-part-3.pdf');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  const labels = Array.from({ length: 12 }, (_, index) => `P${index + 1}`);
  await pick(page, 'Choose PDF', [await sourcePdf('q3-board-packet.pdf', labels)]);
  await expect(example).toBeHidden();
  await page.getByLabel('Split by').selectOption('ranges');
  await page.getByLabel('Page ranges').fill('1, 3–6; 7–10; 12');
  await expect(page.locator('[data-split-preview]')).toContainText('Outputs: 3 files');
  await page.getByRole('button', { name: 'Split PDF' }).click();
  const links = page.getByRole('link', { name: /Download PDF/ });
  await expect(links).toHaveCount(3);
  for (const [index, selected] of [[0, [1, 3, 4, 5, 6]], [1, [7, 8, 9, 10]], [2, [12]]] as const) {
    const file = await download(page, links.nth(index));
    expect(file.name).toBe(`q3-board-packet-part-${index + 1}.pdf`);
    expect(await readTexts(file.bytes)).toEqual(selected.map((number) => `P${number}`));
  }
  await expect(page.getByRole('button', { name: /Download all/i })).toBeVisible();
});

test('split hides the range field until custom ranges are chosen', async ({ page }) => {
  await page.goto('/pdf-tools/split-pdf/');
  await pick(page, 'Choose PDF', [await sourcePdf('source.pdf', ['A', 'B', 'C', 'D'])]);
  const ranges = page.getByLabel('Page ranges');
  await expect(ranges).toBeHidden();
  await page.getByLabel('Split by').selectOption('ranges');
  await expect(ranges).toBeVisible();
  await page.getByLabel('Split by').selectOption('pages');
  await expect(ranges).toBeHidden();
});

test('split every-N pages produces the expected groups with page counts', async ({ page }) => {
  await page.goto('/pdf-tools/split-pdf/');
  const uploads = watchUploads(page);
  await pick(page, 'Choose PDF', [await sourcePdf('source.pdf', ['A', 'B', 'C', 'D'])]);
  await page.getByLabel('Split by').selectOption('every-n');
  await page.getByLabel('Pages per file').fill('2');
  await expect(page.getByText(/2 files/i).first()).toBeVisible();
  await page.getByRole('button', { name: 'Split PDF' }).click();
  const links = page.getByRole('link', { name: /Download PDF/ });
  await expect(links).toHaveCount(2);
  expect(await readTexts((await download(page, links.nth(0))).bytes)).toEqual(['A', 'B']);
  expect(await readTexts((await download(page, links.nth(1))).bytes)).toEqual(['C', 'D']);
  // Each result row states which pages it holds.
  await expect(page.getByText(/pages 1.*2.*2 pages/i).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Download all/i })).toBeVisible();
  expect(uploads).toEqual([]);
});

test('split visual break points derive the same groups as typed ranges', async ({ page }) => {
  await page.goto('/pdf-tools/split-pdf/');
  await pick(page, 'Choose PDF', [await sourcePdf('source.pdf', ['A', 'B'])]);
  const toggle = page.getByRole('button', { name: 'Break after page 1' });
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText(/2 files/i).first()).toBeVisible();
  await page.getByRole('button', { name: 'Split PDF' }).click();
  const links = page.getByRole('link', { name: /Download PDF/ });
  await expect(links).toHaveCount(2);
  expect(await readTexts((await download(page, links.nth(0))).bytes)).toEqual(['A']);
  expect(await readTexts((await download(page, links.nth(1))).bytes)).toEqual(['B']);
});

test('split previews parsed groups and rejects out-of-range input before running', async ({ page }) => {
  await page.goto('/pdf-tools/split-pdf/');
  await pick(page, 'Choose PDF', [await sourcePdf('source.pdf', ['A', 'B', 'C', 'D'])]);
  await page.getByLabel('Split by').selectOption('ranges');
  await page.getByLabel('Page ranges').fill('1-2; 4');
  await expect(page.getByText(/File 1.*1.*2.*2 pages/i).first()).toBeVisible();
  await page.getByLabel('Page ranges').fill('9');
  await expect(page.getByText('Use page numbers from 1 to 4 and ascending ranges, such as 1 or 2–4.').first()).toBeVisible();
  await page.getByRole('button', { name: 'Split PDF' }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
});

test('extract offers combined or separate files per page', async ({ page }) => {
  await page.goto('/pdf-tools/extract-pdf-pages/');
  const uploads = watchUploads(page);
  await pick(page, 'Choose PDF', [await sourcePdf('pages.pdf', ['Alpha', 'Beta'])]);
  await page.getByRole('checkbox', { name: 'Select page 1' }).check();
  await page.getByRole('checkbox', { name: 'Select page 2' }).check();
  // Combined is the default: one file.
  await page.getByRole('button', { name: 'Extract selected pages' }).click();
  let links = page.getByRole('link', { name: /Download PDF/ });
  await expect(links).toHaveCount(1);
  expect(await readTexts((await download(page, links.first())).bytes)).toEqual(['Alpha', 'Beta']);
  // Separate mode yields one PDF per page plus a ZIP bundle.
  await page.getByRole('radio', { name: /Separate PDF for each/i }).check();
  await page.getByRole('button', { name: 'Extract selected pages' }).click();
  links = page.getByRole('link', { name: /Download PDF/ });
  await expect(links).toHaveCount(2);
  expect(await readTexts((await download(page, links.nth(0))).bytes)).toEqual(['Alpha']);
  expect(await readTexts((await download(page, links.nth(1))).bytes)).toEqual(['Beta']);
  await expect(page.getByRole('button', { name: /Download all/i })).toBeVisible();
  expect(uploads).toEqual([]);
});

test('split and extract core flows work on app routes', async ({ page }) => {
  await page.goto('/app/split-pdf/');
  await pick(page, 'Choose PDF', [await sourcePdf('source.pdf', ['A', 'B', 'C', 'D'])]);
  await expect(page.getByLabel('Page ranges')).toBeHidden();
  await page.getByLabel('Split by').selectOption('every-n');
  await page.getByLabel('Pages per file').fill('2');
  await page.getByRole('button', { name: 'Split PDF' }).click();
  const splitLinks = page.getByRole('link', { name: /Download PDF/ });
  await expect(splitLinks).toHaveCount(2);
  expect(await readTexts((await download(page, splitLinks.nth(0))).bytes)).toEqual(['A', 'B']);

  await page.goto('/app/extract-pdf-pages/');
  await pick(page, 'Choose PDF', [await sourcePdf('pages.pdf', ['Alpha', 'Beta'])]);
  await page.getByRole('radio', { name: /Separate PDF for each/i }).check();
  await page.getByRole('checkbox', { name: 'Select page 1' }).check();
  await page.getByRole('checkbox', { name: 'Select page 2' }).check();
  await page.getByRole('button', { name: 'Extract selected pages' }).click();
  const extractLinks = page.getByRole('link', { name: /Download PDF/ });
  await expect(extractLinks).toHaveCount(2);
  expect(await readTexts((await download(page, extractLinks.nth(1))).bytes)).toEqual(['Beta']);
});

test('split and extract complete by keyboard at 320px without horizontal scroll', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/pdf-tools/split-pdf/');
  await pick(page, 'Choose PDF', [await sourcePdf('source.pdf', ['A', 'B'])]);
  await page.getByLabel('Split by').selectOption('every-n');
  await page.getByLabel('Pages per file').fill('1');
  await page.getByRole('button', { name: 'Split PDF' }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await page.goto('/pdf-tools/extract-pdf-pages/');
  await pick(page, 'Choose PDF', [await sourcePdf('pages.pdf', ['Alpha', 'Beta'])]);
  await page.getByRole('checkbox', { name: 'Select page 2' }).check();
  await page.keyboard.press('Tab');
  await page.getByRole('radio', { name: /Separate PDF for each/i }).check();
  await page.getByRole('button', { name: 'Extract selected pages' }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
