import { expectPublicGuide } from './public-guide';
import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const ROUTE = '/utilities-tools/qr/';
const SHORT_PAYLOAD = 'https://example.com/menu';
const LONG_PAYLOAD = 'https://scribbleminds.example.com/summer-menu-2026';
const MARKET_PAYLOAD = 'Weekend market stall 4 by the main gate, maps at the info desk!';
const EMPTY_ERROR = 'Enter text or a URL for the QR code.';
const TOO_LONG_ERROR =
  'Text is too long for a local QR code (max 180 bytes at ECC medium). Shorten it or split it across codes.';

async function download(page: Page, filename: string) {
  const link = page.getByRole('link', { name: `Download ${filename}`, exact: true });
  await expect(link).toBeVisible({ timeout: 15000 });
  const [dl] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(dl.suggestedFilename()).toBe(filename);
  return readFile((await dl.path())!);
}

test('qr landing presents the bespoke generator guide and matches page metadata', async ({ page }) => {
  const uploads: string[] = [];
  page.on('request', request => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(request.url());
  });
  await page.setViewportSize({ width: 320, height: 640 });
  const response = await page.goto(ROUTE);
  expect(response?.status()).toBe(200);
  await expectPublicGuide(page);

  const guide = page.locator('.tool-marketing-stack');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('QR Code Generator');
  await expect(guide.locator('.sub-lead')).toContainText('Input text');

  const steps = guide.locator('.landing-howto ol > li');
  expect(await steps.count()).toBe(3);
  await expect(guide.locator('.landing-howto h2')).toContainText('Make a QR code from a link or message');
  await expect(guide.locator('.workspace-shot img')).toHaveAttribute('src', '/tool-previews/qr.webp');

  await expect(guide.locator('#qr-gallery-title')).toBeVisible();
  await expect(guide.locator('.qr-gallery li')).toHaveCount(3);
  await expect(guide.locator('.qr-gallery')).toContainText('24 bytes');
  await expect(guide.locator('.qr-gallery')).toContainText('50 bytes');
  await expect(guide.locator('.qr-gallery')).toContainText('63 bytes');

  await expect(guide.locator('#qr-anatomy-title')).toBeVisible();
  await expect(guide.locator('.qr-anatomy li')).toHaveCount(3);
  await expect(guide.locator('.qr-anatomy')).toContainText('Quick QR (25×25, version 2)');

  await expect(guide.locator('#qr-budget-title')).toBeVisible();
  await expect(guide.locator('.qr-budget')).toContainText('180');
  await expect(guide.locator('#qr-decisions')).toBeVisible();

  await expect(guide.locator('.landing-related a')).toHaveCount(3);
  await expect(guide.locator('.landing-guides a')).toHaveCount(2);
  await expect(guide.locator('.landing-strengths li')).toHaveCount(3);
  await expect(guide.locator('.faq-item')).toHaveCount(3);
  await expect(guide.locator('a[download], details:not(.faq-item)')).toHaveCount(0);

  const copy = await guide.innerText();
  expect(copy.split(/\s+/).length).toBeLessThanOrEqual(900);
  expect(copy).not.toMatch(/share privately|open the tool and start working without registering|adjust any .* options shown/i);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  const schema = page.locator('script[type="application/ld+json"]');
  const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
  expect(new URL(canonical!, page.url()).pathname).toBe(ROUTE);
  const [app, faq] = JSON.parse((await schema.textContent())!)['@graph'];
  expect(app).toMatchObject({
    '@type': 'WebApplication',
    url: canonical,
    isAccessibleForFree: true,
  });
  expect(app).not.toHaveProperty('aggregateRating');
  const entries = await guide.locator('.faq-item').evaluateAll(items => items.map(item => ({
    name: item.querySelector('summary')!.textContent!.trim(),
    acceptedAnswer: { text: item.querySelector('.faq-answer p')!.textContent },
  })));
  expect(faq).toMatchObject({ '@type': 'FAQPage', mainEntity: entries });
  await expect(guide.locator('.faq-item').first()).toHaveAttribute('open', '');
  expect(uploads).toEqual([]);
});

test('qr replay through the real controls: short and longer payloads report Quick QR with matching downloads', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(ROUTE);

  await expect(page.locator('[data-wb-run]')).toContainText('QR Code Generator');
  await page.locator('textarea[name="input"]').fill(SHORT_PAYLOAD);
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-meta]')).toContainText(
    'Quick QR (25×25, version 2). Payload: https://example.com/menu',
  );
  await expect(page.locator('[data-wb-output] pre')).toContainText('<svg');
  await expect(page.locator('[data-wb-error]')).toBeHidden();

  const shortSvg = await download(page, 'qr-code.svg');
  expect(shortSvg.toString('utf8')).toContain('<svg');
  expect(shortSvg.toString('utf8')).toContain('</svg>');
  const shortTxt = await download(page, 'qr-code.txt');
  expect(shortTxt.toString('utf8')).toBe(SHORT_PAYLOAD);

  await page.locator('textarea[name="input"]').fill(`  ${LONG_PAYLOAD}  `);
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-meta]')).toContainText(
    'Quick QR (33×33, version 4). Payload: https://scribbleminds.example.com/summer-menu-2026',
  );
  const longTxt = await download(page, 'qr-code.txt');
  expect(longTxt.toString('utf8')).toBe(LONG_PAYLOAD);

  await page.locator('textarea[name="input"]').fill(MARKET_PAYLOAD);
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-meta]')).toContainText('Quick QR (37×37, version 5). Payload: Weekend market stall 4');
});

test('qr refuses empty and overlong input without downloads', async ({ page }) => {
  await page.goto(ROUTE);

  await page.locator('textarea[name="input"]').fill('   ');
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toBeVisible();
  await expect(page.locator('[data-wb-error]')).toHaveText(EMPTY_ERROR);
  await expect(page.getByRole('link', { name: 'Download qr-code.svg', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Download qr-code.txt', exact: true })).toHaveCount(0);

  await page.locator('textarea[name="input"]').fill('A'.repeat(181));
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-error]')).toHaveText(TOO_LONG_ERROR);
  await expect(page.getByRole('link', { name: 'Download qr-code.svg', exact: true })).toHaveCount(0);

  await page.locator('textarea[name="input"]').fill('A'.repeat(180));
  await page.locator('[data-wb-run]').click();
  await expect(page.locator('[data-wb-meta]')).toContainText('Quick QR (53×53, version 9). Payload: ');
  await expect(page.locator('[data-wb-error]')).toBeHidden();
});

test('qr landing reflows at tablet and desktop widths without horizontal scroll', async ({ page }) => {
  for (const width of [768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(ROUTE);
    await expectPublicGuide(page);
    await expect(page.locator('.qr-gallery li').first()).toBeVisible();
    await expect(page.locator('.qr-anatomy li').first()).toBeVisible();
    await expect(page.locator('.qr-budget')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
});

test('app workspace for qr stays noindex and carries no landing guide', async ({ page }) => {
  await page.goto('/app/qr/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.qr-gallery')).toHaveCount(0);
});
