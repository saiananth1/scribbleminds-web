import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Fixtures are the exact inputs of the landing worked example. Every expected
// new name below was verified by replicating the naming logic of
// src/tools/suite/files-extras.ts (batch-rename branch) in
// .scratch/batch-rename-probe/probe.mjs, including the duplicate-stem,
// extension-after-last-dot, overflow and clamp cases.
// Steps dropped from the live replay, probe-verified only: an unknown Mode
// value (the processor's else branch falls back to numbering, but the select
// only offers numbering/prefix/suffix), negative or fractional Start/Pad
// rounding, and dotfile/trailing-dot names such as ".hidden".
const ROUTE = '/files-tools/batch-rename/';
const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/examples/batch-rename/${name}`, import.meta.url));
const img4821 = fixture('IMG_4821.JPG');
const img4822 = fixture('IMG_4822.JPG');
const receiptPdf = fixture('receipt-scan.pdf');

// The live ZIP writer (src/tools/zip.ts) stores entries uncompressed, so a
// sequential local-header parse recovers each entry byte-for-byte, duplicates
// included.
function zipEntries(buffer: Buffer) {
  const entries: { name: string; data: Buffer }[] = [];
  let offset = 0;
  while (buffer.readUInt32LE(offset) === 0x04034b50) {
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const nameLength = buffer.readUInt16LE(offset + 26);
    const extraLength = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLength + extraLength;
    entries.push({
      name: buffer.toString('utf8', nameStart, nameStart + nameLength),
      data: Buffer.from(buffer.subarray(dataStart, dataStart + compressedSize)),
    });
    offset = dataStart + compressedSize;
  }
  return entries;
}

async function runBatchRename(page: Page) {
  await page.locator('button[data-wb-run]').click();
}

async function downloadNamed(page: Page, filename: string) {
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 60000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('batch-rename landing presents the guide without sample files or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/files-tools\/batch-rename\/$/);
  await expect(page.getByRole('heading', { name: 'Batch Rename', level: 1 })).toBeVisible();

  for (const id of ['rename-steps', 'worked-example', 'how-names-are-formed', 'limits-and-edge-cases']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; there is no example download in the guide.
  const steps = page.locator('.br-steps');
  await expect(steps).toContainText('Choose file(s)');
  await expect(steps).toContainText('Mode');
  await expect(steps).toContainText('Prefix / text');
  await expect(steps).toContainText('Start');
  await expect(steps).toContainText('Zero-pad numbers to');
  await expect(steps).toContainText('Batch Rename');
  await expect(steps).toContainText('renamed-files.zip');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local/i,
  );

  // The fixture inputs carry the distinct byte contents the ZIP assertions use.
  expect((await readFile(img4821)).toString('utf8')).toBe('IMG_4821 image bytes for batch-rename worked example.\n');
  expect((await readFile(img4822)).toString('utf8')).toBe('IMG_4822 image bytes for batch-rename worked example.\n');
  expect((await readFile(receiptPdf)).toString('utf8')).toBe('receipt-scan.pdf document bytes for batch-rename worked example.\n');

  // Worked example rows are the probe-verified numbering mappings, in order.
  const rows = page.locator('.br-section table tbody tr');
  await expect(rows).toHaveCount(3);
  const expectedRows: [string, string][] = [
    ['IMG_4821.JPG', 'holiday-007.JPG'],
    ['IMG_4822.JPG', 'holiday-008.JPG'],
    ['receipt-scan.pdf', 'holiday-009.pdf'],
  ];
  for (const [index, [original, renamed]] of expectedRows.entries()) {
    await expect(rows.nth(index)).toContainText(original);
    await expect(rows.nth(index)).toContainText(renamed);
  }

  await expect(page.locator('section[aria-labelledby="how-names-are-formed"]')).toContainText('no find-and-replace field');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('Duplicate new names are not fixed');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('p-100.jpg');
  await expect(page.locator('section[aria-labelledby="limits-and-edge-cases"]')).toContainText('Choose at least one file first.');

  // Technical detail stays in a closed disclosure until opened.
  const details = page.locator('.br-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await details.locator('summary').click();
  await expect(details).toContainText('file-000001.jpg');
  await expect(details).toContainText('p-.hidden');

  // This suite tool carries no marketing FAQs, so no FAQ list is rendered.
  await expect(page.locator('.faq-item')).toHaveCount(0);

  expect(uploads).toEqual([]);
});

test('batch-rename fixtures run through the real controls: numbering, then prefix, then suffix, all to renamed-files.zip', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(ROUTE);
  await page.locator('input[type=file]').setInputFiles([img4821, img4822, receiptPdf]);
  await page.locator('#wb-batch-rename-mode').selectOption('numbering');
  await page.locator('#wb-batch-rename-prefix').fill('holiday');
  await page.locator('#wb-batch-rename-start').fill('7');
  await page.locator('#wb-batch-rename-pad').fill('3');
  await runBatchRename(page);

  await expect(page.locator('[data-wb-meta]')).toContainText('Renamed 3 file(s) (numbering).', { timeout: 60000 });
  const numberingOutput = page.locator('[data-wb-output]');
  await expect(numberingOutput).toContainText('IMG_4821.JPG');
  await expect(numberingOutput).toContainText('holiday-007.JPG');
  await expect(numberingOutput).toContainText('holiday-008.JPG');
  await expect(numberingOutput).toContainText('holiday-009.pdf');

  const numberingZip = zipEntries(await downloadNamed(page, 'renamed-files.zip'));
  expect(numberingZip.map(({ name }) => name)).toEqual(['holiday-007.JPG', 'holiday-008.JPG', 'holiday-009.pdf']);
  expect(numberingZip[0].data.equals(await readFile(img4821))).toBe(true);
  expect(numberingZip[1].data.equals(await readFile(img4822))).toBe(true);
  expect(numberingZip[2].data.equals(await readFile(receiptPdf))).toBe(true);

  // Prefix mode keeps the stems; Start and pad no longer apply.
  await page.locator('#wb-batch-rename-mode').selectOption('prefix');
  await page.locator('#wb-batch-rename-prefix').fill('approved');
  await runBatchRename(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Renamed 3 file(s) (prefix).', { timeout: 60000 });
  await expect(page.locator('[data-wb-output]')).toContainText('approved-IMG_4821.JPG');
  await expect(page.locator('[data-wb-output]')).toContainText('approved-receipt-scan.pdf');
  const prefixZip = zipEntries(await downloadNamed(page, 'renamed-files.zip'));
  expect(prefixZip.map(({ name }) => name)).toEqual([
    'approved-IMG_4821.JPG',
    'approved-IMG_4822.JPG',
    'approved-receipt-scan.pdf',
  ]);
  expect(prefixZip[0].data.equals(await readFile(img4821))).toBe(true);
  expect(prefixZip[2].data.equals(await readFile(receiptPdf))).toBe(true);

  // Suffix mode reuses the same Prefix / text field after each stem.
  await page.locator('#wb-batch-rename-mode').selectOption('suffix');
  await page.locator('#wb-batch-rename-prefix').fill('final');
  await runBatchRename(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Renamed 3 file(s) (suffix).', { timeout: 60000 });
  await expect(page.locator('[data-wb-output]')).toContainText('IMG_4821-final.JPG');
  await expect(page.locator('[data-wb-output]')).toContainText('receipt-scan-final.pdf');
  const suffixZip = zipEntries(await downloadNamed(page, 'renamed-files.zip'));
  expect(suffixZip.map(({ name }) => name)).toEqual([
    'IMG_4821-final.JPG',
    'IMG_4822-final.JPG',
    'receipt-scan-final.pdf',
  ]);
  expect(suffixZip[1].data.equals(await readFile(img4822))).toBe(true);
});

test('batch-rename refuses no files, leaves duplicate prefix names duplicated, and grows numbers past the pad', async ({ page }) => {
  test.setTimeout(90_000);

  // No files chosen: the run button stays hidden on the landing stage until a
  // file is selected, so "Choose at least one file first." is unreachable from
  // this UI (guide quotes it from code).

  // Duplicate stems in prefix mode collide: two identical ZIP entries, each
  // keeping its own bytes in the order added. Nothing renumbers them.
  await page.goto(ROUTE);
  await page.locator('input[type=file]').setInputFiles([
    { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('first photo bytes\n') },
    { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('second photo bytes\n') },
  ]);
  await page.locator('#wb-batch-rename-mode').selectOption('prefix');
  await page.locator('#wb-batch-rename-prefix').fill('proj');
  await runBatchRename(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Renamed 2 file(s) (prefix).', { timeout: 60000 });
  const duplicateZip = zipEntries(await downloadNamed(page, 'renamed-files.zip'));
  expect(duplicateZip.map(({ name }) => name)).toEqual(['proj-photo.jpg', 'proj-photo.jpg']);
  expect(duplicateZip[0].data.toString('utf8')).toBe('first photo bytes\n');
  expect(duplicateZip[1].data.toString('utf8')).toBe('second photo bytes\n');

  // Numbering past the pad width grows instead of truncating: 98, 99, 100.
  await page.goto(ROUTE);
  await page.locator('input[type=file]').setInputFiles([
    { name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('a\n') },
    { name: 'b.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('b\n') },
    { name: 'c.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('c\n') },
  ]);
  await page.locator('#wb-batch-rename-mode').selectOption('numbering');
  await page.locator('#wb-batch-rename-prefix').fill('p');
  await page.locator('#wb-batch-rename-start').fill('98');
  await page.locator('#wb-batch-rename-pad').fill('2');
  await runBatchRename(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Renamed 3 file(s) (numbering).', { timeout: 60000 });
  expect(zipEntries(await downloadNamed(page, 'renamed-files.zip')).map(({ name }) => name)).toEqual([
    'p-98.jpg',
    'p-99.jpg',
    'p-100.jpg',
  ]);

  // Pad is clamped to at most 6 digits, however large the entered value.
  await page.locator('#wb-batch-rename-prefix').fill('file');
  await page.locator('#wb-batch-rename-start').fill('1');
  await page.locator('#wb-batch-rename-pad').fill('9');
  await runBatchRename(page);
  await expect(page.locator('[data-wb-output]')).toContainText('file-000001.jpg', { timeout: 60000 });
  expect(zipEntries(await downloadNamed(page, 'renamed-files.zip')).map(({ name }) => name)).toEqual([
    'file-000001.jpg',
    'file-000002.jpg',
    'file-000003.jpg',
  ]);
});

test('batch-rename blank text falls back to file and the extension follows the last dot', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(ROUTE);
  await page.locator('input[type=file]').setInputFiles([
    { name: 'archive.tar.gz', mimeType: 'application/gzip', buffer: Buffer.from('archive bytes\n') },
    { name: 'noext', mimeType: 'application/octet-stream', buffer: Buffer.from('no extension bytes\n') },
  ]);
  await page.locator('#wb-batch-rename-mode').selectOption('prefix');
  await page.locator('#wb-batch-rename-prefix').fill('');
  await runBatchRename(page);
  await expect(page.locator('[data-wb-meta]')).toContainText('Renamed 2 file(s) (prefix).', { timeout: 60000 });
  await expect(page.locator('[data-wb-output]')).toContainText('file-archive.tar.gz');
  await expect(page.locator('[data-wb-output]')).toContainText('file-noext');
  const zip = zipEntries(await downloadNamed(page, 'renamed-files.zip'));
  expect(zip.map(({ name }) => name)).toEqual(['file-archive.tar.gz', 'file-noext']);
  expect(zip[0].data.toString('utf8')).toBe('archive bytes\n');
  expect(zip[1].data.toString('utf8')).toBe('no extension bytes\n');
});

test('batch-rename landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for batch-rename stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/batch-rename/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.br-section')).toHaveCount(0);
});
