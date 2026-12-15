import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, degrees, StandardFonts } from 'pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { hasUnembeddedPdfFonts, validatePdfA2bStructure } from '../src/tools/office/pdfa-validate';

// Ticket 13 seams under test:
//   S1 public tool pages (browser workflow PDF->PDF/A-2b) on public + app routes.
//   S2 independent structural verification of the artifact: PDF 1.7 header,
//      XMP/pdfaid markers, OutputIntents, and font-free page images via PDF.js.
//      The pure structural validator is also covered directly so the honest
//      failure path is verified without depending on engine output.
//   S3 invalid/oversize/encrypted rejection with no upload, keyboard-only flow
//      at 320px, and the network boundary (no /api/ traffic: browser-local).
//
// Run this file with --workers=1: the shared LibreOffice engine is heavy
// (~243 MB download, ~1.3 GB peak memory), so conversions run serially.
test.describe.configure({ mode: 'serial' });

async function choose(page: Page, label: string, name: string, content: Buffer, mimeType: string) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: label, exact: true }).click();
  await (await picker).setFiles({ name, mimeType, buffer: content });
}

async function inspectImageArchive(path: string, sizes = [[612, 792]]) {
  const { readFile } = await import('node:fs/promises');
  const task = getDocument({ data: new Uint8Array(await readFile(path)), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    expect(pdf.numPages).toBe(sizes.length);
    for (const [index, [width, height]] of sizes.entries()) {
      const page = await pdf.getPage(index + 1);
      expect(page.getViewport({ scale: 1 })).toMatchObject({ width, height });
      expect((await page.getTextContent()).items).toHaveLength(0);
      const commands = await page.getOperatorList();
      expect(commands.fnArray).toContain(OPS.paintImageXObject);
    }
  } finally {
    await task.destroy();
  }
}

async function readPdfBytes(path: string) {
  const { readFile } = await import('node:fs/promises');
  return readFile(path);
}

async function makePdfBytes(lines: string[]) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([612, 792]);
  lines.forEach((line, index) => {
    page.drawText(line, { x: 72, y: 720 - index * 24, size: 14, font });
  });
  return Buffer.from(await pdf.save());
}

test('a guest converts a PDF to PDF/A-2b on-device with no upload', async ({ page }) => {
  test.setTimeout(240_000);
  const workerErrors: string[] = [];
  page.on('pageerror', error => workerErrors.push(error.message));
  page.on('console', message => {
    if (message.text().includes('Setting up fake worker')) workerErrors.push(message.text());
  });
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  const response = await page.goto('/pdf-tools/pdf-to-pdfa/');
  expect(response?.status()).toBe(200);

  const pdf = await PDFDocument.load(await makePdfBytes(['Scribbleminds archival sentence for the PDF/A check.']));
  const landscape = pdf.addPage([500, 700]);
  landscape.setRotation(degrees(90));
  landscape.drawText('Second page, rotated.', { x: 50, y: 80, rotate: degrees(90) });
  await choose(page, 'Choose PDF', 'report.pdf', Buffer.from(await pdf.save()), 'application/pdf');
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  await expect(page.locator('[data-generic-preview] .preview-page canvas')).toHaveCount(2);
  expect(workerErrors).toEqual([]);
  await expect(page.locator('[data-generic-workspace]')).not.toContainText('This tool processes files on your device.');
  await expect(page.locator('[data-generic-workspace]').getByText('PDF/A-2b', { exact: false }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Convert to PDF/A-2b' }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download PDF/A report-pdfa.pdf', exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('report-pdfa.pdf');
  const path = (await download.path())!;
  const raw = await readPdfBytes(path);
  // Independent structural verification of the declared profile.
  expect(raw.subarray(0, 8).toString('latin1')).toBe('%PDF-1.7');
  const latin = raw.toString('latin1');
  expect(latin).toContain('OutputIntents');
  expect(latin.toLowerCase()).toContain('pdfaid');
  expect(validatePdfA2bStructure(new Uint8Array(raw))).toEqual([]);
  expect(hasUnembeddedPdfFonts(await PDFDocument.load(raw))).toBe(false);
  await expect(page.getByText(/contains page images to preserve the layout/)).toBeVisible();
  await inspectImageArchive(path, [[612, 792], [700, 500]]);
  expect(apiTraffic).toEqual([]);
});

test('the structural validator reports non-conformant output honestly', async () => {
  const plain = await makePdfBytes(['Not an archival file.']);
  expect(hasUnembeddedPdfFonts(await PDFDocument.load(plain))).toBe(true);
  const issues = validatePdfA2bStructure(new Uint8Array(plain));
  expect(issues.length).toBeGreaterThan(0);
  expect(issues.join(' ')).toMatch(/PDF 1\.7|OutputIntents|pdfaid/);

  const synthetic = Buffer.from(
    '%PDF-1.7\n1 0 obj\n<< /Type /Catalog /OutputIntents [2 0 R] >>\nendobj\n' +
    '<x:xmpmeta><rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/" pdfaid:part="2" pdfaid:conformance="B"/></rdf:Description></x:xmpmeta>',
    'latin1',
  );
  expect(validatePdfA2bStructure(new Uint8Array(synthetic))).toEqual([]);
});

test('pdf-to-pdfa rejects wrong-type, oversize, and encrypted files without uploading', async ({ page }) => {
  const posts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') posts.push(request.url());
  });
  await page.goto('/pdf-tools/pdf-to-pdfa/');
  await choose(page, 'Choose PDF', 'notes.txt', Buffer.from('plain text is not a pdf'), 'text/plain');
  await expect(page.getByText('is not a supported file type')).toBeVisible();

  await choose(
    page, 'Choose PDF', 'big.pdf', Buffer.alloc(11 * 1024 * 1024, 0),
    'application/pdf',
  );
  await expect(page.getByText(/exceeds/i)).toBeVisible();

  const encrypted = Buffer.concat([
    Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\ntrailer\n<< /Encrypt 5 0 R >>\n', 'latin1'),
    Buffer.alloc(100, 0),
  ]);
  await choose(page, 'Choose PDF', 'locked.pdf', encrypted, 'application/pdf');
  await page.getByRole('button', { name: 'Convert to PDF/A-2b' }).click();
  await expect(page.locator('[data-error]').getByText(/password-protected/i)).toBeVisible();
  expect(posts).toEqual([]);
});

