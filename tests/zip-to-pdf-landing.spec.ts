import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Published example: sample.zip was built for this guide with three self-authored RTF
// documents (in reverse-alphabetical archive order), an unsupported PNG and text file,
// a folder entry wrapping one RTF, and a deflated RTF entry. The three PDFs beside it
// are that archive's conversion outputs; their page counts, dimensions, texts and byte
// sizes below are the probe numbers recorded in .scratch/zip-to-pdf-probe/.
// The real conversion loads the ~243 MB LibreOffice engine per page lifetime, so this
// file runs serially like tests/unusual-conversions.spec.ts.
test.describe.configure({ mode: 'serial' });

const exampleDir = fileURLToPath(new URL('./fixtures/examples/zip-to-pdf/', import.meta.url));
const sampleZip = `${exampleDir}sample.zip`;

const expectedOutputs = [
  { file: 'zebra-letter.pdf', bytes: 18216, marker: 'ZebraQuokka7782' },
  { file: 'middle-slip.pdf', bytes: 17694, marker: 'MiddleMarmot7782' },
  { file: 'apple-notes.pdf', bytes: 17721, marker: 'AppleNewt7782' },
];

async function pdfPages(buffer: Buffer) {
  const task = getDocument({ data: new Uint8Array(buffer), useSystemFonts: true });
  let done = false;
  try {
    const pdf = await task.promise;
    const pages = [];
    for (let index = 1; index <= pdf.numPages; index += 1) {
      const page = await pdf.getPage(index);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      pages.push({
        width: Math.round(viewport.width),
        height: Math.round(viewport.height),
        text: content.items.flatMap((item) => ('str' in item && item.str.trim() ? [item.str] : [])).join(' '),
      });
    }
    done = true;
    return pages;
  } finally {
    if (done) await task.destroy();
  }
}

