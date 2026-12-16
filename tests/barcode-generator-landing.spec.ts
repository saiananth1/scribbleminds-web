import { expectCompactLanding, expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Expected downloads were produced by replicating the tool's own hand-table
// encoder (src/tools/suite/calc-suite.ts, barcode-generator branch) in
// .scratch/barcode-generator-probe/probe.mjs. The WIDGET fixture is
// byte-identical to a real browser download of the same text captured by the
// earlier .scratch tool test; the probe asserts that equality when run.
const a12Fixture = fileURLToPath(new URL('./fixtures/examples/barcode-generator/A12.svg', import.meta.url));
const widgetFixture = fileURLToPath(
  new URL('./fixtures/examples/barcode-generator/WIDGET-SKU-8842-X.svg', import.meta.url),
);
const ROUTE = '/utilities-tools/barcode-generator/';

// Bar patterns for the six “A12” symbol values, from the probe decode of the
// generated SVG rects (Start B 104, data 33/17/18, checksum 19, stop 106).
const A12_PATTERNS: Record<number, string> = {
  104: '11010010000',
  33: '10100011000',
  17: '10011100110',
  18: '11001110010',
  19: '11001011100',
  106: '1100011101011',
};

async function generate(page: Page, text: string) {
  // The Barcode text field is the primary (scalar) field, so it is usable on
  // the landing stage without opening the workspace first.
  await page.locator('input[name="input"]').fill(text);
  await page.locator('[data-wb-run]').click();
}

async function download(page: Page, filename: string) {
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 15000 });
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(filename);
  return readFile((await download.path())!);
}

// Rebuild the module string from the SVG bar rects and chunk it into symbols
// (11 modules each, 13 for the stop), then check the checksum arithmetic
// independently: (Start B + Σ data value × position) mod 103.
function decode(svg: string) {
  const [, width, height] = svg.match(/<svg[^>]*width="(\d+)" height="(\d+)"/)!;
  const rects = [...svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" fill="#051C2C" ?\/>/g)].map(
    (r) => ({ x: Number(r[1]), y: Number(r[2]), w: Number(r[3]), h: Number(r[4]) }),
  );
  const modules = (Number(width) - 32) / 2;
  const pattern = Array.from({ length: modules }, () => '0');
  for (const rect of rects) {
    expect(rect).toMatchObject({ y: 14, w: 2, h: 74 });
    pattern[(rect.x - 16) / 2] = '1';
  }
  const moduleString = pattern.join('');
  const chunks: string[] = [];
  for (let pos = 0; pos < moduleString.length;) {
    const take = moduleString.length - pos === 13 ? 13 : 11;
    chunks.push(moduleString.slice(pos, pos + take));
    pos += take;
  }
  return { width: Number(width), height: Number(height), rects, modules, chunks };
}

test('barcode-generator landing presents the compact guide and matches page metadata', async ({ page }) => {
  await expectCompactLanding(page, '/utilities-tools/barcode-generator/');
});

test('barcode-generator replay through the real controls: A12 and WIDGET downloads match the verified fixtures', async ({ page }) => {
  await page.goto(ROUTE);

  await generate(page, 'A12');
  await expect(page.locator('[data-wb-meta]')).toHaveText('Code 128B (A12)');
  await expect(page.locator('[data-wb-output] pre')).toContainText('<svg');
  const a12 = await download(page, 'barcode-generator-A12.svg');
  expect(a12.equals(await readFile(a12Fixture))).toBe(true);

  const parsed = decode(a12.toString('utf8'));
  expect(parsed).toMatchObject({ width: 168, height: 114, modules: 68 });
  expect(parsed.rects).toHaveLength(34);
  expect(parsed.rects[0]?.x).toBe(16);
  expect(parsed.chunks).toEqual([104, 33, 17, 18, 19, 106].map((value) => A12_PATTERNS[value]));
  // Independent checksum arithmetic over the decoded data values:
  expect((104 + 33 * 1 + 17 * 2 + 18 * 3) % 103).toBe(19);
  expect(parsed.chunks[4]).toBe(A12_PATTERNS[19]);

  await generate(page, 'WIDGET-SKU-8842-X');
  await expect(page.locator('[data-wb-meta]')).toHaveText('Code 128B (WIDGET-SKU-8842-X)');
  const widget = await download(page, 'barcode-generator-WIDGET-SKU-8842-X.svg');
  expect(widget.equals(await readFile(widgetFixture))).toBe(true);
  const widgetSvg = widget.toString('utf8');
  const widgetParsed = decode(widgetSvg);
  expect(widgetParsed).toMatchObject({ width: 476, height: 114, modules: 222 });
  expect(widgetParsed.rects).toHaveLength(114);
  expect(widgetParsed.rects[0]?.x).toBe(16);
  expect(widgetSvg).toContain('>WIDGET-SKU-8842-X</text>');

  // Filename sanitisation claimed in the guide: a space run becomes one underscore.
  await generate(page, 'HELLO WORLD');
  await expect(page.locator('[data-wb-meta]')).toHaveText('Code 128B (HELLO WORLD)');
  await expect(page.getByRole('link', { name: 'Download barcode-generator-HELLO_WORLD.svg', exact: true })).toBeVisible();
});

test('barcode-generator refusals follow the code: whitespace-only and non-ASCII stop, an empty field encodes the default', async ({ page }) => {
  await page.goto(ROUTE);
  await generate(page, '   ');
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText('Enter text or digits to encode.');
  await expect(page.getByRole('link', { name: /Download .*\.svg/ })).toHaveCount(0);

  await page.goto(ROUTE);
  await generate(page, 'café');
  await expect(page.locator('[data-wb-error]')).toHaveText('Code 128B supports printable ASCII characters (32-127).');
  await expect(page.getByRole('link', { name: /Download .*\.svg/ })).toHaveCount(0);

  await page.goto(ROUTE);
  await generate(page, '');
  await expect(page.locator('[data-wb-meta]')).toHaveText('Code 128B (SCRIBBLEMINDS-2026)');
  await expect(page.getByRole('link', { name: 'Download barcode-generator-SCRIBBLEMINDS-2026.svg', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('barcode-generator landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for barcode-generator stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/barcode-generator/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.bc-section')).toHaveCount(0);
});
