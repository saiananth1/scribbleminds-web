import { expectPublicGuide } from './public-guide';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/files-suite.ts, zip-create branch) sanitises
// entry names to their leaf, renumbers duplicates in selection order, and
// passes every file's raw bytes to createZipArchive (src/tools/zip.ts),
// which stores entries uncompressed (method 0) with CRC-32 and version-20
// headers under one build-time DOS timestamp. Every number below was
// verified by replicating that writer exactly in
// .scratch/zip-create-probe/probe.mjs against the fixtures in
// tests/fixtures/examples/zip-create/ (probe clock fixed; a live run
// differs only in the timestamp bytes). The 100 MB total refusal itself is
// not replayed live: it would need a >100 MiB fixture allocation, so it is
// asserted as published text in the first test and rests on the processor
// code (`total > MAX_BYTES` over the summed selection).
const ROUTE = '/files-tools/zip-create/';

const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/examples/zip-create/${name}`, import.meta.url));

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let value = 0; value < 256; value += 1) {
    let entry = value;
    for (let bit = 0; bit < 8; bit += 1) {
      entry = entry & 1 ? 0xedb88320 ^ (entry >>> 1) : entry >>> 1;
    }
    table[value] = entry >>> 0;
  }
  return table;
})();

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

interface ParsedEntry {
  name: string;
  nameBytes: number;
  method: number;
  versionNeeded: number;
  flags: number;
  crc: number;
  compressedSize: number;
  uncompressedSize: number;
  localOffset: number;
  time: number;
  day: number;
  stored: Buffer;
}

interface ParsedZip {
  entries: ParsedEntry[];
  contents: Buffer[];
  centralOffset: number;
  centralSize: number;
  totalEntries: number;
  commentLength: number;
  eocdOffset: number;
}

function parseZip(buf: Buffer): ParsedZip {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const decoder = new TextDecoder();
  const locals: ParsedEntry[] = [];
  let ptr = 0;
  while (ptr + 30 <= buf.length && view.getUint32(ptr, true) === 0x04034b50) {
    const nameLen = view.getUint16(ptr + 26, true);
    const extraLen = view.getUint16(ptr + 28, true);
    const compressedSize = view.getUint32(ptr + 18, true);
    const dataStart = ptr + 30 + nameLen + extraLen;
    locals.push({
      name: decoder.decode(buf.subarray(ptr + 30, ptr + 30 + nameLen)),
      nameBytes: nameLen,
      method: view.getUint16(ptr + 8, true),
      versionNeeded: view.getUint16(ptr + 4, true),
      flags: view.getUint16(ptr + 6, true),
      crc: view.getUint32(ptr + 14, true),
      compressedSize,
      uncompressedSize: view.getUint32(ptr + 22, true),
      localOffset: ptr,
      time: view.getUint16(ptr + 10, true),
      day: view.getUint16(ptr + 12, true),
      stored: buf.subarray(dataStart, dataStart + compressedSize),
    });
    ptr = dataStart + compressedSize;
  }

  // End record is the final 22 bytes here (archive comment length 0, asserted below).
  const eocdOffset = buf.length - 22;
  expect(view.getUint32(eocdOffset, true)).toBe(0x06054b50);
  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const centralSize = view.getUint32(eocdOffset + 12, true);
  const centralOffset = view.getUint32(eocdOffset + 16, true);
  const commentLength = view.getUint16(eocdOffset + 20, true);

  let cptr = centralOffset;
  for (let i = 0; i < totalEntries; i += 1) {
    expect(view.getUint32(cptr, true)).toBe(0x02014b50);
    const nameLen = view.getUint16(cptr + 28, true);
    const name = decoder.decode(buf.subarray(cptr + 46, cptr + 46 + nameLen));
    const local = locals[i];
    expect(local, `local entry ${i}`).toBeTruthy();
    expect(name).toBe(local.name);
    expect(view.getUint16(cptr + 4, true)).toBe(20); // version made by
    expect(view.getUint16(cptr + 6, true)).toBe(20); // version needed
    expect(view.getUint16(cptr + 8, true)).toBe(local.flags);
    expect(view.getUint16(cptr + 10, true)).toBe(local.method);
    expect(view.getUint16(cptr + 12, true)).toBe(local.time);
    expect(view.getUint16(cptr + 14, true)).toBe(local.day);
    expect(view.getUint32(cptr + 16, true)).toBe(local.crc);
    expect(view.getUint32(cptr + 20, true)).toBe(local.compressedSize);
    expect(view.getUint32(cptr + 24, true)).toBe(local.uncompressedSize);
    expect(view.getUint16(cptr + 30, true)).toBe(0); // extra length
    expect(view.getUint16(cptr + 32, true)).toBe(0); // comment length
    expect(view.getUint32(cptr + 42, true)).toBe(local.localOffset);
    cptr += 46 + nameLen;
  }
  expect(cptr).toBe(eocdOffset);
  expect(centralOffset + centralSize).toBe(eocdOffset);

  const contents = locals.map((entry) =>
    entry.method === 0 ? Buffer.from(entry.stored) : inflateRawSync(entry.stored),
  );
  return { entries: locals, contents, centralOffset, centralSize, totalEntries, commentLength, eocdOffset };
}

function expectStoredEntries(parsed: ParsedZip, expectedContents: Buffer[]) {
  expect(parsed.entries.map((e) => e.method)).toEqual(expectedContents.map(() => 0));
  expect(parsed.entries.map((e) => e.compressedSize)).toEqual(expectedContents.map((b) => b.length));
  expect(parsed.entries.map((e) => e.uncompressedSize)).toEqual(expectedContents.map((b) => b.length));
  parsed.entries.forEach((entry, i) => {
    expect(entry.versionNeeded).toBe(20);
    expect(entry.flags).toBe(0x0800);
    expect(entry.crc).toBe(crc32(expectedContents[i]));
    // One build-time timestamp shared by every entry.
    expect(entry.time).toBe(parsed.entries[0].time);
    expect(entry.day).toBe(parsed.entries[0].day);
  });
  for (let i = 0; i < expectedContents.length; i += 1) {
    expect(parsed.contents[i].equals(expectedContents[i]), `entry ${i} contents byte-equal`).toBe(true);
  }
}

// Selecting files on the landing stage opens the workspace (the file field
// is the primary field, and this tool does not live-run); wait for the run
// button before clicking.
type UploadFiles = Parameters<Locator['setInputFiles']>[0];

async function runZip(page: Page, files: UploadFiles) {
  await page.locator('[data-wb-file]').setInputFiles(files);
  await expect(page.locator('[data-wb-run]')).toBeVisible({ timeout: 20_000 });
  await page.locator('[data-wb-run]').click();
}

async function downloadZip(page: Page, filename: string): Promise<Buffer> {
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 20_000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

test('zip-create landing presents the guide without example downloads or trust phrases and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/files-tools\/zip-create\/$/);
  await expect(page.getByRole('heading', { name: 'Create ZIP Archive', level: 1 })).toBeVisible();

  for (const id of ['bundle-files', 'worked-example', 'how-archive-is-built', 'names-and-duplicates', 'limits-and-edge-cases']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();

  // Steps quote the real controls; there is no example download in the guide.
  const steps = page.locator('.zc-steps');
  await expect(steps).toContainText('Choose files to bundle');
  await expect(steps).toContainText('Archive filename (without .zip)');
  await expect(steps).toContainText('Create ZIP');
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|stays intact|no uploads? required|zero uploads|100% local|never uploaded|not uploaded|leaves your device|stays on (your|this) device/i,
  );

  // The worked example carries the probe-verified entry table exactly.
  const guideRows = await page.locator('.zc-example table tbody tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent ?? '')),
  );
  expect(guideRows).toEqual([
    ['notes.txt', '36 B', 'Store (method 0)', '0xc989e142'],
    ['data.csv', '26 B', 'Store (method 0)', '0x86de69c8'],
    ['bytes.bin', '8 B', 'Store (method 0)', '0xd4edfe45'],
  ]);
  await expect(page.locator('section[aria-labelledby="worked-example"]')).toContainText('Bundled 3 file(s) (372 B).');
  await expect(page.locator('section[aria-labelledby="how-archive-is-built"]')).toContainText('Method 0 for every entry');
  await expect(page.locator('section[aria-labelledby="names-and-duplicates"]')).toContainText('notes-2.txt');
  await expect(page.locator('section[aria-labelledby="names-and-duplicates"]')).toContainText('archive.tar-2.gz');

  // Technical detail stays in a closed disclosure, errors quoted verbatim.
  const details = page.locator('.zc-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  const detailsText = (await details.evaluate((el) => el.textContent ?? '')) ?? '';
  expect(detailsText).toContain('Choose one or more files to package into a ZIP archive.');
  expect(detailsText).toContain('Total selected file size exceeds 100 MB.');
  expect(detailsText).toContain('104,857,600 bytes');
  expect(detailsText).toContain('no ZIP64 records are written');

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

test('zip-create worked example replays through the real controls: stored entries byte-equal, verified structure, custom archive name', async ({ page }) => {
  test.setTimeout(120_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  const inputs = [await readFile(fixture('notes.txt')), await readFile(fixture('data.csv')), await readFile(fixture('bytes.bin'))];
  expect(inputs.map((b) => b.length)).toEqual([36, 26, 8]);

  // Default archive name: the field starts as "archive".
  await page.goto(ROUTE);
  await runZip(page, [fixture('notes.txt'), fixture('data.csv'), fixture('bytes.bin')]);
  await expect(page.locator('[data-wb-meta]')).toHaveText('Bundled 3 file(s) (372 B).', { timeout: 20_000 });
  await expect(page.locator('[data-wb-error]')).toBeHidden();
  const zip = await downloadZip(page, 'archive.zip');
  expect(zip.length).toBe(372);

  const parsed = parseZip(zip);
  expect(parsed.entries.map((e) => e.name)).toEqual(['notes.txt', 'data.csv', 'bytes.bin']);
  expect(parsed.entries.map((e) => e.nameBytes)).toEqual([9, 8, 9]);
  expect(parsed.entries.map((e) => e.localOffset)).toEqual([0, 75, 139]);
  expect(parsed.entries.map((e) => e.crc)).toEqual([0xc989e142, 0x86de69c8, 0xd4edfe45]);
  expect(parsed.centralOffset).toBe(186);
  expect(parsed.centralSize).toBe(164);
  expect(parsed.eocdOffset).toBe(350);
  expect(parsed.totalEntries).toBe(3);
  expect(parsed.commentLength).toBe(0);
  expectStoredEntries(parsed, inputs);
  // bytes.bin's non-text bytes survive verbatim in the stored entry.
  expect(parsed.contents[2].toString('hex')).toBe('0001027f80feff0a');

  // A trailing ".zip" typed into the archive-name field is stripped once and
  // re-added, so "bundle.zip" still downloads as bundle.zip, with the same
  // archive bytes apart from the timestamp fields.
  await page.goto(ROUTE);
  await page.locator('[data-wb-file]').setInputFiles([fixture('notes.txt'), fixture('data.csv'), fixture('bytes.bin')]);
  await expect(page.locator('[data-wb-run]')).toBeVisible({ timeout: 20_000 });
  await page.locator('input[name="archiveName"]').fill('bundle.zip');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-meta]')).toHaveText('Bundled 3 file(s) (372 B).', { timeout: 20_000 });
  const renamed = await downloadZip(page, 'bundle.zip');
  expect(renamed.length).toBe(372);
  const reparsed = parseZip(renamed);
  expect(reparsed.entries.map((e) => e.name)).toEqual(['notes.txt', 'data.csv', 'bytes.bin']);
  expectStoredEntries(reparsed, inputs);

  expect(uploads).toEqual([]);
});

test('zip-create renumbers duplicates, keeps unicode names as UTF-8, flattens paths, and stores empty files', async ({ page }) => {
  test.setTimeout(120_000);

  // Duplicates in selection order: first keeps the name, later entries gain
  // -2 before the extension. "résumé.txt" is 12 UTF-8 bytes for 10 characters.
  const first = Buffer.from('first\n');
  const second = Buffer.from('second\n');
  const cv = Buffer.from('cv\n');
  await page.goto(ROUTE);
  await runZip(page, [
    { name: 'notes.txt', mimeType: 'text/plain', buffer: first },
    { name: 'notes.txt', mimeType: 'text/plain', buffer: second },
    { name: 'résumé.txt', mimeType: 'text/plain', buffer: cv },
    { name: 'résumé.txt', mimeType: 'text/plain', buffer: cv },
  ]);
  await expect(page.locator('[data-wb-meta]')).toHaveText('Bundled 4 file(s) (437 B).', { timeout: 20_000 });
  const dup = parseZip(await downloadZip(page, 'archive.zip'));
  expect(dup.entries.map((e) => e.name)).toEqual(['notes.txt', 'notes-2.txt', 'résumé.txt', 'résumé-2.txt']);
  expect(dup.entries.map((e) => e.nameBytes)).toEqual([9, 11, 12, 14]);
  expectStoredEntries(dup, [first, second, cv, cv]);

  // A path-like synthetic name is flattened to its leaf by the processor,
  // and a zero-byte file is stored as a zero-size entry with CRC 0. (Empty
  // and control-character names are processor-level fallbacks a file picker
  // cannot supply; those were verified in the probe only.)
  const flat = Buffer.from('flat\n');
  await page.goto(ROUTE);
  await runZip(page, [
    { name: 'folder/notes.txt', mimeType: 'text/plain', buffer: flat },
    { name: 'empty.txt', mimeType: 'text/plain', buffer: Buffer.alloc(0) },
  ]);
  await expect(page.locator('[data-wb-meta]')).toHaveText('Bundled 2 file(s) (215 B).', { timeout: 20_000 });
  const flatZip = parseZip(await downloadZip(page, 'archive.zip'));
  expect(flatZip.entries.map((e) => e.name)).toEqual(['notes.txt', 'empty.txt']);
  expect(flatZip.entries[1]).toMatchObject({ method: 0, compressedSize: 0, uncompressedSize: 0, crc: 0 });
  expectStoredEntries(flatZip, [flat, Buffer.alloc(0)]);
});

test('zip-create refuses to run with no files (landing run button unreachable before selection; app workspace shows the message)', async ({ page }) => {
  test.setTimeout(60_000);

  // On the landing stage for a file tool the run button is hidden until
  // files are chosen and the workspace opens, so the no-files branch cannot
  // be reached from the landing page itself.
  await page.goto(ROUTE);
  await expect(page.locator('[data-wb-run]')).toBeHidden();

  // From the app workspace the run button starts visible, and running with
  // no selection surfaces the processor's own message and no download.
  await page.goto('/app/zip-create/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-wb-error]')).toHaveText('Choose one or more files to package into a ZIP archive.');
  await expect(page.getByRole('link', { name: /Download .*\.zip/ })).toHaveCount(0);
});

test('zip-create landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for zip-create stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/zip-create/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.zc-section')).toHaveCount(0);
});
