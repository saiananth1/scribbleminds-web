import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const officeDir = fileURLToPath(new URL('./fixtures/office/', import.meta.url));
const exampleDir = fileURLToPath(new URL('./fixtures/examples/', import.meta.url));

async function pickFile(page: Page, chooseLabel: string, name: string, mimeType: string, buffer: Buffer) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: chooseLabel, exact: true }).click();
  await (await picker).setFiles({ name, mimeType, buffer });
}

async function expectConsistentRightPanel(page: Page, actionLabel: string) {
  const panel = page.locator('.converter-panel');
  await expect(panel).toBeVisible();
  const heading = panel.locator('> h3');
  await expect(heading).toHaveText('Settings');
  await expect(heading.locator('svg')).toHaveCount(1);
  const headingColor = await heading.evaluate((el) => getComputedStyle(el).color);
  const iconColor = await heading.locator('svg').evaluate((el) => getComputedStyle(el).color);
  expect(iconColor).toBe(headingColor);
  await expect(panel.getByRole('button', { name: actionLabel, exact: true })).toBeVisible();
}

async function expectWorkingZoom(page: Page, targetSelector: string) {
  const target = page.locator(targetSelector);
  await expect(target).toBeVisible();
  const zoomOut = page.locator('[data-zoom-out]');
  const zoomIn = page.locator('[data-zoom-in]');
  const zoomFit = page.locator('[data-zoom-fit]');
  await expect(zoomIn).toBeEnabled();
  await expect(zoomOut).toBeEnabled();
  await expect(zoomFit).toBeEnabled();

  const before = await target.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
  await zoomIn.click();
  const afterIn = await target.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
  expect(afterIn).toBeGreaterThan(before);

  await zoomFit.click();
  const afterFit = await target.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
  expect(afterFit).toBeCloseTo(before, 1);
}

test('Excel (.xlsx) and ODS (.ods) show consistent spreadsheet previews, sheet tabs, bottom captions, zoom, and Settings panel', async ({ page }) => {
  // Excel (.xlsx) with multiple sheets (Budget + Notes)
  await page.goto('/app/excel-to-pdf/');
  await pickFile(
    page,
    'Choose Excel',
    'budget.xlsx',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    await readFile(`${officeDir}budget.xlsx`),
  );
  await expectConsistentRightPanel(page, 'Convert Excel to PDF');
  const tabs = page.locator('.preview-tabs [role="tab"]');
  await expect(tabs).toHaveText(['Budget', 'Notes']);
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
  const firstTable = page.locator('.sheet-preview-body .csv-preview').first();
  await expect(firstTable).toContainText('Scribbleminds Budget Review');
  await expect(firstTable).toContainText('Paper');
  await expect(firstTable).toContainText('=B3*10');
  await expect(firstTable.locator('caption')).toHaveText('4 rows');
  const excelCaptionBelow = await firstTable.evaluate((table) => {
    const caption = table.querySelector('caption')!.getBoundingClientRect();
    const lastRow = table.querySelector('tbody tr:last-child')!.getBoundingClientRect();
    return caption.top >= lastRow.bottom - 1;
  });
  expect(excelCaptionBelow).toBe(true);
  await expectWorkingZoom(page, '.sheet-preview-body');

  // Switching to the second sheet updates the visible table
  await tabs.nth(1).click();
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.sheet-preview-body .csv-preview:visible')).toContainText('Second sheet carryover line');

  // ODS (.ods) single sheet
  await page.goto('/app/ods-to-pdf/');
  await pickFile(
    page,
    'Choose ODS',
    'ledger.ods',
    'application/vnd.oasis.opendocument.spreadsheet',
    await readFile(`${officeDir}ledger.ods`),
  );
  await expectConsistentRightPanel(page, 'Convert ODS to PDF');
  const odsTable = page.locator('.csv-preview');
  await expect(odsTable).toContainText('Scribbleminds ODS Ledger');
  await expect(odsTable).toContainText('Paper');
  await expect(odsTable.locator('caption')).toHaveText(/\d+ rows/);
  await expectWorkingZoom(page, '.csv-preview');
});

