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

test('json-formatter landing guide matches focusable headings, FAQ, and worked example', async ({ page }) => {
  await page.goto('/developer-tools/json-formatter/');

  for (const id of ['worked-example', 'repair-invalid-json', 'formatting-vs-data', 'modes-and-limits', 'faq-title']) {
    const heading = page.locator(`#${id}`);
    await expect(heading, id).toHaveCount(1);
    await expect(heading).toHaveAttribute('tabindex', '-1');
  }
  const nav = page.getByRole('navigation', { name: 'On this tool page' });
  for (const label of ['Worked example', 'Repair invalid JSON', 'Formatting vs. data', 'Modes and limits', 'FAQs']) {
    await expect(nav.getByRole('link', { name: label })).toBeVisible();
  }

  // Worked example on the page is the result the tool itself produces.
  const exampleInput = (await page.locator('.tool-example pre').nth(0).textContent())!.trim();
  const exampleOutput = (await page.locator('.tool-example pre').nth(1).textContent())!.trim();
  expect(exampleInput).toBe('{"site":"Scribbleminds","offline":true,"categories":["pdf","image","developer"]}');
  await page.getByLabel('JSON input').fill(exampleInput);
  await page.getByLabel('Indentation').selectOption('2');
  await page.getByRole('checkbox', { name: 'Sort object keys A–Z' }).check();
  await page.getByRole('button', { name: 'Format JSON' }).click();
  await expect(page.locator('[data-wb-output] pre')).toHaveText(exampleOutput);
  await expect(page.locator('[data-wb-meta]')).toHaveText('Valid JSON (111 chars).');

  // The documented repair: dropping the trailing comma makes the input parse.
  await page.getByRole('checkbox', { name: 'Sort object keys A–Z' }).uncheck();
  await page.getByLabel('JSON input').fill('{"site":"Scribbleminds","offline":true,}');
  await page.getByRole('button', { name: 'Format JSON' }).click();
  await expect(page.getByRole('alert')).toContainText('Invalid JSON:');
  await page.getByLabel('JSON input').fill('{"site":"Scribbleminds","offline":true}');
  await page.getByRole('button', { name: 'Format JSON' }).click();
  await expect(page.locator('[data-wb-output] pre')).toHaveText('{\n  "site": "Scribbleminds",\n  "offline": true\n}');

  // FAQ parity is covered by the metadata test above; the guide renders the same items.
  await expect(page.locator('.faq-item')).toHaveCount(4);
});

test('json-formatter edge cases: duplicate keys keep last, big integers round, arrays keep order', async ({ page }) => {
  await page.goto('/developer-tools/json-formatter/');
  const output = page.locator('[data-wb-output] pre');

  await page.getByLabel('JSON input').fill('{"plan":"free","plan":"pro"}');
  await page.getByLabel('Indentation').selectOption('0');
  await expect(output).toHaveText('{"plan":"pro"}');

  await page.getByLabel('JSON input').fill('{"id":9007199254740993}');
  await expect(output).toHaveText('{"id":9007199254740992}');

  await page.getByLabel('JSON input').fill('{"b":[3,1,2],"a":1}');
  await page.getByLabel('Indentation').selectOption('2');
  await page.getByRole('checkbox', { name: 'Sort object keys A–Z' }).check();
  await expect(output).toHaveText('{\n  "a": 1,\n  "b": [\n    3,\n    1,\n    2\n  ]\n}');
});

test('json-formatter landing has no horizontal overflow at 320px or desktop widths', async ({ page }) => {
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/developer-tools/json-formatter/');
    await expect(page.locator('#worked-example')).toBeVisible();
    await expect(page.locator('#modes-and-limits')).toBeVisible();
    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(overflow.scrollWidth, `${width}px`).toBeLessThanOrEqual(overflow.innerWidth);
  }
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
