import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Published example: meeting.docx, the fixture tests/office-conversion.spec.ts already converts
// through this tool in a real browser. meeting.pdf beside it is the output produced from that exact
// DOCX by the same LibreOffice WASM engine (Node entry point, for measurement) — asserted below by
// size, header and extracted text, never by invented byte counts of a browser download.
//
// No live browser conversion is replayed here: the engine is ~243 MB with ~1.3 GB peak memory and
// the existing office-conversion suite already covers the live meeting.docx -> meeting.pdf flow
// (240 s timeout, pdf.js text check, zero /api/ traffic) plus the 320px keyboard flow. This spec
// therefore asserts the landing, the published-example evidence chain, and the refusal paths that
// stop before the engine loads (wrong type and oversize at pick time; the ZIP package check runs
// before engine load in convertOfficeBytes).
const exampleDocx = fileURLToPath(new URL('../public/examples/word-to-pdf/meeting.docx', import.meta.url));
const examplePdf = fileURLToPath(new URL('../public/examples/word-to-pdf/meeting.pdf', import.meta.url));
const fixtureDocx = fileURLToPath(new URL('./fixtures/office/meeting.docx', import.meta.url));
const docxMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

async function readPdfPages(path: string) {
  const task = getDocument({ data: new Uint8Array(await readFile(path)), useSystemFonts: true });
  let done = false;
  try {
    const pdf = await task.promise;
    const pages: string[] = [];
    for (let index = 1; index <= pdf.numPages; index += 1) {
      const content = await (await pdf.getPage(index)).getTextContent();
      pages.push(content.items.flatMap((item) => ('str' in item && item.str.trim() ? [item.str] : [])).join(' '));
    }
    done = true;
    return pages;
  } finally {
    if (done) await task.destroy();
  }
}

async function choose(page: Page, name: string, content: Buffer, mimeType: string) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose Word', exact: true }).click();
  await (await picker).setFiles({ name, mimeType, buffer: content });
}

