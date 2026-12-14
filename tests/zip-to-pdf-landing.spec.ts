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

const exampleDir = fileURLToPath(new URL('../public/examples/zip-to-pdf/', import.meta.url));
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

test('zip-to-pdf landing shows archive-to-separate-PDFs example, steps, requirements and recovery, with aligned FAQs and 320px layout', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/zip-to-pdf/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/zip-to-pdf\/$/);
  await expect(page.getByRole('heading', { name: 'Convert ZIP Files to PDF', level: 1 })).toBeVisible();

  for (const id of ['archive-to-pdfs', 'convert-steps', 'file-requirements', 'next-step', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Archive panel lists entries in archive order (reverse alphabetical on purpose):
  // zebra converts, PNG/text skip, the folder entry is ignored, the subfolder RTF flattens.
  const entriesText = (await page.locator('.zt-entries li').allTextContents()).join('\n');
  const order = ['zebra-letter.rtf', 'scan.png', 'folder/', 'folder/middle-slip.rtf', 'apple-notes.rtf', 'readme.txt'];
  let cursor = -1;
  for (const name of order) {
    const at = entriesText.indexOf(name, cursor + 1);
    expect(at, `${name} in archive order`).toBeGreaterThan(cursor);
    cursor = at;
  }
  await expect(page.locator('.zt-archive')).toContainText('Skipped');
  await expect(page.locator('.zt-archive')).toContainText('Ignored');
  await expect(page.locator('a[href="/examples/zip-to-pdf/sample.zip"]')).toBeVisible();

  // Three separate outputs, no merged file, with the probe's sizes and dimensions.
  await expect(page.locator('.zt-output')).toHaveCount(3);
  const outputsText = await page.locator('.zt-outputs').innerText();
  for (const expected of expectedOutputs) {
    expect(outputsText).toContain(expected.file);
    expect(outputsText).toContain(expected.marker);
    expect(outputsText).toContain('612 × 792 pt');
  }
  await expect(page.locator('section[aria-labelledby="archive-to-pdfs"]')).toContainText('does not merge');
  await expect(page.locator('section[aria-labelledby="archive-to-pdfs"]')).toContainText('Skipped 2 unsupported files: scan.png, readme.txt');

  // Published assets really are the probe outputs: exact byte sizes, one 612x792 page,
  // and the marker text extracted from each PDF.
  expect((await readFile(sampleZip)).length).toBe(1701);
  for (const expected of expectedOutputs) {
    const buffer = await readFile(`${exampleDir}${expected.file}`);
    expect(buffer.length).toBe(expected.bytes);
    expect(buffer.subarray(0, 5).toString()).toBe('%PDF-');
    const pages = await pdfPages(buffer);
    expect(pages).toHaveLength(1);
    expect(pages[0]).toMatchObject({ width: 612, height: 792 });
    expect(pages[0].text).toContain(expected.marker);
  }

  // Steps quote the real controls; requirements carry the verified caps and naming rules.
  const steps = page.locator('.zt-steps');
  await expect(steps).toContainText('Choose ZIP');
  await expect(steps).toContainText('Convert ZIP to PDFs');
  await expect(steps).toContainText('Download all (.zip)');
  await expect(steps).toContainText('sample-pages.zip');
  await expect(steps).toContainText('243 MB');
  const requirements = page.locator('.zt-rows').first();
  await expect(requirements).toContainText('20 entries');
  await expect(requirements).toContainText('30 MB');
  await expect(requirements).toContainText('.docx');
  await expect(requirements).toContainText('same-2.pdf');
  await expect(requirements).toContainText('SAME-3.pdf');
  await expect(page.locator('section[aria-labelledby="next-step"] a[href="/pdf-tools/merge-pdf/"]')).toBeVisible();
  await expect(page.locator('section[aria-labelledby="next-step"] a[href="/pdf-tools/images-to-pdf/"]')).toBeVisible();
  await expect(page.locator('section[aria-labelledby="if-it-fails"]')).toContainText('contains none of the supported documents');
  await expect(page.locator('section[aria-labelledby="if-it-fails"]')).toContainText('password-protected. Remove the password');
  await expect(page.locator('section[aria-labelledby="if-it-fails"]')).toContainText('could not be converted');

  // Visible FAQs and structured data align 1:1.
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faqNode).toBeTruthy();
  expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
    await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
  );
  expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
    await page.locator('.faq-answer p').allTextContents(),
  );

  expect(uploads).toEqual([]);
});

test('zip-to-pdf worked example replays through the real controls: separate PDFs in archive order, bundle download, no upload', async ({ page }) => {
  test.setTimeout(300_000);
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });

  await page.goto('/pdf-tools/zip-to-pdf/');
  await page.locator('input[type=file]').setInputFiles(sampleZip);
  await page.getByRole('button', { name: 'Convert ZIP to PDFs', exact: true }).click();

  // Unsupported entries are named while the batch still succeeds. Scoped to the
  // workspace error slot, because the landing guide quotes the same warning.
  await expect(page.locator('[data-generic-workspace] [data-error]')).toContainText(
    'Skipped 2 unsupported files: scan.png, readme.txt',
    { timeout: 270_000 },
  );
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(3);

  // Each download is its own one-page PDF with the probe's text and page size.
  // (Byte sizes are not asserted live: names, pages, dimensions and text are the contract.)
  for (const expected of expectedOutputs) {
    const buffer = await downloadPdf(page, expected.file);
    const pages = await pdfPages(buffer);
    expect(pages).toHaveLength(1);
    expect(pages[0]).toMatchObject({ width: 612, height: 792 });
    expect(pages[0].text).toContain(expected.marker);
  }

  // Download all bundles the three PDFs into <archive>-pages.zip.
  const [bundle] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download all (.zip)', exact: true }).click(),
  ]);
  expect(bundle.suggestedFilename()).toBe('sample-pages.zip');
  const bundled = await readFile((await bundle.path())!);
  expect(bundled.subarray(0, 2).toString()).toBe('PK');
  for (const expected of expectedOutputs) expect(bundled.includes(expected.file)).toBe(true);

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
      { name: 'readme.txt', data: Buffer.from('plain text only\n') },
      { name: 'scan.png', data: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]) },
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
    await expect(page.locator('.zt-archive')).toBeVisible();
    await expect(page.locator('.zt-outputs')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for zip-to-pdf stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/zip-to-pdf/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.zt-archive-layout')).toHaveCount(0);
});
