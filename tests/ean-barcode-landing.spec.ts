import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Expected downloads were produced by replicating the tool's own hand-table
// encoder (src/tools/suite/calc-suite.ts, ean-barcode branch) in
// .scratch/ean-barcode-probe/probe.mjs, which also decoded the generated
// rects independently (chunk, parity-decode, mod-10 recompute) and asserted
// the round-trip for both numbers below.
const exampleFixture = fileURLToPath(
  new URL('./fixtures/examples/ean-barcode/5901234123457.svg', import.meta.url),
);
const defaultFixture = fileURLToPath(
  new URL('./fixtures/examples/ean-barcode/4006381333931.svg', import.meta.url),
);
const ROUTE = '/utilities-tools/ean-barcode/';

// Digit pattern tables as coded in calc-suite.ts, used here only to decode.
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
const EAN_PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

async function generate(page: Page, text: string) {
  // The digits field is the primary (scalar) field, so it is usable on the
  // landing stage without opening the workspace first.
  await page.locator('input[name="input"]').fill(text);
  await page.locator('[data-wb-run]').click();
}

async function download(page: Page, filename: string) {
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 15000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(dl.suggestedFilename()).toBe(filename);
  return readFile((await dl.path())!);
}

// Rebuild the 95-module string from the SVG bar rects, then decode it
// independently: 101 | six 7-module L/G patterns | 01010 | six 7-module R
// patterns | 101. The first digit comes from the L/G parity sequence, and
// the mod-10 check digit is recomputed over the decoded first 12 digits.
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
  expect(modules).toBe(95);
  expect(moduleString.slice(0, 3)).toBe('101');
  expect(moduleString.slice(45, 50)).toBe('01010');
  expect(moduleString.slice(92)).toBe('101');

  let paritySeq = '';
  let leftDigits = '';
  const leftChunks: string[] = [];
  for (let k = 0; k < 6; k++) {
    const chunk = moduleString.slice(3 + k * 7, 3 + (k + 1) * 7);
    leftChunks.push(chunk);
    const inL = L.indexOf(chunk);
    const inG = G.indexOf(chunk);
    expect(inL >= 0 !== inG >= 0).toBe(true);
    paritySeq += inL >= 0 ? 'L' : 'G';
    leftDigits += String(inL >= 0 ? inL : inG);
  }
  const firstDigit = EAN_PARITY.indexOf(paritySeq);
  expect(firstDigit).toBeGreaterThanOrEqual(0);

  let rightDigits = '';
  const rightChunks: string[] = [];
  for (let k = 0; k < 6; k++) {
    const chunk = moduleString.slice(50 + k * 7, 50 + (k + 1) * 7);
    rightChunks.push(chunk);
    const inR = R.indexOf(chunk);
    expect(inR).toBeGreaterThanOrEqual(0);
    rightDigits += String(inR);
  }
  const decoded = `${firstDigit}${leftDigits}${rightDigits}`;

  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(decoded[i]) * (i % 2 === 0 ? 1 : 3);
  const recomputedCheck = (10 - (sum % 10)) % 10;
  expect(recomputedCheck).toBe(Number(decoded[12]));

  return { width: Number(width), height: Number(height), rects, modules, moduleString, leftChunks, rightChunks, paritySeq, decoded };
}

test('ean-barcode landing presents the guide without sample files and preserves page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(`${request.method()} ${request.url()}`);
  });

  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(ROUTE);
  await expectPublicGuide(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/utilities-tools\/ean-barcode\/$/);
  await expect(page.getByRole('heading', { name: 'EAN-13 Retail Barcode SVG Generator', level: 1 })).toBeVisible();

  for (const id of ['make-an-ean-13', 'worked-example', 'how-encoding-works', 'limits-and-errors']) {
    await expect(page.locator(`#${id}`)).toHaveAttribute('tabindex', '-1');
  }
  await expect(page.locator('.tool-guide-return')).toBeVisible();
  await expect(page.locator('.tool-marketing-stack a[href^="/examples/"], .tool-marketing-stack [download]')).toHaveCount(0);
  await expect(page.locator('.tool-marketing-stack')).not.toContainText(
    /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i,
  );

  const steps = page.locator('.ean-steps');
  await expect(steps).toContainText('First 12 digits (check digit auto-computed)');
  await expect(steps).toContainText('13 characters');
  await expect(steps).toContainText('Generate EAN-13');
  await expect(steps).toContainText('SVG is the only download format');
  await expect(steps).toContainText('EAN-BARCODE (5901234123457)');

  const worked = page.locator('section[aria-labelledby="worked-example"]');
  await expect(worked).toContainText('5×1 + 9×3 + 0×1');
  await expect(worked).toContainText('83 mod 10 = 3');
  await expect(worked).toContainText('(10 − 3) mod 10 = 7');
  await expect(worked).toContainText('5901234123457');
  await expect(worked).toContainText('95 modules');
  await expect(worked).toContainText('222');
  await expect(worked).toContainText('4006381333931');
  await expect(worked).toContainText('89 mod 10 = 9');

  const encoding = page.locator('section[aria-labelledby="how-encoding-works"]');
  await expect(encoding).toContainText('LGGLLG');
  await expect(encoding).toContainText('01010');
  await expect(encoding).toContainText('x = 111');

  const limits = page.locator('section[aria-labelledby="limits-and-errors"]');
  await expect(limits).toContainText('Enter at least 12 digits.');
  await expect(limits).toContainText('5901234123459');
  await expect(limits).toContainText('400638133393');
  await expect(limits).toContainText('16-unit blank margin');
  await expect(limits).toContainText('eight 2-unit modules');

  const details = page.locator('.ean-technical');
  await expect(details).toHaveCount(1);
  expect(await details.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);
  await expect(details).toContainText('LLLLLL');
  await expect(details).toContainText('0001011');
  await expect(details).toContainText('check digit 0 rather than 10');

  // No FAQ marketing content exists for this tool: no visible FAQs, no FAQPage node.
  await expect(page.locator('.faq-item')).toHaveCount(0);
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  expect(jsonLd['@graph'].some((node: { '@type': string }) => node['@type'] === 'FAQPage')).toBe(false);

  expect(uploads).toEqual([]);
});

