import { expect, test } from '@playwright/test';

test('a guest finds the converter by searching or using the category navigation', async ({ page, isMobile }) => {
  await page.goto('/');
  const search = page.getByRole('searchbox', { name: 'Search tools' });
  await search.fill('png jpeg');
  const results = page.getByRole('region', { name: 'Search results' });
  const converter = results.getByRole('link', { name: 'Convert PNG to JPG' });
  await expect(converter).toBeVisible();
  await search.fill('zxqwvkj');
  await expect(results.getByText('No tools match your search.')).toBeVisible();
  await expect(converter).toBeHidden();
  await search.fill('png to jpg');
  await converter.click();
  await expect(page).toHaveURL(/\/image-tools\/png-to-jpg\/$/);
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', '/image-tools/png-to-jpg/');
  await expect(page.locator('meta[name=description]')).toHaveAttribute('content', /original pixel dimensions/);
  await expect(page.getByRole('heading', { name: 'Convert PNG to JPG', level: 1 })).toBeVisible();

  const header = page.getByRole('banner');
  const navigation = header.getByRole('navigation', { name: 'Main navigation' });
  const quickTools = header.getByRole('region', { name: 'Quick tools menu' });
  await header.getByText(isMobile ? 'Menu' : 'Tools', { exact: true }).click();
  await (isMobile ? navigation.getByRole('link', { name: 'Image tools' }) :
    quickTools.getByRole('link', { name: 'Browse all Image tools' })).click();
  await expect(page.getByRole('heading', { name: 'Image tools', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Convert PNG to JPG' })).toBeVisible();

  await header.getByText(isMobile ? 'Menu' : 'Tools', { exact: true }).click();
  await (isMobile ? navigation.getByRole('link', { name: 'PDF tools' }) :
    quickTools.getByRole('link', { name: 'Browse all PDF tools' })).click();
  await expect(page.getByRole('heading', { name: 'PDF tools', level: 1 })).toBeVisible();

  const unfinished = await page.goto('/pdf-tools/unknown-tool/');
  expect(unfinished?.status()).toBe(404);
});

test('the catalog and converter reflow at 320px and in landscape', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const viewport of [{ width: 320, height: 568 }, { width: 740, height: 390 }]) {
    await page.setViewportSize(viewport);
    for (const path of ['/', '/image-tools/png-to-jpg/']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
      expect(noOverflow, `horizontal overflow for ${path} at ${viewport.width}px`).toBe(true);
    }
  }
});

test('the finder filters tools, remembers bookmarks and opens a search result by keyboard', async ({ page }) => {
  await page.goto('/');
  const grid = page.locator('#search-grid');
  const search = page.getByRole('searchbox', { name: 'Search tools' });
  const filters = page.getByRole('group', { name: 'Filter tools' });
  await expect(grid.locator('li')).toHaveCount(24);
  await filters.getByRole('combobox').selectOption({ label: 'PDF tools' });
  await expect(grid.locator('li')).toHaveCount(24);
  expect(await grid.locator('a').evaluateAll(links => links.every(link => link.getAttribute('href')?.startsWith('/pdf-tools/')))).toBe(true);
  await page.getByRole('button', { name: 'Show more tools' }).click();
  await expect(grid.locator('li')).toHaveCount(48);
  await page.keyboard.press('/');
  await expect(search).toBeFocused();
  await search.fill('word counter');
  await grid.getByRole('button', { name: /Save Word & Character Counter/i }).click();
  await search.press('Escape');
  await expect(search).toHaveValue('');
  await page.reload();
  const saved = filters.getByRole('button', { name: 'Saved' });
  await saved.click();
  await expect(grid.locator('li')).toHaveCount(1);
  await expect(grid.locator('a')).toHaveAttribute('href', '/text-tools/word-count/');
  await grid.getByRole('button', { name: /Unsave Word & Character Counter/i }).click();
  await expect(grid.locator('li')).toHaveCount(0);
  await expect(page.getByText(/Select the bookmark/)).toBeVisible();
  await expect(saved).toBeFocused();
  await search.fill('png to jpg');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/image-tools\/png-to-jpg\/$/);
});
