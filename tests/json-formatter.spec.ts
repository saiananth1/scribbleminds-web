import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

function trackExternalOrUploadRequests(page: Page) {
  const suspicious: string[] = [];
  const origin = new URL(page.url()).origin;
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || url.origin !== origin || request.postDataBuffer()) {
      suspicious.push(`${request.method()} ${request.url()}`);
    }
  });
  return suspicious;
}

test('JSON Formatter renders search metadata, FAQ data, and a reproducible example', async ({ page }) => {
  await page.goto('/developer-tools/json-formatter/');

  await expect(page).toHaveTitle('JSON Formatter & Validator — Minify or Sort Keys | Scribbleminds');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /Check JSON syntax/);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', '/developer-tools/json-formatter/');

  const heading = page.getByRole('heading', { level: 1, name: 'JSON Formatter & Validator' });
  await expect(heading).toBeVisible();
  await expect(page.locator('.tool-marketing-stack .trust-list > li')).toHaveCount(3);
  await expect(page.locator('.tool-example')).toBeVisible();
  await expect(page.locator('.tool-example pre').nth(0)).toContainText('"site":"Scribbleminds"');
  await expect(page.locator('.tool-example pre').nth(1)).toContainText('"categories": [');

  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const [tool, faq] = jsonLd['@graph'];
  expect(tool).toMatchObject({
    '@type': 'WebApplication',
    name: 'JSON Formatter & Validator',
    description: await page.locator('.sub-lead').innerText(),
    url: '/developer-tools/json-formatter/',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: 0 },
  });
  expect(tool.aggregateRating).toBeUndefined();
  expect(faq['@type']).toBe('FAQPage');
  expect(faq.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
    await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
  );
  expect(faq.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
    await page.locator('.faq-answer p').allTextContents(),
  );
});

test('json-formatter formats, sorts keys, minifies, imports files, reports syntax errors, and exports locally', async ({ page }) => {
  await page.goto('/developer-tools/json-formatter/');
  const uploads = trackExternalOrUploadRequests(page);

  await page.getByRole('button', { name: 'Try sample' }).click();
  const outputPre = page.locator('[data-wb-output] pre');
  await expect(outputPre).toContainText('"site": "Scribbleminds"');

  // Reproduces the worked example when Sort object keys A–Z is enabled
  await page.getByRole('checkbox', { name: 'Sort object keys A–Z' }).check();
  const expectedSorted = (await page.locator('.tool-example pre').nth(1).textContent())!.trim();
  await expect(outputPre).toHaveText(expectedSorted);
  await expect(page.locator('[data-wb-meta]')).toHaveText('Valid JSON (111 chars).');

  // Minify mode
  await page.getByLabel('Indentation').selectOption('0');
  await expect(outputPre).toHaveText('{"categories":["pdf","image","developer"],"offline":true,"site":"Scribbleminds"}');

  // Download formatted.json
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download formatted.json' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('formatted.json');
  const downloadedText = await readFile((await download.path())!, 'utf8');
  expect(JSON.parse(downloadedText)).toEqual({
    categories: ['pdf', 'image', 'developer'],
    offline: true,
    site: 'Scribbleminds',
  });

  // Invalid JSON keeps live input quiet, surfaces explicit alert on Format JSON, and preserves input
  const textarea = page.getByLabel('JSON input');
  await textarea.fill('{"a":1,}');
  await page.getByRole('button', { name: 'Format JSON' }).click();
  const alert = page.getByRole('alert');
  await expect(alert).toBeVisible();
  await expect(alert).toContainText('Invalid JSON:');
  await expect(textarea).toHaveValue('{"a":1,}');

  // Recover via .json file import and 4-space indentation
  await page.getByLabel('Indentation').selectOption('4');
  await page.locator('#wb-json-formatter-importFile').setInputFiles({
    name: 'sample.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"ok":true}'),
  });
  await expect(outputPre).toHaveText('{\n    "ok": true\n}');
  await page.getByRole('button', { name: 'Format JSON' }).click();
  await expect(alert).toBeHidden();

  expect(uploads).toEqual([]);
});

test('sorting preserves literal property names and serializes array-index keys in numeric order', async ({ page }) => {
  await page.goto('/app/json-formatter/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  await page.getByLabel('JSON input').fill('{"nested":{"z":true,"10":"ten","2":"two","__proto__":"label","a":false}}');
  await page.getByRole('checkbox', { name: 'Sort object keys A–Z' }).check();
  await page.getByLabel('Indentation').selectOption('0');
  await expect(page.locator('[data-wb-output] pre')).toHaveText(
    '{"nested":{"2":"two","10":"ten","__proto__":"label","a":false,"z":true}}',
  );
});

test('json-formatter supports keyboard operation and 320px reflow without overflow', async ({ page, isMobile }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/developer-tools/json-formatter/');
  const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(noOverflow).toBe(true);

  if (!isMobile) {
    const sampleBtn = page.getByRole('button', { name: 'Try sample' });
    await sampleBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-wb-output] pre')).toContainText('"site": "Scribbleminds"');

    const secondFaqSummary = page.locator('.faq-item').nth(1).locator('summary');
    await secondFaqSummary.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.faq-item').nth(1)).toHaveAttribute('open', '');
  }
});
