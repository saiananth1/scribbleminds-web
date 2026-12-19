import { readFile } from 'node:fs/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { degrees, PDFDocument, StandardFonts } from 'pdf-lib';
import jpeg from 'jpeg-js';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

async function sourcePdf(name: string, labels: string[]) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const label of labels) {
    pdf.addPage([240, 360]).drawText(label, { x: 60, y: 240, font });
  }
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) };
}

async function pick(page: Page, button: string, files: Awaited<ReturnType<typeof sourcePdf>>[]) {
  const [picker] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: button, exact: true }).click(),
  ]);
  await picker.setFiles(files);
}

async function download(page: Page, link: Locator) {
  const [file] = await Promise.all([page.waitForEvent('download'), link.click()]);
  return { name: file.suggestedFilename(), bytes: await readFile((await file.path())!) };
}

async function readPages(bytes: Buffer) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    return await Promise.all(Array.from({ length: pdf.numPages }, async (_, index) => {
      const page = await pdf.getPage(index + 1);
      const content = await page.getTextContent();
      return {
        text: content.items.flatMap((item) => 'str' in item && item.str ? [item.str] : []),
        rotation: page.rotate,
        box: page.view,
      };
    }));
  } finally {
    await task.destroy();
  }
}

test('a guest merges PDFs in the chosen order', async ({ page }) => {
  await page.goto('/pdf-tools/merge-pdf/');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const requests = watchFileTraffic(page);
  await pick(page, 'Choose PDFs', [await sourcePdf('first.pdf', ['Alpha', 'Beta'])]);
  await pick(page, 'Add more files', [await sourcePdf('second.pdf', ['Gamma'])]);
  await page.getByRole('button', { name: 'Move second.pdf up' }).click();
  await page.getByRole('button', { name: 'Merge PDFs' }).click();
  const result = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  expect(result.name).toBe('merged.pdf');
  expect((await readPages(result.bytes)).map(({ text }) => text)).toEqual([['Gamma'], ['Alpha'], ['Beta']]);
  expect(requests).toEqual([]);
});