test('ean-barcode replay through the real controls: downloads match the verified fixtures and decode back', async ({ page }) => {
  await page.goto(ROUTE);

  await generate(page, '590123412345');
  await expect(page.locator('[data-wb-meta]')).toHaveText('EAN-BARCODE (5901234123457)');
  await expect(page.locator('[data-wb-output] pre')).toContainText('<svg');
  const example = await download(page, 'ean-barcode-5901234123457.svg');
  expect(example.equals(await readFile(exampleFixture))).toBe(true);

  const parsed = decode(example.toString('utf8'));
  expect(parsed).toMatchObject({ width: 222, height: 114, modules: 95, paritySeq: 'LGGLLG', decoded: '5901234123457' });
  expect(parsed.rects).toHaveLength(49);
  expect(parsed.rects[0]?.x).toBe(16);
  expect(parsed.leftChunks).toEqual(['0001011', '0100111', '0110011', '0010011', '0111101', '0011101']);
  expect(parsed.rightChunks).toEqual(['1100110', '1101100', '1000010', '1011100', '1001110', '1000100']);
  // Independent checksum arithmetic over the decoded digits:
  expect((10 - ((5 * 1 + 9 * 3 + 0 * 1 + 1 * 3 + 2 * 1 + 3 * 3 + 4 * 1 + 1 * 3 + 2 * 1 + 3 * 3 + 4 * 1 + 5 * 3) % 10)) % 10).toBe(7);
  expect(example.toString('utf8')).toContain('>5901234123457</text>');

  await generate(page, '400638133393');
  await expect(page.locator('[data-wb-meta]')).toHaveText('EAN-BARCODE (4006381333931)');
  const def = await download(page, 'ean-barcode-4006381333931.svg');
  expect(def.equals(await readFile(defaultFixture))).toBe(true);
  const defParsed = decode(def.toString('utf8'));
  expect(defParsed).toMatchObject({ width: 222, height: 114, modules: 95, paritySeq: 'LGLLGG', decoded: '4006381333931' });
  expect(defParsed.rects).toHaveLength(45);
  expect(defParsed.rects[0]?.x).toBe(16);

  // A supplied 13th digit is not validated: the tool keeps the first 12
  // digits and recomputes, so a wrong final digit changes nothing.
  await generate(page, '5901234123459');
  await expect(page.locator('[data-wb-meta]')).toHaveText('EAN-BARCODE (5901234123457)');
  await expect(page.getByRole('link', { name: 'Download ean-barcode-5901234123457.svg', exact: true })).toBeVisible();
});

test('ean-barcode refusals follow the code: fewer than 12 digits stops, an empty field encodes the default', async ({ page }) => {
  await page.goto(ROUTE);
  await generate(page, '5901234');
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText('Enter at least 12 digits.');
  await expect(page.getByRole('link', { name: /Download .*\.svg/ })).toHaveCount(0);

  await page.goto(ROUTE);
  await generate(page, 'abcdefghijkl');
  await expect(page.locator('[data-wb-error]')).toHaveText('Enter at least 12 digits.');
  await expect(page.getByRole('link', { name: /Download .*\.svg/ })).toHaveCount(0);

  await page.goto(ROUTE);
  await generate(page, '   ');
  await expect(page.locator('[data-wb-error]')).toHaveText('Enter at least 12 digits.');
  await expect(page.getByRole('link', { name: /Download .*\.svg/ })).toHaveCount(0);

  await page.goto(ROUTE);
  await generate(page, '');
  await expect(page.locator('[data-wb-meta]')).toHaveText('EAN-BARCODE (4006381333931)');
  await expect(page.getByRole('link', { name: 'Download ean-barcode-4006381333931.svg', exact: true })).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('ean-barcode landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for ean-barcode stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/ean-barcode/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.ean-section')).toHaveCount(0);
});
