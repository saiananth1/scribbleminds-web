import { expectCompactLanding, expectPublicGuide } from './public-guide';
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

test('odp-to-pdf landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/pdf-tools/odp-to-pdf/');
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
