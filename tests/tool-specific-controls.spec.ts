import { expect, test } from '@playwright/test';

for (const route of ['app', 'utilities-tools']) {
  test(`scientific keypad edits the expression in place on ${route}`, async ({ page }) => {
    await page.goto(`/${route}/scientific-calculator/`);
    const field = page.locator('textarea[data-wb-field]');
    await page.locator('[data-sci-example]').first().click();
    await expect(field).toHaveValue('sqrt(144)+sin(pi/2)');
    if (route === 'app') await expect(page.locator('[data-wb-output]')).toContainText('13');
    await field.fill('2+9)');
    await field.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(2, 2));
    await page.locator('[data-sci-insert="sqrt("]').click();
    await expect(field).toHaveValue('2+sqrt(9)');
  });

  test(`QR budget counts UTF-8 and previews the generated image on ${route}`, async ({ page }) => {
    await page.goto(`/${route}/qr-generator/`);
    const field = page.locator('textarea[data-wb-field]');
    await field.fill('é'.repeat(91));
    await expect(page.locator('[data-qrgen-meter]')).toHaveAttribute('data-over', '');
    await field.fill('Café 🎉');
    await expect(page.locator('[data-qrgen-count]')).toContainText('10 / 180');
    await page.locator('[data-wb-run]').click();
    await expect(page.locator('[data-qrgen-art] img')).toBeVisible();
  });
}

test('app icon preview shows the selected artwork', async ({ page }) => {
  await page.goto('/image-tools/app-icon-generator/');
  await page.locator('[data-wb-file]').setInputFiles('tests/fixtures/examples/app-icon-generator/square-logo.png');
  await expect(page.locator('[data-aig-meta]')).toContainText('512 × 512 px');
  await expect(page.locator('[data-aig-check]')).toBeVisible();
});

test('audio selection follows the decoded clip length', async ({ page }) => {
  await page.goto('/media-tools/audio-trim/');
  await page.locator('[data-wb-file]').setInputFiles('tests/fixtures/examples/audio-trim/tones-4s.wav');
  await page.getByRole('button', {name: 'Use full length'}).click({timeout: 8000});
  await expect(page.locator('input[name=end]')).toHaveValue(/^4(?:\.0+)?$/);
});

test('WebP presets edit the actual quality and show source bytes', async ({ page }) => {
  await page.goto('/image-tools/avif-to-webp/');
  await page.locator('[data-file]').setInputFiles('tests/fixtures/examples/avif-to-webp/bands.avif');
  await expect(page.locator('[data-avw-source]')).toContainText('bands.avif');
  await page.locator('[data-avw-quality="75"]').click();
  await expect(page.locator('input[name=quality]')).toHaveValue('75');
});

for (const [slug, selector] of [
  ['audio-fade', '[data-af-readout]'],
  ['audio-pitch', '[data-apitch-readout]'],
  ['audio-tempo', '[data-atempo-note]'],
  ['audio-speed', '[data-aspd-est]'],
]) {
  test(`${slug} reads dropped audio and forgets its duration on clear`, async ({ page }) => {
    await page.goto('/app/' + slug + '/');
    const bytes = await (await import('node:fs/promises')).readFile('tests/fixtures/examples/audio-trim/tones-4s.wav');
    const transfer = await page.evaluateHandle(encoded => {
      const data = new DataTransfer();
      data.items.add(new File([Uint8Array.from(atob(encoded), c => c.charCodeAt(0))], 'clip.wav', { type: 'audio/wav' }));
      return data;
    }, bytes.toString('base64'));
    await page.locator('[data-wb-drop]').dispatchEvent('drop', { dataTransfer: transfer });
    await expect(page.locator(selector)).toContainText('4.00');
    await page.locator('[data-wb-clear]').click();
    await expect(page.locator(selector)).not.toContainText('4.00');
  });
}

test('bill print view contains only the receipt and wraps long item names', async ({ page }) => {
  await page.goto('/business-tools/bill-generator/');
  const name = 'CustomOrder'.repeat(18);
  await page.locator('textarea[name=items]').fill(name + '|2|35');
  await page.locator('[data-wb-run]').click();
  const receipt = page.locator('[data-bill-receipt]');
  await expect(receipt).toBeVisible();
  await expect(receipt.locator('[data-total]')).toContainText('75.60');
  await page.emulateMedia({ media: 'print' });
  await expect(receipt).toBeVisible();
  await expect(page.locator('[data-wb-run]')).toBeHidden();
  await expect(page.locator('[data-bill-print]')).toBeHidden();
  await expect(page.locator('[data-bill-table] tbody td').first()).toHaveText(name);
  expect(await page.locator('body').innerText()).toBe(await receipt.innerText());
  expect(await receipt.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test('radius preview targets all four corners before the first run', async ({ page }) => {
  await page.goto('/design-tools/border-radius-generator/');
  for (const corner of ['tl', 'tr', 'br', 'bl']) {
    await page.locator(`[data-br-focus="${corner}"]`).click();
    await expect(page.locator(`input[name="${corner}"]`)).toBeFocused();
  }
  await page.getByRole('button', { name: /Asymmetric/ }).click();
  await expect(page.locator('[data-br-live]')).toHaveText('border-radius: 20px 8px 0px 12px;');
});
