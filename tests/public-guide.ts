import { expect, type Page } from '@playwright/test';

export async function expectPublicGuide(page: Page) {
  await expect(page.locator('.tool-guide-content')).toBeVisible();
  await expect(page.locator('.tool-example, [href^="/examples/"], [src^="/examples/"], [data-wb-sample]')).toHaveCount(0);
}

// Check the published page independently of the functional replay tests.
// The word budget includes headings, examples, related cards and the open FAQ.
export async function expectCompactLanding(page: Page, route: string) {
  const uploads: string[] = [];
  page.on('request', request => {
    if (request.method() !== 'GET' || request.postDataBuffer()) uploads.push(request.url());
  });
  await page.setViewportSize({ width: 320, height: 640 });
  const response = await page.goto(route);
  expect(response?.status()).toBe(200);
  const prehero = page.locator('.tool-interface-prehero');
  if (await prehero.count()) await expect(prehero.first()).toBeHidden();
  await expectPublicGuide(page);
  const guide = page.locator('.tool-marketing-stack');
  const steps = guide.locator('.landing-howto ol > li');
  expect(await steps.count()).toBeGreaterThanOrEqual(2);
  expect(await steps.count()).toBeLessThanOrEqual(5);
  await expect(guide.locator('.landing-howto h2')).toBeVisible();
  await expect(guide.locator('.workspace-shot img')).toHaveAttribute('src', '/tool-previews/' + route.split('/')[2] + '.webp');
  await expect(guide.locator('.guide-tip h2')).toBeVisible();
  await expect(guide.locator('.landing-related a')).toHaveCount(route.startsWith('/career-tools/') ? 2 : 3);
  await expect(guide.locator('.landing-guides a')).toHaveCount(2);
  await expect(guide.locator('a[download], details:not(.faq-item)')).toHaveCount(0);
  const copy = await guide.innerText();
  expect(copy.split(/\s+/).length).toBeLessThanOrEqual(900);
  expect(copy).not.toMatch(/share privately|open the tool and start working without registering|adjust any .* options shown/i);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toBeVisible();
  const schema = page.locator('script[type="application/ld+json"]');
  if (await schema.count()) {
    const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
    expect(new URL(canonical!, page.url()).pathname).toBe(route);
    const [app, faq] = JSON.parse((await schema.textContent())!)['@graph'];
    expect(app).toMatchObject({
      '@type': 'WebApplication', name: await heading.innerText(), url: canonical,
      description: await guide.locator('.sub-lead').textContent(), isAccessibleForFree: true,
    });
    expect(app).not.toHaveProperty('aggregateRating');
    const entries = await guide.locator('.faq-item').evaluateAll(items => items.map(item => ({
      name: item.querySelector('summary')!.textContent!.trim(),
      acceptedAnswer: { text: item.querySelector('.faq-answer p')!.textContent },
    })));
    if (entries.length) {
      expect(faq).toMatchObject({ '@type': 'FAQPage', mainEntity: entries });
      await expect(guide.locator('.faq-item').first()).toHaveAttribute('open', '');
    } else {
      expect(faq).toBeUndefined();
    }
  } else {
    expect(route).toMatch(/^\/pdf-tools\/pdf-to-(excel|powerpoint|word)\/$/);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  }
  expect(uploads).toEqual([]);
}