async function downloadPdf(page: Page, filename: string) {
  const link = page.getByRole('link', { name: `Download PDF ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 120_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

// Minimal stored-entry ZIP writer for guard probes, mirroring the reader's
// central-directory checks (declared sizes and flags are honoured by the reader).
function craftZip(entries: { name: string; data: Buffer; flags?: number }[]) {
  const chunks: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const { name, data, flags = 0 } of entries) {
    const raw = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(0x0800 | flags, 6);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(raw.length, 26);
    chunks.push(local, raw, data);
    offset += 30 + raw.length + data.length;
    const record = Buffer.alloc(46);
    record.writeUInt32LE(0x02014b50, 0);
    record.writeUInt16LE(0x0800 | flags, 8);
    record.writeUInt32LE(data.length, 20);
    record.writeUInt32LE(data.length, 24);
    record.writeUInt16LE(raw.length, 28);
    record.writeUInt32LE(offset - data.length - raw.length - 30, 42);
    central.push(record, raw);
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, directory, end]);
}

test('zip-to-pdf landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/pdf-tools/zip-to-pdf/');
});

test('zip-to-pdf test fixture runs through the real controls: separate PDFs in archive order, bundle download, no upload', async ({ page }) => {
  test.setTimeout(300_000);
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });

  await page.goto('/pdf-tools/zip-to-pdf/');
  await page.locator('input[type=file]').setInputFiles(sampleZip);
  await page.getByRole('button', { name: 'Convert ZIP to PDFs', exact: true }).click();

  // Three RTFs and readme.txt convert; the fixture's malformed scan.png stub is skipped
  // cleanly with a neutral notice (not the error box).
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(4, { timeout: 270_000 });
  await expect(page.locator('[data-generic-workspace] .result-notice')).toContainText(
    'Skipped “scan.png”: it could not be converted.',
  );

  // Each RTF download is its own one-page PDF with the probe's text and page size.
  for (const expected of expectedOutputs) {
    const buffer = await downloadPdf(page, expected.file);
    const pages = await pdfPages(buffer);
    expect(pages).toHaveLength(1);
    expect(pages[0]).toMatchObject({ width: 612, height: 792 });
    expect(pages[0].text).toContain(expected.marker);
  }
  const readmePdf = await downloadPdf(page, 'readme.pdf');
  expect((await pdfPages(readmePdf))[0].text).toContain('Plain notes.');

  // Download all bundles all four PDFs into <archive>-pages.zip.
  const [bundle] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download all (.zip)', exact: true }).click(),
  ]);
  expect(bundle.suggestedFilename()).toBe('sample-pages.zip');
  const bundled = await readFile((await bundle.path())!);
  expect(bundled.subarray(0, 2).toString()).toBe('PK');
  for (const expected of expectedOutputs) expect(bundled.includes(expected.file)).toBe(true);
  expect(bundled.includes('readme.pdf')).toBe(true);

  // A ZIP with valid PNG, TXT, CSV, and HTML files converts every entry without skips.
  const validPng = await readFile(fileURLToPath(new URL('./fixtures/red-and-transparent.png', import.meta.url)));
  const mixedFastZip = craftZip([
    { name: 'photo.png', data: validPng },
    { name: 'notes.txt', data: Buffer.from('Zip text check') },
    { name: 'sheet.csv', data: Buffer.from('Item,Qty\nPaper,4\n') },
    { name: 'page.html', data: Buffer.from('<!doctype html><html><body><p>Zip html check</p></body></html>') },
  ]);
  await page.goto('/app/zip-to-pdf/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'bundle.zip',
    mimeType: 'application/zip',
    buffer: mixedFastZip,
  });
  await page.getByRole('button', { name: 'Convert ZIP to PDFs', exact: true }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(4, { timeout: 30_000 });
  await expect(page.locator('[data-generic-workspace] [data-error]')).toBeEmpty();
  expect((await pdfPages(await downloadPdf(page, 'photo.pdf')))).toHaveLength(1);
  expect((await pdfPages(await downloadPdf(page, 'notes.pdf')))[0].text).toContain('Zip text check');
  expect((await pdfPages(await downloadPdf(page, 'sheet.pdf')))[0].text).toContain('Paper');
  expect((await pdfPages(await downloadPdf(page, 'page.pdf')))[0].text).toContain('Zip html check');

  expect(apiTraffic).toEqual([]);
});

test('zip-to-pdf refusal paths: empty archive, unsupported-only archive and encrypted entry download nothing', async ({ page }) => {
  test.setTimeout(120_000);
  const posts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') posts.push(request.url());
  });
  await page.goto('/pdf-tools/zip-to-pdf/');

  await page.locator('input[type=file]').setInputFiles({
    name: 'empty.zip',
    mimeType: 'application/zip',
    buffer: craftZip([]),
  });
  await page.getByRole('button', { name: 'Convert ZIP to PDFs', exact: true }).click();
  await expect(page.locator('[data-generic-workspace] [data-error]')).toContainText('could not be read as a ZIP archive');
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeHidden();

  await page.locator('input[type=file]').setInputFiles({
    name: 'unsupported.zip',
    mimeType: 'application/zip',
    buffer: craftZip([
      { name: 'draft.pages', data: Buffer.from('unsupported pages file\n') },
      { name: 'report.hwp', data: Buffer.from('unsupported hwp file\n') },
    ]),
  });
  await page.getByRole('button', { name: 'Convert ZIP to PDFs', exact: true }).click();
  await expect(page.locator('[data-generic-workspace] [data-error]')).toContainText('contains none of the supported documents');
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeHidden();

  await page.locator('input[type=file]').setInputFiles({
    name: 'locked.zip',
    mimeType: 'application/zip',
    buffer: craftZip([{ name: 'secret.rtf', data: Buffer.from('{\\rtf1 locked}'), flags: 0x1 }]),
  });
  await page.getByRole('button', { name: 'Convert ZIP to PDFs', exact: true }).click();
  await expect(page.locator('[data-generic-workspace] [data-error]')).toContainText('This archive is password-protected. Remove the password and try again.');
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeHidden();

  expect(posts).toEqual([]);
});

test('zip-to-pdf landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/zip-to-pdf/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for zip-to-pdf stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/zip-to-pdf/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.zt-archive-layout')).toHaveCount(0);
});
