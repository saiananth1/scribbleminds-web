import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Worked example: slides.odp, copied byte-for-byte from the repo fixture
// tests/fixtures/office/slides.odp that tests/office-suite.spec.ts already
// converts through this tool (pdf.js text check: "Scribbleminds ODP Slides",
// "First point", "Second point"). Its structure below is read straight from
// the package: 1,639 bytes, five ZIP entries, one <draw:page> in content.xml
// (master "Default") holding those three text boxes, no
// <presentation:notes> element, and no page-layout size in content.xml or
// styles.xml — so this spec claims no slide dimensions for the fixture.
// Probing was done in Node (.scratch/odp-to-pdf-probe/probe.mjs); a full
// LibreOffice conversion is not practical in Node, so the conversion outcome
// (slides.pdf, %PDF-, page count) is asserted live here through the real
// controls, with pdf-lib for the page count. Text extraction follows the
// office-suite/pdf.js pattern that already proves reliable for this fixture.
test.describe.configure({ mode: 'serial' });

const exampleOdp = fileURLToPath(
  new URL('./fixtures/examples/odp-to-pdf/slides.odp', import.meta.url),
);
const fixtureOdp = fileURLToPath(new URL('./fixtures/office/slides.odp', import.meta.url));
const odpMime = 'application/vnd.oasis.opendocument.presentation';

// Minimal ZIP reader (stored/DEFLATE entries), same approach as the
// powerpoint-to-pdf landing spec.
function unzipEntry(zip: Buffer, wanted: string): string {
  let offset = 0;
  while (offset + 30 <= zip.length) {
    if (zip.readUInt32LE(offset) !== 0x04034b50) break;
    const method = zip.readUInt16LE(offset + 8);
    const compressed = zip.readUInt32LE(offset + 18);
    const nameLength = zip.readUInt16LE(offset + 26);
    const extraLength = zip.readUInt16LE(offset + 28);
    const name = zip.subarray(offset + 30, offset + 30 + nameLength).toString('utf8');
    const dataStart = offset + 30 + nameLength + extraLength;
    const data = zip.subarray(dataStart, dataStart + compressed);
    if (name === wanted) {
      if (method === 0) return data.toString('utf8');
      if (method === 8) return inflateRawSync(data).toString('utf8');
      throw new Error(`unsupported zip method ${method} for ${wanted}`);
    }
    offset = dataStart + compressed;
  }
  throw new Error(`missing zip entry ${wanted}`);
}

// Independent pdf.js verification (collected before destroy, as in the
// office suites: destroying early can hang teardown).
async function readPdfText(path: string) {
  const task = getDocument({ data: new Uint8Array(await readFile(path)), useSystemFonts: true });
  let done = false;
  let pages: string[] = [];
  try {
    const pdf = await task.promise;
    const out: string[] = [];
    for (let index = 1; index <= pdf.numPages; index += 1) {
      const content = await (await pdf.getPage(index)).getTextContent();
      out.push(content.items.flatMap((item) => ('str' in item && item.str.trim() ? [item.str] : [])).join(' '));
    }
    pages = out;
    done = true;
    return pages;
  } finally {
    if (done) await task.destroy();
  }
}

async function choose(page: Page, name: string, content: Buffer, mimeType: string) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose ODP', exact: true }).click();
  await (await picker).setFiles({ name, mimeType, buffer: content });
}

function runButton(page: Page) {
  // BrowserWorkflow tool: the run button carries [data-run] and the label
  // "Convert ODP to PDF" (see lib / sibling office specs).
  return page.locator('[data-wb-run], [data-run]');
}