test('a guest navigates a PDF and prints the complete document', async ({ page, isMobile }) => {
  await page.addInitScript(() => {
    window.print = () => {
      const pages = Array.from(document.querySelectorAll<HTMLImageElement>('[data-pdf-print-root] img'));
      document.body.dataset.printed = pages.map((image) => `${image.naturalWidth}x${image.naturalHeight}`).join(',');
    };
  });
  await page.goto('/pdf-tools/pdf-viewer/');
  await pick(page, 'Choose PDF', [await sourcePdf('preview.pdf', ['First', 'Second'])]);
  await expect(page.getByRole('img', { name: 'Preview of page 1' })).toBeVisible();
  await page.locator('[data-stage] [data-page-index="1"]').scrollIntoViewIfNeeded();
  await expect(page.getByRole('img', { name: 'Preview of page 2' })).toBeVisible();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(page.getByText('125%', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Print PDF' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-printed', '480x720,480x720');
  if (!isMobile) {
    const printOutput = await page.pdf({ format: 'A4' });
    const printed = await readPages(printOutput);
    expect(printed).toHaveLength(2);
    expect(printed.every(({ text }) => !text.length)).toBe(true);
  }
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(page.locator('[data-pdf-print-root]')).toHaveCount(0);
});

for (const operation of ['extract', 'delete', 'organize', 'rotate', 'crop'] as const) {
  test(`a guest can ${operation} PDF pages and download the expected document`, async ({ page }) => {
    const labels = ['Alpha', 'Beta', 'Gamma'];
    await page.goto(`/pdf-tools/${operation === 'organize' ? 'organize-pdf' : `${operation}-pdf-pages`}/`);
    await pick(page, 'Choose PDF', [await sourcePdf('pages.pdf', labels)]);
    await expect(page.getByRole('img', { name: 'Preview of page 1' })).toBeVisible();
    if (operation === 'organize') {
      await page.getByRole('button', { name: 'Move page 3 up' }).press('Enter');
      await expect(page.getByRole('button', { name: 'Move page 3 up' })).toBeFocused();
      await page.getByRole('button', { name: 'Move page 3 up' }).press('Enter');
    } else {
      await page.getByRole('checkbox', { name: 'Select page 2' }).check();
    }
    if (operation === 'rotate') await page.getByRole('button', { name: 'Rotate right' }).click();
    if (operation === 'crop') {
      await page.getByRole('button', { name: 'Preview page 2' }).click();
      await page.getByRole('spinbutton', { name: 'Top (%)' }).fill('10');
      await page.getByRole('spinbutton', { name: 'Left (%)' }).fill('25');
    }
    await page.getByRole('button', { name: /^(Extract selected pages|Delete selected pages|Save page order|Save rotations|Crop selected pages)$/ }).click();
    const result = await download(page, page.getByRole('link', { name: /Download PDF/ }));
    const pages = await readPages(result.bytes);
    const expected = {
      extract: ['Beta'], delete: ['Alpha', 'Gamma'], organize: ['Gamma', 'Alpha', 'Beta'],
      rotate: labels, crop: labels,
    };
    expect(pages.map(({ text }) => text.join(''))).toEqual(expected[operation]);
    if (operation === 'rotate') expect(pages.map(({ rotation }) => rotation)).toEqual([0, 90, 0]);
    if (operation === 'crop') expect(pages.map(({ box }) => box)).toEqual([[0, 0, 240, 360], [60, 0, 240, 324], [0, 0, 240, 360]]);
  });
}

test('a guest splits PDF ranges into separate files and can correct an invalid range', async ({ page }) => {
  await page.goto('/pdf-tools/split-pdf/');
  await pick(page, 'Choose PDF', [await sourcePdf('source.pdf', ['A', 'B', 'C', 'D'])]);
  await page.getByLabel('Split by').selectOption('ranges');
  await page.getByLabel('Page ranges').fill('8');
  await expect(page.locator('[data-split-preview]')).toContainText('1 to 4');
  await page.getByRole('button', { name: 'Split PDF' }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
  await expect(page.getByLabel('Page ranges')).toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('Page ranges').fill('3-4; 1');
  await page.getByRole('button', { name: 'Split PDF' }).click();
  const links = page.getByRole('link', { name: /Download PDF/ });
  await expect(links).toHaveCount(2);
  for (const [index, expected] of [['C', 'D'], ['A']].entries()) {
    const result = await download(page, links.nth(index));
    expect((await readPages(result.bytes)).map(({ text }) => text.join(''))).toEqual(expected);
  }
  await page.getByLabel('Split by').selectOption('pages');
  await page.getByRole('button', { name: 'Split PDF' }).click();
  await expect(links).toHaveCount(4);
  expect((await readPages((await download(page, links.nth(1))).bytes)).map(({ text }) => text.join(''))).toEqual(['B']);
});

for (const { slug, action, settings, added } of [
  { slug: 'number-pdf-pages', action: 'Add page numbers', settings: ['First page number', '5'], added: ['5', '6'] },
  { slug: 'watermark-pdf', action: 'Add watermark', settings: ['Watermark text', 'DRAFT'], added: ['DRAFT', 'DRAFT'] },
]) {
  test(`a guest can ${action.toLowerCase()} to a PDF`, async ({ page }) => {
    await page.goto(`/pdf-tools/${slug}/`);
    await pick(page, 'Choose PDF', [await sourcePdf('source.pdf', ['First page', 'Second page'])]);
    await page.getByLabel(settings[0], { exact: true }).fill(settings[1]);
    await page.getByRole('button', { name: action }).click();
    const confirmation = page.locator('[data-pdf-ready]');
    await expect(confirmation).toContainText('PDF ready');
    const actions = page.locator('[data-compress-download-split]');
    expect(Math.abs((await actions.boundingBox())!.width - (await confirmation.boundingBox())!.width)).toBeLessThan(2);
    const result = await download(page, page.getByRole('link', { name: /Download PDF/ }));
    const pages = await readPages(result.bytes);
    expect(pages.map(({ text }) => text[0])).toEqual(['First page', 'Second page']);
    expect(pages.map(({ text }) => text[1])).toEqual(added);
  });
}

for (const { slug, button } of [{ slug: 'images-to-pdf', button: 'Choose images' }, { slug: 'scan-to-pdf', button: 'Use camera' }]) {
  test(`a guest can use ${slug} and keep photos in the chosen order`, async ({ page, isMobile }) => {
    await page.goto(`/pdf-tools/${slug}/`);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const requests = watchFileTraffic(page);
    const photo = jpeg.encode({ width: 20, height: 14, data: Buffer.alloc(20 * 14 * 4, 128) });
    const png = await readFile(new URL('./fixtures/red-and-transparent.png', import.meta.url));
    await pick(page, button, [{ name: 'camera.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(photo.data) }]);
    if (slug === 'scan-to-pdf' && isMobile) {
      await expect(page.locator('input[capture]')).toHaveAttribute('capture', 'environment');
    }
    await pick(page, 'Add more files', [{ name: 'import.png', mimeType: 'image/png', buffer: png }]);
    await expect(page.getByRole('img', { name: 'Preview of camera.jpg' })).toBeVisible();
    await page.getByRole('button', { name: 'Move import.png up' }).click();
    await page.getByLabel('Paper size').selectOption('fit');
    await page.getByRole('button', { name: /^(Create PDF|Save scanned PDF)$/ }).click();
    const result = await download(page, page.getByRole('link', { name: /Download PDF/ }));
    const pages = await readPages(result.bytes);
    expect(pages.map(({ box }) => box.map(Math.round))).toEqual([[0, 0, 612, 306], [0, 0, 612, 428]]);
    expect(requests).toEqual([]);
  });
}

function watchFileTraffic(page: Page) {
  const unexpected: string[] = [];
  const origin = new URL(page.url()).origin;
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    const viteClient = url.pathname === '/@vite/client' && !url.search;
    const workerModule = url.pathname === '/node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs';
    const asset = viteClient || /^\/_astro\/[\w.-]+\.(?:mjs|js|woff2)$/.test(url.pathname)
      || /^\/pdf-assets\/(?:cmaps|iccs|standard_fonts|wasm)\/[\w.-]+$/.test(url.pathname)
      || /^\/icons\/tools\/[\w-]+\.svg$/.test(url.pathname)
      || /^\/(?:@id\/__x00__|@vite\/|src\/tools\/|node_modules\/|@fs\/).+\.(?:js|mjs|ts|astro|woff2)$/.test(url.pathname);
    const query = [...url.searchParams].every(([name, value]) => ((name === 'import' || (workerModule && name === 'url')) && !value)
      || (name === 't' && /^\d+$/.test(value)) || (name === 'v' && /^(?:[a-f0-9]{8}|\d+)$/.test(value)));
    if (url.origin !== origin || request.method() !== 'GET' || request.postData() || !asset || !query) {
      unexpected.push(`${request.method()} ${request.url()}`);
    }
  });
  page.on('websocket', (socket) => {
    const url = new URL(socket.url());
    const vite = url.host === new URL(origin).host && url.pathname === '/' && /^\?token=[\w-]+$/.test(url.search);
    if (!vite) unexpected.push(socket.url());
    // Vite's worker imports connect to HMR in dev. Only its empty keepalive may leave the page.
    socket.on('framesent', ({ payload }) => {
      if (!vite || payload !== '{"type":"ping"}') unexpected.push(`WebSocket frame to ${url.origin}`);
    });
  });
  return unexpected;
}

for (const format of ['jpg', 'png'] as const) {
  test(`a guest exports selected PDF pages as ${format.toUpperCase()} images without uploading the PDF`, async ({ page }) => {
    const pdf = await PDFDocument.create();
    pdf.addPage([240, 360]);
    pdf.addPage([300, 200]);
    await page.goto(`/pdf-tools/pdf-to-${format}/`);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const requests = watchFileTraffic(page);
    await pick(page, 'Choose PDF', [{ name: 'local-only.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) }]);
    await page.getByLabel('Pages to export').fill('2,1');
    await page.getByRole('button', { name: `Convert to ${format.toUpperCase()}` }).click();
    const links = page.getByRole('link', { name: new RegExp(`Download ${format.toUpperCase()}`) });
    await expect(links).toHaveCount(2);
    const result = await download(page, links.first());
    expect(result.name).toBe(`local-only-page-2.${format}`);
    if (format === 'jpg') {
      const image = jpeg.decode(result.bytes);
      expect([image.width, image.height]).toEqual([600, 400]);
    } else {
      expect([...result.bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
      const png = await page.evaluate(async (bytes) => {
        const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
        try { return [bitmap.width, bitmap.height]; } finally { bitmap.close(); }
      }, [...result.bytes]);
      expect(png).toEqual([600, 400]);
    }
    expect(requests).toEqual([]);
  });
}

test('a guest extracts the original JPEG bytes when an image resource is supported', async ({ page }) => {
  const original = jpeg.encode({ width: 24, height: 16, data: Buffer.alloc(24 * 16 * 4, 128) }).data;
  const png = await readFile(new URL('./fixtures/red-and-transparent.png', import.meta.url));
  const pdf = await PDFDocument.create();
  const jpgImage = await pdf.embedJpg(new Uint8Array(original));
  const pngImage = await pdf.embedPng(new Uint8Array(png));
  for (let index = 0; index < 2; index += 1) {
    const sheet = pdf.addPage([120, 120]);
    sheet.drawImage(jpgImage);
    sheet.drawImage(pngImage);
  }
  await page.goto('/pdf-tools/extract-pdf-images/');
  await pick(page, 'Choose PDF', [{ name: 'report.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) }]);
  await page.getByRole('button', { name: 'Extract JPEGs' }).click();
  const link = page.getByRole('link', { name: /Download JPG/ });
  await expect(link).toHaveCount(1);
  const result = await download(page, link);
  expect(result.name).toBe('report-image-1.jpg');
  expect(result.bytes).toEqual(original);
});

test('extract-images landing explains supported JPEGs, and a text-only PDF gets page-render guidance', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/pdf-tools/extract-pdf-images/');
  await expect(page).toHaveTitle('Pull Photos from a PDF — Save Each JPEG | Scribbleminds');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /original stored quality/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Extract Images from PDF');
  await expect(page.locator('.tool-example, [href^="/examples/"], [src^="/examples/"]')).toHaveCount(0);
  await expect(page.getByText('The tool copies photos the PDF stores as JPEGs.', { exact: false })).toBeVisible();
  for (const format of ['jpg', 'png']) {
    await expect(page.locator('#whole-page-instead').locator('..').locator(`a[href="/pdf-tools/pdf-to-${format}/"]`).first()).toBeVisible();
  }
  const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const [, faq] = jsonLd['@graph'];
  expect(faq.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
    await page.locator('.faq-item summary').allTextContents().then((values) => values.map((value) => value.trim())),
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await page.goto('/app/extract-pdf-images/');
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);

  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  pdf.addPage([240, 360]).drawText('Text only, no stored JPEG.', { x: 24, y: 240, font });
  await page.goto('/pdf-tools/extract-pdf-images/');
  await pick(page, 'Choose PDF', [{ name: 'text-only.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) }]);
  await page.getByRole('button', { name: 'Extract JPEGs' }).click();
  await expect(page.locator('[data-error]')).toContainText('No supported JPEG images were found');
});

test('crop controls reflow on a small phone and trim the visible edges of a rotated page', async ({ page, isMobile }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const pdf = await PDFDocument.create();
  pdf.addPage([240, 360]).setRotation(degrees(90));
  await page.goto('/pdf-tools/crop-pdf-pages/');
  await pick(page, 'Choose PDF', [{ name: 'rotated.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) }]);
  const selection = page.getByRole('checkbox', { name: 'Select page 1' });
  if (isMobile) await selection.tap();
  else await selection.press('Space');
  await expect(selection).toBeChecked();
  await page.getByRole('spinbutton', { name: 'Top (%)' }).fill('10');
  await page.getByRole('spinbutton', { name: 'Left (%)' }).fill('25');
  await expect(page.getByRole('img', { name: 'Preview of page 1' })).toBeVisible();
  await expect(page.locator('[data-crop-mask]')).toBeVisible();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(page.getByText('125%', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.setViewportSize({ width: 740, height: 390 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(740);
  await page.getByRole('button', { name: 'Crop selected pages' }).click();
  const result = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  expect(await readPages(result.bytes)).toEqual([{ text: [], rotation: 90, box: [24, 90, 240, 360] }]);
});

test('cropping a selected page leaves its hidden text recoverable', async ({ page }) => {
  const pdf = await PDFDocument.create();
  const first = pdf.addPage([240, 360]);
  first.drawText('Hidden header', { x: 24, y: 325, size: 14 });
  first.drawText('Kept text', { x: 24, y: 180, size: 14 });
  pdf.addPage([240, 360]);

  await page.goto('/pdf-tools/crop-pdf-pages/');
  await expect(page).toHaveTitle('Crop PDF Pages — Trim Margins on Selected Pages | Scribbleminds');
  await expect(page.locator('.tool-example, [href^="/examples/"], [src^="/examples/"]')).toHaveCount(0);
  await pick(page, 'Choose PDF', [{ name: 'synthetic.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) }]);
  await page.getByRole('checkbox', { name: 'Select page 1' }).check();
  await page.getByRole('spinbutton', { name: 'Top (%)' }).fill('20');
  await page.getByRole('button', { name: 'Crop selected pages' }).click();
  const result = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  expect(result.name).toBe('synthetic-cropped.pdf');
  const pages = await readPages(result.bytes);
  expect(pages.map(({ box }) => box)).toEqual([[0, 0, 240, 288], [0, 0, 240, 360]]);
  expect(pages[0].text).toEqual(['Kept text']);

  const restored = await PDFDocument.load(result.bytes);
  restored.getPage(0).setCropBox(0, 0, 240, 360);
  const [restoredPage] = await readPages(Buffer.from(await restored.save()));
  expect(restoredPage.text).toContain('Hidden header');
});

test('crop handles work from the keyboard and warn before over-constrained runs', async ({ page, isMobile }) => {
  const pdf = await PDFDocument.create();
  pdf.addPage([240, 360]);
  pdf.addPage([240, 360]);
  await page.goto('/pdf-tools/crop-pdf-pages/');
  const origin = new URL(page.url()).origin;
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (!request.url().startsWith(origin) || request.method() !== 'GET' || request.postDataBuffer()) {
      uploads.push(request.url());
    }
  });
  await pick(page, 'Choose PDF', [{ name: 'keyboard.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) }]);
  for (const name of ['Select page 1', 'Select page 2']) {
    const box = page.getByRole('checkbox', { name });
    if (isMobile) await box.tap();
    else await box.press('Space');
  }

  const topHandle = page.getByRole('button', { name: /Crop handle top edge/ });
  await page.getByRole('spinbutton', { name: 'Top (%)' }).fill('5');
  await expect(topHandle).toBeVisible();
  await topHandle.focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('spinbutton', { name: 'Top (%)' })).toHaveValue('6');
  await page.keyboard.press('Shift+ArrowDown');
  await expect(page.getByRole('spinbutton', { name: 'Top (%)' })).toHaveValue('11');
  await page.keyboard.press('ArrowUp');
  await expect(page.getByRole('spinbutton', { name: 'Top (%)' })).toHaveValue('10');
  await expect(page.locator('[data-crop-kept]')).toContainText('Kept area: 100% wide');
  await expect(page.locator('[data-crop-summary]')).toContainText('Will crop 2 of 2 pages by 10% top');

  await page.getByRole('spinbutton', { name: 'Bottom (%)' }).fill('91');
  await expect(page.locator('[data-crop-warning]')).toContainText('reduce a margin');
  await page.getByRole('spinbutton', { name: 'Bottom (%)' }).fill('10');
  await expect(page.locator('[data-crop-warning]')).toBeHidden();

  await page.getByRole('button', { name: 'Crop selected pages' }).click();
  const result = await download(page, page.getByRole('link', { name: /Download PDF/ }));
  expect(result.name).toBe('keyboard-cropped.pdf');
  expect(await readPages(result.bytes)).toEqual([
    { text: [], rotation: 0, box: [0, 36, 240, 324] },
    { text: [], rotation: 0, box: [0, 36, 240, 324] },
  ]);
  await expect(page.locator('[data-crop-applied]')).toContainText('Cropped 2 pages by 10% top');
  expect(uploads).toEqual([]);
});

test('organizer single-PDF results expose Export As, Print, Delete, and icon-tile continue links without 320px overflow', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/app/merge-pdf/');
  await pick(page, 'Choose PDFs', [
    await sourcePdf('a.pdf', ['One']),
    await sourcePdf('b.pdf', ['Two']),
  ]);
  await page.getByRole('button', { name: 'Merge PDFs' }).click();

  const results = page.locator('[data-results]');
  const secondaryRow = results.locator('.editor-secondary-row');
  await expect(secondaryRow).toBeVisible();
  await expect(secondaryRow.getByRole('button', { name: 'Export As' })).toBeVisible();
  await expect(secondaryRow.getByRole('button', { name: /Print result/ })).toBeVisible();
  await expect(secondaryRow.getByRole('button', { name: 'Delete result' })).toBeVisible();

  // Export As menu opens with JPG and PNG items and fits cleanly inside 320px.
  await secondaryRow.getByRole('button', { name: 'Export As' }).click();
  const menu = secondaryRow.locator('[data-compress-export-menu]');
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'Image (.jpg)' })).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: 'Image (.png)' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  // Export As PNG downloads a ZIP for the 2-page merged PDF.
  const [exported] = await Promise.all([
    page.waitForEvent('download'),
    menu.getByRole('menuitem', { name: 'Image (.png)' }).click(),
  ]);
  expect(exported.suggestedFilename()).toMatch(/merged.*png-pages\.zip$/);

  // Icon-tile continue links preserve accessible names and app routes.
  const continueNav = results.locator('.pdf-result-continue');
  await expect(continueNav.locator('.pdf-continue-tile svg')).toHaveCount(3);
  await expect(continueNav.getByRole('link', { name: 'Reorder pages' })).toHaveAttribute('href', '/app/organize-pdf/');

  // Delete icon triggers Start over, clearing results and hiding the export row.
  await secondaryRow.getByRole('button', { name: 'Delete result' }).click();
  await expect(results).toBeHidden();
  await expect(secondaryRow).toBeHidden();
  await expect(page.getByRole('button', { name: 'Choose PDFs', exact: true })).toBeVisible();
});

test('extract-pdf-pages separate mode promotes Download all (.zip) and keeps per-file links compact', async ({ page }) => {
  await page.goto('/app/extract-pdf-pages/');
  await pick(page, 'Choose PDF', [await sourcePdf('deck.pdf', ['Alpha', 'Beta', 'Gamma'])]);
  await page.getByRole('checkbox', { name: 'Select page 1' }).check();
  await page.getByRole('checkbox', { name: 'Select page 3' }).check();
  await page.getByRole('radio', { name: /Separate PDF for each chosen page/ }).check();
  await page.getByRole('button', { name: 'Extract selected pages' }).click();

  const results = page.locator('[data-results]');
  await expect(results).toBeVisible();
  const zipBtn = results.locator('.pdf-result-zip button');
  await expect(zipBtn).toBeVisible();
  await expect(zipBtn).toHaveClass(/\bbutton\b/);
  await expect(zipBtn).not.toHaveClass(/\bsecondary\b/);

  const fileLinks = results.locator('[data-downloads] a');
  await expect(fileLinks).toHaveCount(2);
  await expect(fileLinks.nth(0)).toHaveClass(/\bbutton\b/);
  await expect(fileLinks.nth(0)).toHaveClass(/\bsecondary\b/);
  await expect(fileLinks.nth(1)).toHaveClass(/\bsecondary\b/);

  // Single-PDF Export As / Print / Delete row stays hidden for multi-file outputs.
  await expect(results.locator('.editor-secondary-row')).toBeHidden();
});
