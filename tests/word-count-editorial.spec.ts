import { expect, test } from '@playwright/test';

test('word-count public landing renders distinct SEO metadata, verified worked example, FAQs, and 320px layout', async ({ page }) => {
  const uploads: string[] = [];
  await page.goto('/text-tools/word-count/');
  const origin = new URL(page.url()).origin;
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || url.origin !== origin || request.postDataBuffer()) {
      uploads.push(`${request.method()} ${request.url()}`);
    }
  });

  await expect(page).toHaveTitle('Word Counter — Characters, Lines & Read Time | Scribbleminds');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    /Count words, characters with and without spaces, lines, sentences, paragraphs, and 220 WPM reading time/,
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/text-tools\/word-count\/$/);
  await expect(page.getByRole('heading', { name: 'Online Word & Character Counter', level: 1 })).toBeVisible();

  // Worked example renders and matches live processor output byte-for-byte.
  const exampleSection = page.locator('.tool-example');
  await expect(exampleSection).toBeVisible();
  const exampleInput = await exampleSection.locator('pre').nth(0).innerText();
  const exampleOutput = await exampleSection.locator('pre').nth(1).innerText();

  await page.locator('textarea[name="input"]').fill(exampleInput);
  await page.getByRole('button', { name: 'Count Text' }).click();
  await expect(page.locator('[data-wb-output] table')).toContainText('12');

  const rows = await page.locator('[data-wb-output] table tr').evaluateAll((trs) =>
    trs.slice(1).map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent?.trim() ?? '')),
  );
  expect(rows).toEqual([
    ['Words', '12'],
    ['Characters (with spaces)', '80'],
    ['Characters (no spaces)', '68'],
    ['Lines', '3'],
    ['Sentences', '3'],
    ['Paragraphs', '2'],
    ['Estimated reading time', '~1 min (220 WPM)'],
  ]);
  for (const [metric, count] of rows) {
    expect(exampleOutput).toContain(`${metric}: ${count}`);
  }

  // Visible FAQs and structured data align 1:1 without ratings.
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const [appNode, faqNode] = jsonLd['@graph'];
  expect(appNode).toMatchObject({
    '@type': 'WebApplication',
    name: 'Online Word & Character Counter',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: 0 },
  });
  expect(appNode).not.toHaveProperty('aggregateRating');
  expect(appNode).not.toHaveProperty('review');

  expect(faqNode['@type']).toBe('FAQPage');
  expect(faqNode.mainEntity).toHaveLength(6);
  expect(faqNode.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
    await page.locator('.faq-item summary').allTextContents().then((values) => values.map((v) => v.trim())),
  );
  expect(faqNode.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
    await page.locator('.faq-answer p').allTextContents(),
  );

  // Mobile 320px reflow check.
  await page.setViewportSize({ width: 320, height: 568 });
  const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(noOverflow).toBe(true);
  expect(uploads).toEqual([]);
});

test('app workspace for word-count stays noindex and preserves its short title', async ({ page }) => {
  await page.goto('/app/word-count/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  await expect(page.locator('main h1')).toHaveText('Word & Character Counter');
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await page.getByRole('button', { name: 'Try sample' }).click();
  await expect(page.locator('[data-wb-output] table')).toContainText('19');
});
