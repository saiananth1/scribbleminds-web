import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Published example: the deck.pptx fixture already exercised by
// tests/office-suite.spec.ts (2 slides: "Scribbleminds Launch Deck" / bullets,
// then "Roadmap" with North, South, Reyes, Amelia), published here so readers
// can replay the worked example. Its slide text below is read straight from
// the file's slide XML; the PDF assertions mirror the office-suite pdf.js
// verification (selectable text, deck.pdf name, zero /api/ traffic).
test.describe.configure({ mode: 'serial' });

const examplePptx = fileURLToPath(
  new URL('./fixtures/examples/powerpoint-to-pdf/deck.pptx', import.meta.url),
);
const pptxMime = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

// Minimal ZIP reader (stored/DEFLATE entries) for independently checking the
// published example's slide XML — same approach as tests/office-suite.spec.ts.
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

async function choose(page: Page, label: string, name: string, content: Buffer, mimeType: string) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: label, exact: true }).click();
  await (await picker).setFiles({ name, mimeType, buffer: content });
}

test('powerpoint-to-pdf landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/pdf-tools/powerpoint-to-pdf/');
});

test('powerpoint-to-pdf test fixture runs through the real controls: deck.pdf with selectable text, no upload, and refusals', async ({ page }) => {
  test.setTimeout(240_000);
  const apiTraffic: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/')) apiTraffic.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  await page.goto('/pdf-tools/powerpoint-to-pdf/');
  await choose(page, 'Choose PowerPoint', 'deck.pptx', await readFile(examplePptx), pptxMime);
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  await expect(page.locator('[data-generic-workspace]')).not.toContainText('This tool processes files on your device.');
  await page.getByRole('button', { name: 'Convert PowerPoint to PDF' }).click();
  const downloading = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download PDF deck.pdf', exact: true }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe('deck.pdf');
  const pages = await readPdfText((await download.path())!);
  expect(pages).toHaveLength(2);
  expect(pages[0]).toContain('Scribbleminds Launch Deck');
  expect(pages[0]).toContain('First bullet');
  expect(pages[0]).toContain('Second bullet');
  expect(pages[1]).toContain('Roadmap');
  expect(pages[1]).toContain('Reyes');
  expect(pages[1]).toContain('Amelia');
  expect(apiTraffic).toEqual([]);

  // Refusals (mirroring tests/office-suite.spec.ts): wrong type and oversize
  // are stopped at the picker, invalid contents at conversion, with no POST.
  const posts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST') posts.push(request.url());
  });
  await page.goto('/pdf-tools/powerpoint-to-pdf/');
  await choose(page, 'Choose PowerPoint', 'notes.txt', Buffer.from('plain text is not a deck'), 'text/plain');
  await expect(page.getByText('is not a supported file type')).toBeVisible();

  await choose(page, 'Choose PowerPoint', 'big.pptx', Buffer.alloc(11 * 1024 * 1024, 0), pptxMime);
  await expect(page.getByText(/exceeds/i)).toBeVisible();

  await choose(page, 'Choose PowerPoint', 'fake.pptx', Buffer.from('not a pptx zip'), pptxMime);
  await page.getByRole('button', { name: 'Convert PowerPoint to PDF' }).click();
  await expect(page.locator('[data-error]').getByText('This file could not be converted. Choose a valid, unlocked .pptx file.')).toBeVisible();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeHidden();
  expect(posts).toEqual([]);
});

test('powerpoint-to-pdf landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/powerpoint-to-pdf/');
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for powerpoint-to-pdf stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/powerpoint-to-pdf/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.pp-example')).toHaveCount(0);
});