test('the app route serves the same PDF/A workflow', async ({ page }) => {
  const response = await page.goto('/app/pdf-to-pdfa/');
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('button', { name: 'Choose PDF', exact: true })).toBeEnabled();
});

test('a keyboard-only guest converts a PDF to PDF/A-2b at 320px width', async ({ page, browserName }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/pdf-tools/pdf-to-pdfa/');
  await page.evaluate(() => document.fonts.ready.then(() => undefined).catch(() => undefined));
  // Safari moves Tab through form controls only; Option+Tab reaches every
  // control including buttons and links. Chromium reaches all with plain Tab.
  const tabKey = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
  const pressTab = () => page.keyboard.press(tabKey);

  // Tab from the top until the PDF picker has focus, then open it via keyboard.
  // The picker starts disabled until the workflow script hydrates, so wait
  // for it to become operable first.
  const chooseButton = page.getByRole('button', { name: 'Choose PDF', exact: true });
  await expect(chooseButton).toBeEnabled();
  for (let tab = 0; tab < 60; tab += 1) {
    if (await chooseButton.evaluate((el) => el === document.activeElement)) break;
    await pressTab();
  }
  await expect(chooseButton).toBeFocused();
  let opened = false;
  for (let attempt = 0; attempt < 3 && !opened; attempt += 1) {
    const seen = page.waitForEvent('filechooser', { timeout: 10_000 }).catch(() => null);
    await chooseButton.press('Enter');
    const picker = await seen;
    if (picker) {
      const pdfBytes = await makePdfBytes(['Keyboard archival sentence.']);
      await picker.setFiles({ name: 'report.pdf', mimeType: 'application/pdf', buffer: pdfBytes });
      opened = true;
    }
  }
  expect(opened).toBe(true);
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();

  // Tab to the Convert action and run it via keyboard alone.
  const convertButton = page.getByRole('button', { name: 'Convert to PDF/A-2b', exact: true });
  for (let tab = 0; tab < 60; tab += 1) {
    if (await convertButton.evaluate((el) => el === document.activeElement)) break;
    await pressTab();
  }
  await expect(convertButton).toBeFocused();
  await convertButton.press('Enter');
  // The result renders a download link; reach it by keyboard and open it.
  const downloadLink = page.getByRole('link', { name: 'Download PDF/A report-pdfa.pdf', exact: true });
  await expect(downloadLink).toBeVisible({ timeout: 120_000 });
  for (let tab = 0; tab < 60; tab += 1) {
    if (await downloadLink.evaluate((el) => el === document.activeElement)) break;
    await pressTab();
  }
  await expect(downloadLink).toBeFocused();
  const downloading = page.waitForEvent('download');
  await downloadLink.press('Enter');
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('report-pdfa.pdf');
  await inspectImageArchive((await download.path())!);
});
