import { expect, type Page } from '@playwright/test';

export async function expectPublicGuide(page: Page) {
  await expect(page.locator('.tool-guide-content')).toBeVisible();
  await expect(page.locator('.tool-example, [href^="/examples/"], [src^="/examples/"], [data-wb-sample]')).toHaveCount(0);
}