test('odp-to-pdf landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/odp-to-pdf/');
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/odp-to-pdf\/$/);
  await expect(page.getByRole('heading', { name: 'Convert ODP to PDF', level: 1 })).toBeVisible();

  // Section shell: section headings focusable, back-to-tool links.
  for (const id of ['convert-steps', 'file-requirements', 'what-to-check', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // The guide section itself carries no trust phrases and no sample downloads.
  // (Scoped to .od-guide: the workspace chrome and definition FAQs outside this
  // section are not part of this landing copy.)
  const guideText = (await page.locator('.od-guide').textContent())!.toLowerCase();
  for (const banned of [
    'runs in your browser',
    'run in your browser',
    'in your browser',
    'no sign-up required',
    'no sign up required',
    'original stays intact',
    'original unchanged',
    'no uploads required',
    'zero uploads',
    'never uploaded',
    'not uploaded',
    'no upload',
    'never leaves your browser',
    'on your device',
  ]) {
    expect(guideText).not.toContain(banned);
  }
  await expect(page.locator('.od-guide a[href^="/examples/"], .od-guide [href$=".odp"], .od-guide [href$=".pdf"]')).toHaveCount(0);
  // Detail stays in closed <details>, including the failures block.
  await expect(page.locator('.od-technical:not([open])')).toHaveCount(4);
  await expect(page.locator('.od-failures:not([open])')).toHaveCount(1);

  // The published example really is the copied office fixture: 1,639 bytes,
  // ZIP package, mimetype entry naming the presentation MIME type, and one
  // <draw:page> slide holding the three probed text lines. It carries no
  // notes element and no page-layout size, so the landing claims neither.
  const published = await readFile(exampleOdp);
  expect(published.equals(await readFile(fixtureOdp))).toBe(true);
  expect(published.length).toBe(1_639);
  expect(published.subarray(0, 4).toString('hex')).toBe('504b0304');
  expect(unzipEntry(published, 'mimetype')).toBe(odpMime);
  const contentXml = unzipEntry(published, 'content.xml');
  expect((contentXml.match(/<draw:page/g) ?? [])).toHaveLength(1);
  expect(contentXml).toContain('<office:presentation>');
  expect(contentXml).toContain('draw:master-page-name="Default"');
  expect(contentXml).toContain('Scribbleminds ODP Slides');
  expect(contentXml).toContain('First point');
  expect(contentXml).toContain('Second point');
  expect(contentXml).not.toContain('<presentation:notes');
  expect(contentXml).not.toContain('page-layout-properties');
  expect(unzipEntry(published, 'styles.xml')).not.toContain('page-layout-properties');

  // Steps quote the real controls and the first-run engine cost; the worked
  // example names the probed slide text and the slides.pdf output name.
  const steps = page.locator('.od-steps');
  await expect(steps).toContainText('Choose ODP');
  await expect(steps).toContainText('Convert ODP to PDF');
  await expect(steps).toContainText('243 MB');
  await expect(steps).toContainText('1.3 GB');
  await expect(steps).toContainText('Download PDF');
  await expect(steps).toContainText('slides.pdf');
  const example = page.locator('section[aria-labelledby="convert-steps"]');
  await expect(example).toContainText('1,639-byte');
  await expect(example).toContainText('Scribbleminds ODP Slides');
  await expect(page.locator('a[href="/pdf-tools/powerpoint-to-pdf/"]')).toBeVisible();
  await expect(page.locator('a[href="/pdf-tools/odt-to-pdf/"]')).toBeVisible();

  // Requirements carry the verified caps: .odp only, 1 file, 10 MB, no
  // separate slide-count limit, password rejection, notes and CJK limits.
  const requirements = page.locator('section[aria-labelledby="file-requirements"]');
  await expect(requirements).toContainText('one file, 10 MB per file');
  await expect(requirements).toContainText('No separate slide-count limit');
  await expect(requirements).toContainText('Password-protected presentations are rejected');
  await expect(requirements).toContainText('Speaker notes are not included');
  await expect(requirements).toContainText('Chinese, Japanese, and Korean characters may not convert correctly');
  await expect(requirements).toContainText('slides.odp');

  // Failure messages are quoted verbatim from the tool definition; open the
  // closed failures <details> first so the rows are visible.
  await page.locator('.od-failures summary').click();
  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('This file could not be converted. Choose a valid, unlocked .odp file.');
  await expect(failures).toContainText('This presentation is password-protected. Remove the password before converting.');
  await expect(failures).toContainText('The conversion engine failed to load. Check your connection and try again.');
  await expect(failures).toContainText('Choose an ODP file to continue.');

  // Visible FAQs and structured data align 1:1.
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faqNode).toBeTruthy();
  expect(faqNode.mainEntity).toHaveLength(5);
  expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
    await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
  );
  expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
    await page.locator('.faq-answer p').allTextContents(),
  );

  expect(uploads).toEqual([]);
});

