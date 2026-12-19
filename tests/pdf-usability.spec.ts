import { expect, test } from '@playwright/test';

const sample = 'tests/fixtures/examples/html-to-pdf/page.pdf';
test.use({ viewport: { width: 320, height: 800 } });

for (const slug of ['pdf-compare', 'pdf-interleave']) {
  test(`${slug} accepts the second PDF without losing the first`, async ({ page }) => {
    await page.goto(`/pdf-tools/${slug}/`);
    await page.locator('[data-wb-file]').setInputFiles(sample);
    const run = page.locator('[data-wb-run]');
    await expect(run).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Add second PDF' })).toBeInViewport({ ratio: 1 });
    const picker = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Add second PDF' }).click();
    await (await picker).setFiles(sample);
    await expect(run).toBeEnabled();
    await expect(run).toBeInViewport({ ratio: 1 });
    await run.click();
    await expect(page.locator('.wb-stamp-title')).toHaveText(/PDF ready|Result ready/);
    await expect(page.locator('[data-wb-error]')).toBeHidden();
    await expect(page.locator(slug === 'pdf-compare' ? '[data-wb-output] table' : '[data-wb-actions] a[download]').first()).toBeVisible();
  });
}

for (const slug of ['pdf-page-counter','pdf-page-dimensions','pdf-word-counter']) {
  test(`${slug} displays results on selection`, async ({ page }) => {
    await page.goto(`/pdf-tools/${slug}/`);
    await page.locator('[data-wb-file]').setInputFiles(sample);
    await expect(page.locator('[data-wb-output] table')).toBeVisible();
  });
}

for (const slug of ['pdf-presentation','extract-pdf-pages','crop-pdf-pages','rotate-pdf-pages','delete-pdf-pages','compress-pdf','txt-to-pdf','images-to-pdf','scan-to-pdf']) {
  test(`${slug} keeps its action within reach`, async ({ page }) => {
    await page.goto(`/pdf-tools/${slug}/`);
    const file = slug === 'txt-to-pdf' ? 'tests/fixtures/examples/txt-to-pdf/meeting-notes.txt'
      : ['images-to-pdf','scan-to-pdf'].includes(slug) ? 'tests/fixtures/examples/scan-to-pdf/page-photo.jpg' : sample;
    await page.locator('input[type=file]').first().setInputFiles(file);
    const action = page.locator('[data-run], .pres-fullscreen-btn');
    await expect(action).toBeInViewport({ ratio: 1 });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(action).toBeInViewport({ ratio: 1 });
  });
}

test('unreadable PDF does not promise successful processing', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  const input = page.locator('input[type=file]').first();
  await input.setInputFiles({ name:'broken.pdf', mimeType:'application/pdf', buffer:Buffer.from('not a PDF') });
  await expect(page.getByText(/Preview unavailable/)).toBeVisible();
  await page.locator('[data-run], .pres-fullscreen-btn').click();
  await expect(page.locator('[data-error]')).toContainText('not a readable PDF');
  await expect(page.locator('main')).not.toContainText('You can still process');
  await input.setInputFiles(sample);
  await expect(page.getByText(/Preview unavailable/)).toHaveCount(0);
});

test('PDF/A waits for the converter in another tab and resumes after release', async ({ page, context }) => {
  test.setTimeout(150_000);
  const holder = await context.newPage();
  await holder.goto('/pdf-tools/pdf-to-pdfa/');
  await holder.evaluate(() => new Promise<void>(resolve => {
    void navigator.locks.request('scribbleminds-pdfa', () => {
      resolve();
      return new Promise<void>(() => {});
    });
  }));
  await page.goto('/pdf-tools/pdf-to-pdfa/');
  await page.locator('input[type=file]').first().setInputFiles(sample);
  await page.locator('[data-run]').click();
  await expect(page.locator('[data-status]')).toContainText('Waiting for the PDF/A converter');
  await holder.close();
  await expect(page.getByRole('link', { name: /Download PDF\/A/ })).toBeVisible({ timeout: 120_000 });
});
