import { expectPublicGuide } from './public-guide';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/files-suite.ts, zip-extract branch) parses
// the central directory by hand: entry count/offset from the EOCD, method and
// sizes per central entry, directory names ending "/" skipped, stored
// (method 0) bytes copied, DEFLATE (method 8) inflated via
// DecompressionStream('deflate-raw'). Download names are the leaf of each
// entry name (cut at the last "/" or "\", control characters stripped,
// "file.bin" if empty) with no renumbering of duplicates, and CRC fields are
// never read. Every number below was verified by replicating that reader in
// .scratch/zip-extract-probe/probe.mjs against the fixtures in
// tests/fixtures/examples/zip-extract/ (the probe used the same
// DecompressionStream call in Node), and the traversal/duplicate/empty
// cases were additionally probed there (bare ".." leaf, encrypted flag,
// method 12, wrong CRC, ZIP64 sentinel offset). The 100 MB refusals were not
// replayed live with >100 MiB fixtures; they rest on the processor code and
// are asserted as published text in the first test.
const ROUTE = '/files-tools/zip-extract/';

const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/examples/zip-extract/${name}`, import.meta.url));

// Selecting the archive on the landing stage opens the workspace (the file
// field is the primary field, and this tool does not live-run); wait for the
// run button before clicking.
type UploadFiles = Parameters<Locator['setInputFiles']>[0];

async function runExtract(page: Page, files: UploadFiles) {
  await page.locator('[data-wb-file]').setInputFiles(files);
  await expect(page.locator('[data-wb-run]')).toBeVisible({ timeout: 20_000 });
  await page.locator('[data-wb-run]').click();
}

async function downloadEntry(page: Page, filename: string, nth = 0): Promise<Buffer> {
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true }).nth(nth);
  await expect(link).toBeVisible({ timeout: 20_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

async function outputRows(page: Page): Promise<string[][]> {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent ?? '')),
  );
}

test('zip-extract landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/files-tools\/zip-extract\/$/);
  await expect(page.getByRole('heading', { name: 'Extract ZIP Archive', level: 1 })).toBeVisible();

  for (const id of ['choose-archive', 'worked-example', 'names-and-downloads', 'formats-and-limits']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; there is no example download in the guide.
  const steps = page.locator('.ze-steps');
  await expect(steps).toContainText('Choose a .zip archive');
  await expect(steps).toContainText('Extract ZIP');
  await expect(steps).toContainText('Download each entry separately');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local|never uploaded|not uploaded|leaves your device|stays on (your|this) device/i,
  );

  // The worked example carries the probe-verified rows exactly.
  const guideRows = await page.locator('.ze-example table tbody tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent ?? '')),
  );
  expect(guideRows).toEqual([
    ['docs/readme.txt', 'Store', '58 B', '58 B', 'readme.txt'],
    ['docs/data.csv', 'Deflate', '31 B', '62 B', 'data.csv'],
    ['media/bytes.bin', 'Store', '8 B', '8 B', 'bytes.bin'],
  ]);
  await expect(page.locator('section[aria-labelledby="worked-example"]')).toContainText(
    'Extracted 3 file(s) from worked-example.zip (128 B total).',
  );
  await expect(page.locator('section[aria-labelledby="names-and-downloads"]')).toContainText('../evil.txt');
  await expect(page.locator('section[aria-labelledby="names-and-downloads"]')).toContainText('Download report.txt');
  await expect(page.locator('section[aria-labelledby="formats-and-limits"]')).toContainText('Method 0 Store, method 8 Deflate');
  await expect(page.locator('section[aria-labelledby="formats-and-limits"]')).toContainText('CRC-32 values are never read');

  // Technical detail stays in a closed disclosure, errors quoted verbatim.
  const details = page.locator('.ze-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  const detailsText = (await details.evaluate((el) => el.textContent ?? '')) ?? '';
  expect(detailsText).toContain('Choose a .zip archive to extract.');
  expect(detailsText).toContain('Choose a ZIP archive up to 100 MB.');
  expect(detailsText).toContain('Extracted archive contents exceed the 100 MB browser limit.');
  expect(detailsText).toContain('104,857,600 bytes');
  expect(detailsText).toContain('Not a valid ZIP archive (missing End of Central Directory).');
  expect(detailsText).toContain('Unsupported ZIP compression method');
  expect(detailsText).toContain('This browser does not support native DEFLATE decompression.');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLdText = await page.locator('script[type="application/ld+json"]').textContent();
  if (jsonLdText) {
    const jsonLd = JSON.parse(jsonLdText);
    const graph = jsonLd['@graph'] ?? [jsonLd];
    expect(graph.some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);
  }

  expect(uploads).toEqual([]);
});

test('zip-extract worked example replays through the real controls: nested names in the table, leaf downloads byte-equal, directory entry skipped', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  const fixtureBytes = await readFile(fixture('worked-example.zip'));
  expect(fixtureBytes.length).toBe(519);

  await page.goto(ROUTE);
  await runExtract(page, [fixture('worked-example.zip')]);
  await expect(page.locator('[data-wb-meta]')).toHaveText('Extracted 3 file(s) from worked-example.zip (128 B total).', { timeout: 20_000 });
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  await expect(page.getByRole('link', { name: 'Download docs/' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Download docs/readme.txt' })).toHaveCount(0);

  expect(await outputRows(page)).toEqual([
    ['File', 'Method', 'Compressed', 'Uncompressed'],
    ['docs/readme.txt', 'Store', '58 B', '58 B'],
    ['docs/data.csv', 'Deflate', '31 B', '62 B'],
    ['media/bytes.bin', 'Store', '8 B', '8 B'],
  ]);

  const readme = await downloadEntry(page, 'readme.txt');
  expect(readme.toString('utf8')).toBe('Read me first. Stored entries keep their bytes unchanged.\n');
  const csv = await downloadEntry(page, 'data.csv');
  expect(csv.toString('utf8')).toBe('name,score\nalpha,10\nbeta,20\nalpha,10\nbeta,20\nalpha,10\nbeta,20\n');
  const bin = await downloadEntry(page, 'bytes.bin');
  expect(bin.toString('hex')).toBe('0001027f80feff0a');

  expect(uploads).toEqual([]);
});

test('zip-extract flattens traversal and nested paths to leaf downloads, keeps duplicate leaves unrenumbered, and extracts empty files', async ({ page }) => {
  test.setTimeout(120_000);

  await page.goto(ROUTE);
  await runExtract(page, [fixture('paths.zip')]);
  await expect(page.locator('[data-wb-meta]')).toHaveText('Extracted 5 file(s) from paths.zip (86 B total).', { timeout: 20_000 });
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  // The table keeps the archive names verbatim, including "../" and "\".
  expect(await outputRows(page)).toEqual([
    ['File', 'Method', 'Compressed', 'Uncompressed'],
    ['../evil.txt', 'Store', '31 B', '31 B'],
    ['a/b/report.txt', 'Store', '14 B', '14 B'],
    ['other/report.txt', 'Deflate', '27 B', '25 B'],
    ['win\\notes.txt', 'Store', '16 B', '16 B'],
    ['empty.txt', 'Store', '0 B', '0 B'],
  ]);

  // Download names are leaves only. The traversal entry downloads as
  // evil.txt by the same cut-at-last-separator rule; the browser's own save
  // handling is not asserted here beyond the suggested filename.
  expect((await downloadEntry(page, 'evil.txt')).toString('utf8')).toBe('Traversal name, leaf download.\n');
  expect((await downloadEntry(page, 'notes.txt')).toString('utf8')).toBe('Backslash path.\n');
  expect((await downloadEntry(page, 'empty.txt')).length).toBe(0);

  // Duplicate leaves are not renumbered: two Download report.txt links, in
  // archive order, with their distinct contents.
  await expect(page.getByRole('link', { name: 'Download report.txt', exact: true })).toHaveCount(2);
  expect((await downloadEntry(page, 'report.txt', 0)).toString('utf8')).toBe('First report.\n');
  expect((await downloadEntry(page, 'report.txt', 1)).toString('utf8')).toBe('Second report, deflated.\n');
});

test('zip-extract accepts an empty archive with zero downloads (22-byte end record only)', async ({ page }) => {
  test.setTimeout(60_000);

  await page.goto(ROUTE);
  await runExtract(page, [fixture('empty.zip')]);
  await expect(page.locator('[data-wb-meta]')).toHaveText('Extracted 0 file(s) from empty.zip (0 B total).', { timeout: 20_000 });
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  expect(await outputRows(page)).toEqual([['File', 'Method', 'Compressed', 'Uncompressed']]);
  await expect(page.getByRole('link', { name: /^Download / })).toHaveCount(0);
});

test('zip-extract refuses non-ZIP bytes, and refuses to run with no archive from the app workspace', async ({ page }) => {
  test.setTimeout(60_000);

  // On the landing stage the run button is hidden until an archive is chosen.
  await page.goto(ROUTE);
  await expect(page.locator('[data-wb-run]')).toBeHidden();

  // From the app workspace the run button starts visible, and running with
  // no selection surfaces the processor's own message and no download.
  await page.goto('/app/zip-extract/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-wb-error]')).toHaveText('Choose a .zip archive to extract.');
  await expect(page.getByRole('link', { name: /^Download / })).toHaveCount(0);

  // Plain-text bytes named .zip contain no end-of-central-directory record.
  await page.goto(ROUTE);
  await runExtract(page, [fixture('not-a-zip.zip')]);
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-wb-error]')).toHaveText('Not a valid ZIP archive (missing End of Central Directory).');
  await expect(page.getByRole('link', { name: /^Download / })).toHaveCount(0);
});

test('zip-extract landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for zip-extract stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/zip-extract/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ze-section')).toHaveCount(0);
});