test('odp-to-pdf test fixture runs through the real controls: slides.pdf with one page for the one probed slide', async ({ page }) => {
  // First run downloads the ~243 MB LibreOffice-WASM engine (about 1.3 GB
  // free memory); allow well beyond the sibling office suites' 240 s.
  test.setTimeout(900_000);
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  await page.goto('/pdf-tools/odp-to-pdf/');
  await choose(page, 'slides.odp', await readFile(exampleOdp), odpMime);
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  await expect(page.locator('[data-generic-workspace]')).not.toContainText('This tool processes files on your device.');
  await runButton(page).click();
  const downloadLink = page.getByRole('link', { name: 'Download PDF slides.pdf', exact: true });
  await expect(downloadLink).toBeVisible({ timeout: 540_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), downloadLink.click()]);
  expect(download.suggestedFilename()).toBe('slides.pdf');

  const pdfBytes = await readFile((await download.path())!);
  expect(pdfBytes.subarray(0, 5).toString()).toBe('%PDF-');
  // Page count via pdf-lib equals the probed slide count: one <draw:page>.
  const pdfDoc = await PDFDocument.load(pdfBytes);
  expect(pdfDoc.getPageCount()).toBe(1);
  // Text extraction follows the office-suite pattern proved for this fixture.
  const pages = await readPdfText((await download.path())!);
  expect(pages).toHaveLength(1);
  expect(pages[0]).toContain('Scribbleminds ODP Slides');
  expect(pages[0]).toContain('First point');
  expect(pages[0]).toContain('Second point');
  expect(apiTraffic).toEqual([]);
});

test('odp-to-pdf refusal paths stop before conversion: wrong type, oversize and invalid package bytes, with no upload', async ({ page }) => {
  const posts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') posts.push(request.url());
  });
  await page.goto('/pdf-tools/odp-to-pdf/');

  // Wrong type is refused at pick time, before any conversion can run. (Scoped to the
  // picker's group-error node: the landing below quotes fragments of these messages too.)
  await choose(page, 'notes.txt', Buffer.from('plain text is not a presentation'), 'text/plain');
  await expect(page.locator('[data-group-error]').filter({ hasText: 'is not a supported file type' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // Over the 10 MB cap is refused at pick time as well.
  await choose(page, 'big.odp', Buffer.alloc(11 * 1024 * 1024, 0), odpMime);
  await expect(page.locator('[data-group-error]').filter({ hasText: /exceeds/i })).toBeVisible();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // A .odp-named file that is not a ZIP package fails its package check before the engine
  // loads (convertOfficeBytes checks the ZIP signature first), with the definition's
  // invalid message verbatim in the alert and no download offered. A ZIP that is not an
  // ODP presentation passes that signature check and would need the ~243 MB engine load
  // to be refused; the sibling office specs do not cover that path live, so it is not
  // replayed here.
  await choose(page, 'fake.odp', Buffer.from('not a zip package at all'), odpMime);
  await runButton(page).click();
  await expect(page.getByRole('alert')).toHaveText('This file could not be converted. Choose a valid, unlocked .odp file.', { timeout: 60_000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  expect(posts).toEqual([]);
});

test('odp-to-pdf landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/odp-to-pdf/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for odp-to-pdf stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/odp-to-pdf/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.od-guide')).toHaveCount(0);
});