test('HTML and TXT show safe, consistent document previews with bottom captions, zoom, and Settings panel', async ({ page }) => {
  const externalRequests: string[] = [];
  const origin = new URL(test.info().project.use.baseURL ?? 'http://127.0.0.1:4361').origin;
  page.on('request', (request) => {
    const url = request.url();
    if (/^https?:/i.test(url) && !url.startsWith(origin)) externalRequests.push(url);
  });

  // HTML (.html) strips script/style and never executes scripts or fetches external assets
  await page.goto('/app/html-to-pdf/');
  const riskyHtml = '<!doctype html><html><head><title>Quarterly Report</title><style>body{display:none}</style></head><body><h1>Overview</h1><p>Café summary line.</p><img src="https://example.invalid/tracker.png"><script>window.__previewRan=true</script></body></html>';
  await pickFile(page, 'Choose HTML', 'report.html', 'text/html', Buffer.from(riskyHtml, 'utf8'));
  await expectConsistentRightPanel(page, 'Convert HTML to PDF');
  const htmlSheet = page.locator('.doc-preview-sheet');
  await expect(htmlSheet).toContainText('Quarterly Report');
  await expect(htmlSheet).toContainText('Overview');
  await expect(htmlSheet).toContainText('Café summary line.');
  await expect(htmlSheet).not.toContainText('__previewRan');
  await expect(htmlSheet).not.toContainText('display:none');
  expect(await page.evaluate(() => (window as unknown as { __previewRan?: boolean }).__previewRan)).toBeUndefined();
  await expect(page.locator('.doc-preview .preview-caption')).toHaveText('3 sections');
  await expectWorkingZoom(page, '.doc-preview-sheet');
  expect(externalRequests).toEqual([]);

  // TXT (.txt) caps preview at first 50 lines with bottom caption
  await page.goto('/app/txt-to-pdf/');
  const longTxt = Array.from({ length: 65 }, (_, i) => `Line ${i + 1}: meeting notes`).join('\n');
  await pickFile(page, 'Choose TXT', 'notes.txt', 'text/plain', Buffer.from(longTxt, 'utf8'));
  await expectConsistentRightPanel(page, 'Convert TXT to PDF');
  const txtSheet = page.locator('.doc-preview-sheet');
  await expect(txtSheet).toContainText('Line 1: meeting notes');
  await expect(txtSheet).toContainText('Line 50: meeting notes');
  await expect(txtSheet).not.toContainText('Line 51: meeting notes');
  await expect(page.locator('.doc-preview .preview-caption')).toHaveText('First 50 lines');
  const txtCaptionBelow = await page.locator('.doc-preview').evaluate((wrap) => {
    const sheet = wrap.querySelector('.doc-preview-sheet')!.getBoundingClientRect();
    const caption = wrap.querySelector('.preview-caption')!.getBoundingClientRect();
    return caption.top >= sheet.bottom - 1;
  });
  expect(txtCaptionBelow).toBe(true);
  await expectWorkingZoom(page, '.doc-preview-sheet');
});

test('Word (.docx), ODT (.odt), and RTF (.rtf) show consistent document previews with tables and Settings panel', async ({ page }) => {
  // DOCX
  await page.goto('/app/word-to-pdf/');
  await pickFile(
    page,
    'Choose Word',
    'meeting.docx',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    await readFile(`${officeDir}meeting.docx`),
  );
  await expectConsistentRightPanel(page, 'Convert Word to PDF');
  await expect(page.locator('.doc-preview-sheet')).toBeVisible();
  await expect(page.locator('.doc-preview .preview-caption')).toHaveText(/\d+ section/);
  await expectWorkingZoom(page, '.doc-preview-sheet');

  // ODT
  await page.goto('/app/odt-to-pdf/');
  await pickFile(
    page,
    'Choose ODT',
    'notes.odt',
    'application/vnd.oasis.opendocument.text',
    await readFile(`${officeDir}notes.odt`),
  );
  await expectConsistentRightPanel(page, 'Convert ODT to PDF');
  const odtSheet = page.locator('.doc-preview-sheet');
  await expect(odtSheet).toContainText('Scribbleminds ODT Notes');
  await expect(odtSheet).toContainText('Café summary line');
  await expect(odtSheet.locator('.doc-preview-table')).toContainText('Reyes, Amelia');
  await expectWorkingZoom(page, '.doc-preview-sheet');

  // RTF
  await page.goto('/app/rtf-to-pdf/');
  await pickFile(
    page,
    'Choose RTF',
    'memo.rtf',
    'application/rtf',
    await readFile(`${officeDir}memo.rtf`),
  );
  await expectConsistentRightPanel(page, 'Convert RTF to PDF');
  const rtfSheet = page.locator('.doc-preview-sheet');
  await expect(rtfSheet).toContainText('Scribbleminds RTF Memo');
  await expect(rtfSheet).toContainText('Second paragraph with reference numbers 40 and 50.');
  await expect(rtfSheet.locator('.doc-preview-table')).toContainText('Amelia');
  await expectWorkingZoom(page, '.doc-preview-sheet');
});