test('word-to-pdf landing shows the worked example, steps, preserved-vs-shifted table, requirements, privacy boundary and failures, with aligned FAQs and 320px layout', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/pdf-tools/word-to-pdf/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/pdf-tools\/word-to-pdf\/$/);
  await expect(page.getByRole('heading', { name: 'Convert Word to PDF', level: 1 })).toBeVisible();

  // Section shell: sticky jump nav, section headings focusable, back-to-tool links.
  for (const id of ['worked-example', 'convert-steps', 'preserved-and-shifted', 'file-requirements', 'privacy-and-engine', 'if-it-fails']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
    await expect(page.locator(`.tool-section-links a[href="#${id}"]`)).toBeVisible();
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Worked example cards: the input DOCX contents and the PDF text that came out of them.
  const example = page.locator('.wt-example-layout');
  await expect(example).toContainText('meeting.docx');
  await expect(example).toContainText('Scribbleminds Meeting Notes');
  await expect(example).toContainText('Café summary line for the word conversion check.');
  await expect(example).toContainText('Reyes, Amelia');
  await expect(example).toContainText('Lisbon');
  await expect(example).toContainText('Jonas');
  await expect(example).toContainText('Oslo');
  await expect(example).toContainText('Second page closing line.');
  await expect(example).toContainText('meeting.pdf');
  await expect(example).toContainText('36,868 bytes');
  await expect(example).toContainText('13,638 bytes');
  await expect(page.locator('a[href="/examples/word-to-pdf/meeting.docx"]').first()).toBeVisible();
  await expect(page.locator('a[href="/examples/word-to-pdf/meeting.pdf"]').first()).toBeVisible();
  const downloadBox = await page.locator('a[href="/examples/word-to-pdf/meeting.docx"]').first().boundingBox();
  expect(downloadBox?.height).toBeGreaterThanOrEqual(44);

  // The published DOCX is byte-identical to the fixture the live office suite converts, and the
  // published PDF is a %PDF- file whose two pages extract exactly the example text.
  expect((await readFile(exampleDocx)).equals(await readFile(fixtureDocx))).toBe(true);
  expect((await readFile(exampleDocx)).length).toBe(36_868);
  const pdfBytes = await readFile(examplePdf);
  expect(pdfBytes.length).toBe(13_638);
  expect(pdfBytes.subarray(0, 5).toString()).toBe('%PDF-');
  const pages = await readPdfPages(examplePdf);
  expect(pages).toHaveLength(2);
  expect(pages[0]).toContain('Scribbleminds Meeting Notes');
  expect(pages[0]).toContain('Café summary line for the word conversion check.');
  expect(pages[0]).toContain('Reyes, Amelia');
  expect(pages[0]).toContain('Lisbon');
  expect(pages[1]).toContain('Second page closing line.');

  // Steps quote the real controls and the first-run engine cost.
  const steps = page.locator('.wt-steps');
  await expect(steps).toContainText('Choose Word');
  await expect(steps).toContainText('Convert Word to PDF');
  await expect(steps).toContainText('243 MB');
  await expect(steps).toContainText('1.3 GB');
  await expect(steps).toContainText('Download PDF');

  // Preserved-vs-shifted table: verified rows carry the example; caveats stay conditional.
  const table = page.locator('.wt-table');
  await expect(table).toContainText('Accented characters');
  await expect(table).toContainText('Café');
  await expect(table).toContainText('may not convert correctly because the built-in fonts do not cover them');
  await expect(table).toContainText('Complex charts may render differently than in Word');
  await expect(table).toContainText('Tracked-change markup may render differently than in Word');
  await expect(table).toContainText('makes no claim');
  await expect(page.locator('section[aria-labelledby="preserved-and-shifted"]')).toContainText('Compress PDF');

  // Requirements carry the verified caps: .doc/.docx only, 1 file, 10 MB, same-stem output name.
  const requirements = page.locator('.wt-rows').first();
  await expect(requirements).toContainText('.doc, .docx · 1 file · 10 MB per file');
  await expect(requirements).toContainText('meeting.pdf');
  await expect(requirements).toContainText('Password-protected documents are rejected');

  // Privacy boundary is stated as on-device conversion, with engine download as the only travel.
  const privacy = page.locator('section[aria-labelledby="privacy-and-engine"]');
  await expect(privacy).toContainText('never uploaded');
  await expect(privacy).toContainText('processes files on your device');
  await expect(privacy).toContainText('/api/');

  // Failure messages are quoted verbatim from the tool definition.
  const failures = page.locator('section[aria-labelledby="if-it-fails"]');
  await expect(failures).toContainText('This file could not be converted. Choose a valid, unlocked .doc or .docx file.');
  await expect(failures).toContainText('This document is password-protected. Remove the password in Word before converting.');
  await expect(failures).toContainText('The conversion engine failed to load. Check your connection and try again.');
  await expect(failures).toContainText('Choose a Word file to continue.');

  // Visible FAQs and structured data align 1:1.
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const faqNode = jsonLd['@graph'].find((node: { '@type': string }) => node['@type'] === 'FAQPage');
  expect(faqNode).toBeTruthy();
  expect(faqNode.mainEntity).toHaveLength(6);
  expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
    await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
  );
  expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
    await page.locator('.faq-answer p').allTextContents(),
  );

  expect(uploads).toEqual([]);
});

test('word-to-pdf refusal paths stop before conversion: wrong type, oversize and invalid package, with no upload', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });
  await page.goto('/pdf-tools/word-to-pdf/');

  // Wrong type is refused at pick time, before any conversion can run. (Scoped to the picker's
  // group-error node: the landing below quotes fragments of these messages too.)
  await choose(page, 'notes.txt', Buffer.from('plain text is not a word file'), 'text/plain');
  await expect(page.locator('[data-group-error]').filter({ hasText: 'is not a supported file type' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // Over the 10 MB cap is refused at pick time as well.
  await choose(page, 'big.docx', Buffer.alloc(11 * 1024 * 1024, 0), docxMime);
  await expect(page.locator('[data-group-error]').filter({ hasText: /exceeds/i })).toBeVisible();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // A .docx-named file that is not a ZIP package fails its package check before the engine
  // loads, with the definition's invalid message verbatim and no download offered. (Live
  // successful conversion is covered by tests/office-conversion.spec.ts; replaying the
  // ~243 MB engine here would duplicate that heavy coverage.)
  await choose(page, 'fake.docx', Buffer.from('not a zip package at all'), docxMime);
  await page.getByRole('button', { name: 'Convert Word to PDF', exact: true }).click();
  await expect(page.locator('p[data-error]').filter({ hasText: 'This file could not be converted. Choose a valid, unlocked .doc or .docx file.' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  expect(uploads).toEqual([]);
});

test('word-to-pdf landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/pdf-tools/word-to-pdf/');
    await expect(page.locator('.wt-example-layout')).toBeVisible();
    await expect(page.locator('.wt-table')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for word-to-pdf stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/word-to-pdf/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.wt-example-layout')).toHaveCount(0);
});
