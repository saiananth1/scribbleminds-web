import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';

// The processor (src/tools/suite/files-suite.ts, file-compare branch) hashes
// both files in full with SHA-256, requires hash + size equality for
// "identical", otherwise scans byte by byte for the first difference (or
// reports the shorter length when one file is a prefix of the other). Every
// expected meta/row below was verified by replicating that logic verbatim in
// .scratch/file-compare-probe/probe.mjs against the fixtures in
// tests/fixtures/examples/file-compare/.
const ROUTE = '/files-tools/file-compare/';

const fixture = (name: string) => fileURLToPath(new URL(`./fixtures/examples/file-compare/${name}`, import.meta.url));

const differRows = [
  ['Attribute', 'differ-a.txt', 'differ-b.txt'],
  ['Size', '67 B (67 B)', '67 B (67 B)'],
  [
    'SHA-256',
    '0e7fdbdce837754284dc1438eb4cc6c0b9ff3d884b49625610ed525f534be63b',
    '91ba56dcdb05b92e417fde8ce406667a718c9623e51bed59cba86d3631916081',
  ],
  ['Result', 'First byte diff at offset 44', ''],
];

const identicalRows = [
  ['Attribute', 'copy-one.txt', 'copy-two.txt'],
  ['Size', '41 B (41 B)', '41 B (41 B)'],
  [
    'SHA-256',
    'fa72f4a2b0de3339a3b4a44951387a413f459297d4889b0555d0ab275208b61d',
    'fa72f4a2b0de3339a3b4a44951387a413f459297d4889b0555d0ab275208b61d',
  ],
  ['Result', 'Identical', ''],
];

const trailingRows = [
  ['Attribute', 'trailing-a.txt', 'trailing-b.txt'],
  ['Size', '11 B (11 B)', '10 B (10 B)'],
  [
    'SHA-256',
    'e49c81e2d2f84e259d40e2fb8192f3bcd198b355184845d76d8f58807d0d78ee',
    'bbfb79e82216bd2db1ad2c507d44ddf80aeb12f64f9562056afe93aad43154d9',
  ],
  ['Result', 'Length differs at byte 10', ''],
];

const crlfRows = [
  ['Attribute', 'crlf-a.txt', 'crlf-b.txt'],
  ['Size', '13 B (13 B)', '11 B (11 B)'],
  [
    'SHA-256',
    '98ab4d3aeab1e120560e942e2df6a0db1147bf94bafcf1590000ffb3c2b6fc80',
    'e49c81e2d2f84e259d40e2fb8192f3bcd198b355184845d76d8f58807d0d78ee',
  ],
  ['Result', 'First byte diff at offset 5', ''],
];

const EMPTY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

const emptyRows = [
  ['Attribute', 'empty-a.txt', 'empty-b.txt'],
  ['Size', '0 B (0 B)', '0 B (0 B)'],
  ['SHA-256', EMPTY_SHA256, EMPTY_SHA256],
  ['Result', 'Identical', ''],
];

const emptyVsNonemptyRows = [
  ['Attribute', 'empty-a.txt', 'nonempty.txt'],
  ['Size', '0 B (0 B)', '6 B (6 B)'],
  ['SHA-256', EMPTY_SHA256, 'b6a98d9ce9a2d9149288fa3df42d377c3e42737afdcdaf714e33c0a100b51060'],
  ['Result', 'Length differs at byte 0', ''],
];

async function readOutputRows(page: Page): Promise<string[][]> {
  return page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.map((tr) => [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent ?? '')),
  );
}

// Selecting files on the landing stage opens the workspace (the file field is
// the primary field); the run button only becomes visible there. Wait for it
// before clicking so the click lands in the workspace stage.
async function runCompare(page: Page, files: string[]) {
  await page.locator('[data-wb-file]').setInputFiles(files);
  await expect(page.locator('[data-wb-run]')).toBeVisible({ timeout: 20_000 });
  await page.locator('[data-wb-run]').click();
}

async function expectCompareResult(page: Page, meta: string, rows: string[][]) {
  await expect(page.locator('[data-wb-meta]')).toHaveText(meta, { timeout: 20_000 });
  await expect.poll(() => readOutputRows(page), { timeout: 20_000 }).toEqual(rows);
  await expect(page.locator('[data-wb-error]')).toBeHidden();
}

test('file-compare landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/files-tools/file-compare/');
});

test('file-compare worked examples replay through the real controls with exact meta and rows', async ({ page }) => {
  test.setTimeout(180_000);
  const uploads: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  // One changed digit: same size, different hashes, first differing byte at
  // the 0-based offset of "3" vs "4" in "replicas: 3".
  await page.goto(ROUTE);
  await runCompare(page, [fixture('differ-a.txt'), fixture('differ-b.txt')]);
  await expectCompareResult(page, 'Files differ.', differRows);

  // Identical bytes under different names: names are headings only.
  await page.goto(ROUTE);
  await runCompare(page, [fixture('copy-one.txt'), fixture('copy-two.txt')]);
  await expectCompareResult(page, 'Files are byte-for-byte identical.', identicalRows);

  // Trailing LF only: the shorter file is a prefix, so the Result row names
  // its length instead of a differing byte.
  await page.goto(ROUTE);
  await runCompare(page, [fixture('trailing-a.txt'), fixture('trailing-b.txt')]);
  await expectCompareResult(page, 'Files differ.', trailingRows);

  // CRLF against LF: no line-ending normalising — the CR is the first
  // differing byte at offset 5.
  await page.goto(ROUTE);
  await runCompare(page, [fixture('crlf-a.txt'), fixture('crlf-b.txt')]);
  await expectCompareResult(page, 'Files differ.', crlfRows);

  // Two empty files are identical (SHA-256 of empty input in both columns).
  await page.goto(ROUTE);
  await runCompare(page, [fixture('empty-a.txt'), fixture('empty-b.txt')]);
  await expectCompareResult(page, 'Files are byte-for-byte identical.', emptyRows);

  // Empty against non-empty: length differs at byte 0.
  await page.goto(ROUTE);
  await runCompare(page, [fixture('empty-a.txt'), fixture('nonempty.txt')]);
  await expectCompareResult(page, 'Files differ.', emptyVsNonemptyRows);

  expect(uploads).toEqual([]);
});

test('file-compare refuses fewer than two files and ignores any file beyond the first two', async ({ page }) => {
  test.setTimeout(120_000);

  // One file on the landing page: selecting it opens the workspace, and the
  // run is refused with the processor's own message and no result table.
  await page.goto(ROUTE);
  await runCompare(page, [fixture('differ-a.txt')]);
  await expect(page.locator('[data-wb-error]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-wb-error]')).toHaveText('Select two files to compare.');
  await expect(page.locator('[data-wb-output] table')).toHaveCount(0);

  // No files at all, from the app workspace where the run button starts out
  // visible: same refusal.
  await page.goto('/app/file-compare/');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText('Select two files to compare.');
  await expect(page.locator('[data-wb-output] table')).toHaveCount(0);

  // A third selected file is not compared: the first two (identical) files
  // decide the verdict and name the columns.
  await page.goto(ROUTE);
  await runCompare(page, [fixture('copy-one.txt'), fixture('copy-two.txt'), fixture('differ-a.txt')]);
  await expectCompareResult(page, 'Files are byte-for-byte identical.', identicalRows);
});

test('file-compare landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for file-compare stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/file-compare/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.fc-section')).toHaveCount(0);
});
