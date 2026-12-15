import { expect, test } from '@playwright/test';

test('a pasted draft renders only after the Markdown editor opens and is cleared on Reset', async ({ page }) => {
  await page.goto('/text-tools/markdown-preview/');
  const draft = page.locator('[data-entry-for="input"]');
  const preview = page.locator('[data-preview]');
  await draft.fill('# Initial draft');
  await expect(preview).toBeEmpty();
  await expect(preview).toBeHidden();
  await page.locator('[data-studio-launch]').click();
  await expect(preview.locator('h1')).toHaveText('Initial draft');
  await page.locator('[data-app-reset]').click();
  await expect(draft).toHaveValue('');
  await expect(page.locator('.utility-heading')).toBeHidden();
  await draft.fill('# Replacement');
  await page.locator('[data-studio-launch]').click();
  await expect(preview.locator('h1')).toHaveText('Replacement');
});

test.describe('HTTP Client request interception', () => {
  // WebKit can bypass page.route once the service worker takes control.
  test.use({ serviceWorkers: 'block' });

  test('the HTTP client hands off a URL without contacting it until Send Request', async ({ page }) => {
    const url = 'https://mock.invalid/sample';
    let calls = 0;
    await page.route(url, (route) => {
      calls++;
      return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, body: 'Example response' });
    });
    await page.goto('/developer-tools/http-client/');
    await page.locator('[data-entry-for="url"]').fill(url);
    await expect(page.locator('[data-method]')).toBeHidden();
    await page.locator('[data-studio-launch]').click();
    await expect(page.locator('[data-url]')).toHaveValue(url);
    await expect(page.locator('[data-method]')).toBeVisible();
    expect(calls).toBe(0);
    await page.locator('[data-action="send"]').click();
    await expect(page.locator('[data-output]')).toContainText('Example response');
    expect(calls).toBe(1);
  });
});

test('a direct Word Counter app link supports Reset and fresh input', async ({ page }) => {
  await page.goto('/app/word-count/');
  await expect(page.locator('.wb-meta-notes, .wb-instructions, .wb-note')).toHaveCount(0);
  await expect(page.locator('[data-workbench-tool]')).not.toContainText(/100% local|How to use/i);
  const input = page.locator('[data-wb-field][name="input"]');
  const result = page.locator('[data-wb-output] table');
  await input.fill('One two');
  await expect(result).toContainText('Words');
  await page.locator('[data-app-reset]').click();
  await expect(input).toHaveValue('');
  await expect(page.locator('[data-wb-output]')).toBeHidden();
  await expect(page.locator('body')).toHaveClass(/app-empty/);
  await input.fill('New draft here');
  await page.locator('[data-wb-run]').click();
  await expect(result.locator('tr').filter({ hasText: 'Words' })).toContainText('3');
  await expect(page).toHaveURL(/\/app\/word-count\/$/);
});