test('PowerPoint (.pptx), ODP (.odp), and ZIP (.zip) show consistent slide and archive previews with Settings panel', async ({ page }) => {
  // PPTX
  await page.goto('/app/powerpoint-to-pdf/');
  await pickFile(
    page,
    'Choose PowerPoint',
    'deck.pptx',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    await readFile(`${officeDir}deck.pptx`),
  );
  await expectConsistentRightPanel(page, 'Convert PowerPoint to PDF');
  const pptxCards = page.locator('.slide-preview-card');
  await expect(pptxCards).toHaveCount(2);
  await expect(pptxCards.first()).toContainText('Slide 1');
  await expect(pptxCards.first()).toContainText('Scribbleminds Launch Deck');
  await expect(page.locator('.slide-preview .preview-caption')).toHaveText('2 slides');
  await expectWorkingZoom(page, '.slide-preview-list');

  // ODP
  await page.goto('/app/odp-to-pdf/');
  await pickFile(
    page,
    'Choose ODP',
    'slides.odp',
    'application/vnd.oasis.opendocument.presentation',
    await readFile(`${officeDir}slides.odp`),
  );
  await expectConsistentRightPanel(page, 'Convert ODP to PDF');
  const odpCards = page.locator('.slide-preview-card');
  await expect(odpCards).toHaveCount(1);
  await expect(odpCards.first()).toContainText('Scribbleminds ODP Slides');
  await expect(odpCards.first()).toContainText('First point');
  await expect(page.locator('.slide-preview .preview-caption')).toHaveText('1 slide');
  await expectWorkingZoom(page, '.slide-preview-list');

  // ZIP (all 5 entries in sample.zip are supported; pages-hwp.zip also verifies Skipped status)
  await page.goto('/app/zip-to-pdf/');
  await pickFile(
    page,
    'Choose ZIP',
    'sample.zip',
    'application/zip',
    await readFile(`${exampleDir}zip-to-pdf/sample.zip`),
  );
  await expectConsistentRightPanel(page, 'Convert ZIP to PDFs');
  const zipTable = page.locator('.csv-preview');
  await expect(zipTable.locator('th')).toHaveText(['File', 'Type', 'Size', 'Status']);
  await expect(zipTable.locator('tbody tr')).toHaveCount(5);
  await expect(zipTable).not.toContainText('Skipped');
  await expect(zipTable.locator('caption')).toHaveText('5 files');
  await expectWorkingZoom(page, '.csv-preview');

  await page.goto('/app/zip-to-pdf/');
  await pickFile(
    page,
    'Choose ZIP',
    'pages-hwp.zip',
    'application/zip',
    await readFile(`${officeDir}pages-hwp.zip`),
  );
  await expect(page.locator('.csv-preview')).toContainText('Will convert');
  await expect(page.locator('.csv-preview')).toContainText('Skipped');
});

test('conversion previews stay free of horizontal page overflow at 320px width', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });

  await page.goto('/app/excel-to-pdf/');
  await pickFile(
    page,
    'Choose Excel',
    'budget.xlsx',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    await readFile(`${officeDir}budget.xlsx`),
  );
  await expect(page.locator('.sheet-preview')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= 320)).toBe(true);

  await page.goto('/app/odt-to-pdf/');
  await pickFile(
    page,
    'Choose ODT',
    'notes.odt',
    'application/vnd.oasis.opendocument.text',
    await readFile(`${officeDir}notes.odt`),
  );
  await expect(page.locator('.doc-preview-sheet')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= 320)).toBe(true);

  await page.goto('/app/odp-to-pdf/');
  await pickFile(
    page,
    'Choose ODP',
    'slides.odp',
    'application/vnd.oasis.opendocument.presentation',
    await readFile(`${officeDir}slides.odp`),
  );
  await expect(page.locator('.slide-preview-card')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= 320)).toBe(true);
});
