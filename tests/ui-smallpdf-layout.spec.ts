import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const pngFixture = fileURLToPath(new URL('./fixtures/red-and-transparent.png', import.meta.url));

async function readPdfText(bytes: Uint8Array) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await task.promise;
    const pages: string[] = [];
    for (let index = 1; index <= pdf.numPages; index += 1) {
      const content = await (await pdf.getPage(index)).getTextContent();
      pages.push(content.items.flatMap((item) => 'str' in item && item.str.trim() ? [item.str] : []).join(' '));
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

function trackUploads(page: Page) {
  const uploads: string[] = [];
  const origin = new URL(page.url()).origin;
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return;
    if (request.method() !== 'GET' || url.origin !== origin || request.postDataBuffer()) {
      uploads.push(`${request.method()} ${request.url()}`);
    }
  });
  return uploads;
}

test('universal PDF Converter handles TXT, PNG, and PDF conversions locally', async ({ page }) => {
  await page.goto('/pdf-tools/pdf-converter/');
  const uploads = trackUploads(page);

  // 1. TXT -> PDF
  let picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose file' }).click();
  await (await picker).setFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('Universal converter check.') });
  await page.getByRole('button', { name: 'Convert file' }).click();
  let dl = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download converted file notes\.pdf/ }).click();
  const txtPdfBytes = await readFile((await (await dl).path())!);
  expect((await readPdfText(txtPdfBytes)).join(' ')).toContain('Universal converter check.');

  // 2. PNG -> PDF
  await page.getByRole('button', { name: 'Reset tool' }).click();
  picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose file' }).click();
  await (await picker).setFiles(pngFixture);
  await page.getByRole('button', { name: 'Convert file' }).click();
  dl = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download converted file red-and-transparent\.pdf/ }).click();
  const imgPdfBytes = await readFile((await (await dl).path())!);
  expect(await readPdfText(imgPdfBytes)).toHaveLength(1);

  // 3. PDF -> PNG
  await page.getByRole('button', { name: 'Reset tool' }).click();
  const sourcePdf = await PDFDocument.create();
  sourcePdf.addPage([240, 320]);
  picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose file' }).click();
  await (await picker).setFiles({ name: 'sample.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await sourcePdf.save()) });
  await page.locator('[data-panel="pdf"] [data-format-value="png"]').click();
  await page.getByRole('button', { name: 'Convert file' }).click();
  dl = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download converted file sample-page-1\.png/ }).click();
  const pngBytes = await readFile((await (await dl).path())!);
  expect([...pngBytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);

  expect(uploads).toEqual([]);
});

test('PDF Converter opens Smallpdf-style workspace after upload', async ({ page }) => {
  await page.goto('/pdf-tools/pdf-converter/');
  await expect(page.locator('.site-header [data-app-reset]')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Upload again' })).toBeHidden();

  const sourcePdf = await PDFDocument.create();
  sourcePdf.addPage([240, 320]).drawText('Workspace UI check', { x: 40, y: 200, size: 14 });
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose file' }).click();
  await (await picker).setFiles({
    name: 'workspace.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await sourcePdf.save()),
  });
  await expect(page.locator('.converter-workspace')).toBeVisible();
  await expect(page.locator('.site-header').getByRole('button', { name: 'Reset tool' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Upload again' })).toBeVisible();
  await expect(page.locator('[data-converter-meta]')).toContainText('workspace.pdf');
  await expect(page.locator('[data-panel="pdf"]')).toBeVisible();
  await expect(page.locator('[data-panel="pdf"] .converter-tile[aria-pressed="true"]')).toHaveCount(1);
  await expect(page.locator('body')).toHaveClass(/tool-workspace-active/);
  await page.locator('[data-format-value="png"]').click();
  await expect(page.locator('select[name="pdf-output"]')).toHaveValue('png');

  const reupload = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Upload again' }).click();
  await (await reupload).setFiles({ name: 'next.txt', mimeType: 'text/plain', buffer: Buffer.from('Second upload.') });
  await expect(page.locator('[data-converter-meta]')).toContainText('next.txt');
  await expect(page.locator('[data-converter-heading]')).toHaveText('Settings');
  await expect(page.locator('[data-panel]:visible')).toHaveCount(0);

  await page.getByRole('button', { name: 'Reset tool' }).click();
  await expect(page.locator('.converter-workspace')).toBeHidden();
  await expect(page.locator('body')).toHaveClass(/tool-workspace-active/);
  await expect(page.locator('body')).toHaveClass(/app-empty/);
  await expect(page.locator('.tool-marketing-stack')).toBeHidden();
  await expect(page.locator('.site-footer')).toBeHidden();
  await expect(page.locator('.site-header .app-header-title')).toHaveText('PDF Converter');
  await expect(page.locator('.site-header [data-app-reset]')).toBeHidden();
  await expect(page.locator('.hero-controls')).toBeVisible();
  await expect(page.locator('select[name="pdf-output"]')).toHaveValue('jpg');
});

test('image tools open a separate workspace screen after upload', async ({ page, isMobile }) => {
  await page.goto('/image-tools/png-to-jpg/');
  await expect(page.locator('.tool-marketing-stack')).toBeVisible();
  await expect(page.locator('[data-generic-workspace]')).toBeHidden();
  await expect(page.locator('.site-header [data-app-reset]')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Upload again' })).toBeHidden();

  await page.locator('input[type=file]').setInputFiles(pngFixture);
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  await expect(page.locator('[data-generic-meta]')).toContainText('red-and-transparent.png');
  await expect(page.locator('[data-generic-preview] img')).toBeVisible();
  await expect(page.locator('body')).toHaveClass(/tool-workspace-active/);
  await expect(page.locator('.tool-marketing-stack')).toBeHidden();
  await expect(page.locator('.tool-hero-shell .hero-controls')).toBeHidden();

  // Second screen sits clear of the left rail and fills the remaining width.
  const workspaceBox = await page.locator('[data-generic-workspace]').boundingBox();
  const viewport = page.viewportSize();
  const railOffset = isMobile ? 0 : 76;
  expect(workspaceBox!.x).toBeGreaterThanOrEqual(railOffset);
  expect(workspaceBox!.width).toBeGreaterThan(viewport!.width - railOffset - 48);
  const resetBox = await page.locator('[data-app-reset]').boundingBox();
  const zoomOutBox = await page.locator('[data-zoom-out]').boundingBox();
  expect(zoomOutBox!.x).toBe(resetBox!.x);
  expect(zoomOutBox!.width).toBe(resetBox!.width);

  // App-style header: reset button + tool title, with no Open app action, Tools menu, or footer.
  await expect(page.locator('.site-header .desktop-nav')).toBeHidden();
  await expect(page.locator('.site-header .mobile-nav')).toBeHidden();
  await expect(page.locator('.site-header [data-tools-menu]')).toBeHidden();
  await expect(page.locator('.site-footer')).toBeHidden();
  await expect(page.locator('.converter-workspace-top')).toHaveCount(0);
  const headerBox = await page.locator('.site-header').boundingBox();
  expect(headerBox!.x).toBe(isMobile ? 0 : 76);
  expect(headerBox!.width).toBeGreaterThan((isMobile ? viewport!.width : viewport!.width - 76) - 2);
  await expect(page.locator('.site-header').getByRole('button', { name: 'Reset tool' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Upload again' })).toBeVisible();
  await expect(page.locator('.site-header .app-header-title')).toHaveText('Convert PNG to JPG');
  await expect(page.locator('.site-header .header-action')).toHaveCount(0);

  // Upload again replaces the file right inside the second screen.
  const uploadAgainPicker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Upload again' }).click();
  await (await uploadAgainPicker).setFiles({
    name: 'replacement.png',
    mimeType: 'image/png',
    buffer: await readFile(pngFixture),
  });
  await expect(page.locator('[data-generic-meta]')).toContainText('replacement.png');

  // Zoom controls scale the preview and report the level.
  await expect(page.locator('[data-zoom-label]')).toHaveText('100%');
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(page.locator('[data-zoom-label]')).toHaveText('125%');
  expect(await page.locator('[data-generic-preview]').evaluate(stage =>
    getComputedStyle(stage).maxHeight === 'none' && stage.scrollHeight <= stage.clientHeight + 1,
  )).toBe(true);
  await page.getByRole('button', { name: 'Fit to width' }).click();
  await expect(page.locator('[data-zoom-label]')).toHaveText('100%');

  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Convert PNG to JPG', exact: true }).click();
  await page.getByRole('link', { name: 'Download JPG replacement.jpg' }).click();
  await readFile((await (await dl).path())!);

  await page.getByRole('button', { name: 'Reset tool' }).click();
  await expect(page.locator('[data-generic-workspace]')).toBeHidden();
  await expect(page.locator('body')).toHaveClass(/tool-workspace-active/);
  await expect(page.locator('body')).toHaveClass(/app-empty/);
  await expect(page.locator('.tool-marketing-stack')).toBeHidden();
  await expect(page.locator('.site-footer')).toBeHidden();
  await expect(page.locator('.site-header .app-header-title')).toHaveText('Convert PNG to JPG');
  await expect(page.locator('.site-header [data-app-reset]')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Upload again' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Choose PNG' })).toBeVisible();
  if (!isMobile) {
    await expect(page.locator('.workspace-rail')).toBeVisible();
  }

  // Selecting a file from the empty app screen opens the loaded workspace again.
  await page.locator('input[type=file]').setInputFiles(pngFixture);
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  await expect(page.locator('body')).not.toHaveClass(/app-empty/);
  await expect(page.locator('.site-header [data-app-reset]')).toBeVisible();
});

test('PDF previews paginate, zoom, and scroll with the document', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  const sourcePdf = await PDFDocument.create();
  for (let index = 0; index < 3; index += 1) {
    sourcePdf.addPage([240, 320]).drawText(`Workspace page ${index + 1}`, { x: 40, y: 200, size: 14 });
  }
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF' }).click();
  await (await picker).setFiles({
    name: 'three-pages-with-a-very-long-descriptive-name-for-testing-truncation.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await sourcePdf.save()),
  });
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  const toolbar = page.locator('[data-generic-preview] .preview-toolbar');
  await expect(toolbar).not.toContainText('3 pages');
  await expect(toolbar.getByRole('button', { name: 'Upload again' })).toBeVisible();
  const filename = toolbar.locator('[data-generic-meta]');
  await expect(filename).toHaveAttribute('title', 'three-pages-with-a-very-long-descriptive-name-for-testing-truncation.pdf');
  expect(await filename.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
  await expect(page.locator('[data-generic-preview] .preview-page')).toHaveCount(3);
  const offsets = await page.locator('.preview-toolbar').evaluate((bar) => {
    const column = bar.closest('.converter-preview')!.getBoundingClientRect();
    const rect = bar.getBoundingClientRect();
    return [rect.left - column.left, rect.top - column.top, column.right - rect.right];
  });
  // Only the column's one-pixel border may separate the toolbar from its edges.
  for (const offset of offsets) expect(Math.abs(offset)).toBeLessThanOrEqual(1);
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(page.locator('[data-zoom-label]')).toHaveText('125%');
  for (const zoom of ['150%', '200%']) {
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await expect(page.locator('[data-zoom-label]')).toHaveText(zoom);
  }
  const last = page.locator('.preview-page figcaption').last();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  expect(await page.locator('[data-generic-preview]').evaluate(stage =>
    stage.scrollHeight <= stage.clientHeight + 1 && stage.scrollTop === 0,
  )).toBe(true);
});

test('workspace rail expands tool lists on click and closes with the panel button', async ({ page, isMobile }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  const sourcePdf = await PDFDocument.create();
  sourcePdf.addPage([200, 200]);
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF' }).click();
  await (await picker).setFiles({
    name: 'rail.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await sourcePdf.save()),
  });
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  if (isMobile) {
    await expect(page.locator('.workspace-rail')).toBeHidden();
    return;
  }
  const rail = page.locator('.workspace-rail');
  await expect(rail).toBeVisible();
  const railBox = await rail.boundingBox();
  expect(railBox!.y).toBe(0);
  await expect(rail.getByRole('link', { name: 'Scribbleminds home' })).toHaveAttribute('href', /\/app\/$/);
  for (const id of ['pdf', 'image', 'files', 'security', 'text', 'data', 'developer', 'utilities', 'design', 'business', 'social', 'media', 'career']) {
    await expect(rail.locator(`[data-category="${id}"] summary`)).toBeVisible();
  }
  const pdfGroup = rail.locator('[data-category="pdf"]');
  const pdfSummary = pdfGroup.locator('summary');
  await expect(pdfSummary).toHaveAttribute('aria-current', 'page');
  await expect(pdfSummary).toHaveAttribute('aria-expanded', 'false');
  await expect(rail.getByRole('link', { name: 'More', exact: true })).toHaveCount(0);

  const pdfPanel = pdfGroup.locator('.rail-panel');
  await pdfSummary.hover();
  await expect(pdfPanel).toBeHidden();
  await pdfSummary.focus();
  await expect(pdfPanel).toBeHidden();

  await pdfSummary.click();
  await expect(pdfSummary).toHaveAttribute('aria-expanded', 'true');
  await expect(pdfPanel).toBeVisible();
  await expect(pdfPanel).toHaveCSS('background-color', await rail.evaluate(el => getComputedStyle(el).backgroundColor));
  expect((await pdfPanel.boundingBox())!.x).toBe(railBox!.x + railBox!.width);
  const currentTool = pdfPanel.getByRole('link', { name: 'Compress PDF', exact: true });
  await expect(currentTool).toHaveAttribute('aria-current', 'page');
  const currentIcon = currentTool.locator('img');
  await expect(currentIcon).toHaveAttribute('src', /\/icons\/tools\/compress-pdf\.svg/);
  await expect.poll(() => currentIcon.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(pdfPanel.locator('ul a > img')).toHaveCount(await pdfPanel.locator('ul a').count());
  for (const item of [pdfSummary, currentTool]) {
    await expect(item).toHaveCSS('background-color', 'rgb(38, 84, 236)');
    await expect(item).toHaveCSS('color', 'rgb(255, 255, 255)');
    await expect(item).toHaveCSS('font-weight', '700');
    await expect(item).toHaveCSS('border-radius', '10px');
    await expect(item).toHaveCSS('box-shadow', 'none');
  }
  await expect(pdfSummary.locator('svg')).toHaveCSS('stroke', 'rgb(255, 255, 255)');
  const close = pdfPanel.getByRole('button', { name: /Close PDF tools/i });
  await close.scrollIntoViewIfNeeded();
  const tools = pdfPanel.getByRole('list');
  await tools.evaluate(list => { list.scrollTop = list.scrollHeight; });
  expect(await tools.evaluate(list => list.scrollTop)).toBeGreaterThan(0);
  await expect(close).toBeInViewport();

  const imageGroup = rail.locator('[data-category="image"]');
  const imageSummary = imageGroup.locator('summary');
  const imagePanel = imageGroup.locator('.rail-panel');
  await imageSummary.hover();
  await expect(imagePanel).toBeHidden();
  await expect(pdfPanel).toBeVisible();
  await expect(imageSummary).toHaveCSS('background-color', 'rgba(255, 255, 255, 0.08)');
  await expect(imageSummary).toHaveCSS('border-radius', '10px');
  await imageSummary.click();
  await expect(pdfPanel).toBeHidden();
  const resizeTool = imagePanel.getByRole('link', { name: 'Resize image', exact: true });
  await expect(resizeTool).toBeVisible();
  await expect(imageSummary).toHaveCSS('background-color', 'rgba(255, 255, 255, 0.1)');
  await expect(imageSummary).toHaveCSS('border-radius', '10px');
  await expect(pdfSummary).toHaveCSS('background-color', 'rgb(38, 84, 236)');
  await expect(resizeTool.locator('img')).toHaveAttribute('src', /\/icons\/tools\/resize-image\.svg/);
  await page.locator('.site-header .app-header-title').hover();
  await expect(imagePanel).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(imagePanel).toBeHidden();
  await expect(imageSummary).toBeFocused();

  await pdfSummary.press('Enter');
  await expect(pdfPanel).toBeVisible();
  await close.click();
  await expect(pdfPanel).toBeHidden();
  await expect(pdfSummary).toHaveAttribute('aria-expanded', 'false');
  await expect(pdfSummary).toBeFocused();

  await pdfSummary.press('Space');
  await expect(pdfPanel).toBeVisible();
  await pdfPanel.getByRole('link', { name: 'PDF Header & Footer Stamp', exact: false }).click();
  await expect(page).toHaveURL('/app/pdf-header-footer/');

  await page.goto('/app/');
  await pdfSummary.click();
  await expect(pdfPanel).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search tools' }).click();
  await expect(pdfPanel).toBeHidden();
});

test('app workspace lists every tool in card grids inside the app shell', async ({ page, isMobile }) => {
  await page.goto('/app/');
  const openAppAction = page.locator('.site-header .header-action');
  await expect(openAppAction).toHaveCount(0);
  await expect(page.locator('.site-header [data-tools-menu]')).toBeHidden();
  await expect(page.locator('.site-header [data-app-reset]')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Upload again' })).toHaveCount(0);
  await expect(page.locator('.site-header .app-header-title')).toHaveText('Home');
  await expect(page.locator('.site-footer')).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Most Popular PDF Tools', level: 2 })).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'More tools' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Browse by category' })).toHaveCount(0);
  const heroLayout = await page.locator('.app-directory-heading').evaluate((header) => {
    const box = header.getBoundingClientRect();
    const title = header.querySelector('h1')!.getBoundingClientRect();
    const search = header.querySelector('.search-field--catalog')!.getBoundingClientRect();
    const center = (rect: DOMRect) => rect.left + rect.width / 2;
    return {
      centered: [title, search].every((rect) => Math.abs(center(rect) - center(box)) < 2),
      stacked: title.bottom <= search.top,
      overflow: document.documentElement.scrollWidth > window.innerWidth,
    };
  });
  expect(heroLayout).toEqual({ centered: true, stacked: true, overflow: false });
  const filters = page.getByRole('group', { name: 'Filter tools' });
  await expect(filters).toBeVisible();
  await expect(filters).toHaveCSS('border-bottom-color', 'rgb(200, 210, 226)');
  await expect(filters.getByRole('button', { name: 'Popular', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(filters.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
  if (!isMobile) {
    for (const label of ['PDF', 'Image', 'Text', 'Developer']) {
      await expect(filters.getByRole('button', { name: label, exact: true })).toBeVisible();
    }
    await filters.getByRole('button', { name: 'Image', exact: true }).click();
    await expect(filters.getByRole('button', { name: 'Image', exact: true })).toHaveAttribute('aria-pressed', 'true');
  } else {
    await filters.getByLabel('Filter by category').selectOption('Image tools');
  }
  await expect(page.getByRole('heading', { name: 'Image tools', level: 2 })).toBeVisible();
  await expect(page.locator('#app-grid').getByRole('link', { name: 'Compress image', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show more tools' })).toBeVisible();
  await page.getByRole('button', { name: 'Show more tools' }).click();
  expect(await page.locator('#app-grid .app-card').count()).toBeGreaterThan(24);
  await filters.getByLabel('Filter by category').selectOption('Security & Privacy tools');
  await expect(page.getByRole('heading', { name: 'Security & Privacy tools', level: 2 })).toBeVisible();
  await filters.getByRole('button', { name: 'Popular', exact: true }).click();
  await expect(filters.getByRole('button', { name: 'Popular', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const saveMerge = page.locator('#app-grid [data-slug="merge-pdf"] [data-save]');
  await saveMerge.click();
  await expect(saveMerge).toHaveAttribute('aria-pressed', 'true');
  await filters.getByRole('button', { name: 'Saved', exact: true }).click();
  await expect(page.locator('#app-grid').getByRole('link', { name: 'Merge PDFs', exact: true })).toBeVisible();
  await page.locator('#app-grid [data-slug="merge-pdf"] [data-save]').click();
  await expect(page.locator('[data-no-results]')).toBeVisible();
  await filters.getByRole('button', { name: 'Popular', exact: true }).click();
  const search = page.getByRole('searchbox', { name: 'Search tools' });
  await search.fill('resize image');
  await expect(page.locator('#app-grid').getByRole('link', { name: 'Resize image', exact: true })).toBeVisible();
  await expect(page.locator('#app-grid').getByRole('link', { name: 'Resize image', exact: true })).toHaveAttribute('href', '/app/resize-image/');
  await page.getByRole('button', { name: 'Clear search', exact: true }).click();
  await expect(filters.getByRole('button', { name: 'Popular', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const cards = page.locator('.app-grid .app-card');
  expect(await cards.count()).toBeGreaterThanOrEqual(20);
  await expect(page.locator('.app-glyph').first()).toHaveCSS('border-radius', '0px');
  const brokenIcons = await page.locator('.app-glyph').evaluateAll(async (imgs) => {
    const wait = (img: HTMLImageElement) => (img.complete ? Promise.resolve() : new Promise((r) => {
      img.addEventListener('load', r, { once: true });
      img.addEventListener('error', r, { once: true });
      // Verify every asset, including icons the browser defers until scrolling.
      img.loading = 'eager';
    }));
    await Promise.all((imgs as HTMLImageElement[]).map(wait));
    return (imgs as HTMLImageElement[])
      .filter((img) => !img.complete || img.naturalWidth === 0)
      .map((img) => img.getAttribute('src'));
  });
  expect(brokenIcons).toEqual([]);
  if (isMobile) {
    await expect(page.locator('.workspace-rail')).toBeHidden();
    await page.getByLabel('Workspace menu').click();
    const navigation = page.getByRole('navigation', { name: 'Workspace navigation' });
    await expect(navigation.getByRole('link', { name: 'All tools' })).toHaveAttribute('href', '/app/');
    await expect(navigation).toBeVisible();
    await page.getByLabel('Workspace menu').press('Escape');
    await expect(navigation).toBeHidden();
    await page.goto('/app/');
  } else {
    const rail = page.locator('.workspace-rail');
    await expect(rail).toBeVisible();
    expect((await rail.boundingBox())!.y).toBe(0);
  }
  await page.locator('.app-grid').getByRole('link', { name: 'Merge PDFs', exact: true }).click();
  await expect(page).toHaveURL(/\/app\/merge-pdf\/$/);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  await expect(page.locator('body')).toHaveClass(/app-shell/);
  await expect(page.locator('body')).toHaveClass(/tool-workspace-active/);
  await expect(page.locator('body')).toHaveClass(/app-empty/);
  await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
  await expect(page.locator('.site-footer')).toBeHidden();
  await expect(page.locator('.site-header .app-header-title')).toHaveText('Merge PDFs');
  await expect(openAppAction).toHaveCount(0);
  await expect(page.locator('.site-header [data-app-reset]')).toBeHidden();

  const firstPdf = await PDFDocument.create();
  firstPdf.addPage([200, 200]);
  const secondPdf = await PDFDocument.create();
  secondPdf.addPage([200, 200]);
  const mergePicker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDFs' }).click();
  await (await mergePicker).setFiles([
    { name: 'one.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await firstPdf.save()) },
    { name: 'two.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await secondPdf.save()) },
  ]);
  await expect(page.locator('body')).not.toHaveClass(/app-empty/);
  await expect(openAppAction).toHaveCount(0);
  await expect(page.locator('.site-header').getByRole('button', { name: 'Reset tool' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add more files' })).toBeVisible();
  await page.getByRole('button', { name: 'Reset tool' }).click();
  await expect(page.locator('body')).toHaveClass(/app-empty/);
  await expect(page.getByRole('button', { name: 'Choose PDFs' })).toBeVisible();

  if (!isMobile) {
    const pdfRailGroup = page.locator('.workspace-rail [data-category="pdf"]');
    await pdfRailGroup.locator('summary').click();
    await pdfRailGroup.getByRole('link', { name: 'Compress PDF', exact: true }).click();
    await expect(page).toHaveURL(/\/app\/compress-pdf\/$/);
    await expect(page.locator('.site-header .app-header-title')).toHaveText('Compress PDF');
    await expect(page.locator('body')).toHaveClass(/app-empty/);

    await page.locator('.workspace-rail').getByRole('link', { name: 'Scribbleminds home' }).click();
    await expect(page).toHaveURL(/\/app\/$/);
    await expect(page.locator('.site-header .app-header-title')).toHaveText('Home');
    await expect(page.locator('.workspace-rail')).toBeVisible();
    await expect(page.locator('.site-footer')).toBeHidden();

    await page.locator('.workspace-rail').getByRole('link', { name: 'Scribbleminds home' }).click();
    await expect(page).toHaveURL(/\/app\/$/);
  }
});
test('tool page options move into the workspace screen after upload', async ({ page }) => {
  await page.goto('/image-tools/compress-image/');
  await page.locator('input[type=file]').setInputFiles(pngFixture);
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  await expect(page.locator('[data-generic-workspace] [data-option] input').first()).toBeVisible();
});

test('tool pages keep the picker first and match visible copy to structured data', async ({ page, isMobile }) => {
  for (const path of ['/pdf-tools/pdf-converter/', '/pdf-tools/merge-pdf/', '/pdf-tools/compress-pdf/', '/pdf-tools/split-pdf/', '/pdf-tools/pdf-to-jpg/', '/image-tools/png-to-jpg/', '/image-tools/compress-image/']) {
    await page.goto(path);
    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toBeVisible();
    await expect(page.locator('.trust-list')).toHaveCount(0);
    // Keep controls and validation beside the picker, before the reading section.
    const panelPosition = await page.evaluate(() => {
      const marketing = document.querySelector('.tool-marketing-stack');
      const panel = document.querySelector('.converter-workspace, .pdf-drawer');
      if (!marketing || !panel) return 'missing';
      return (marketing.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 ? 'after' : 'before';
    });
    expect(panelPosition).toBe('before');
    const optionsBeforeMarketing = await page.evaluate(() => {
      const options = document.querySelector('.tool-hero-options');
      const marketing = document.querySelector('.tool-marketing-stack');
      if (!options || !marketing) return true;
      return (options.compareDocumentPosition(marketing) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    });
    expect(optionsBeforeMarketing).toBe(true);
    await expect(page.locator('.tool-guide-content > section').first()).toBeVisible();
    await expect(page.locator('.tool-section-links')).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'On this tool page' })).toHaveCount(0);
    await expect(page.locator('.faq-item').first()).toBeVisible();
    // The original Compress PDF guide keeps its custom card artwork.
    if (path === '/pdf-tools/compress-pdf/') {
      await expect(page.locator('.tool-guide-content .tool-cards a')).toHaveCount(5);
      await expect(page.locator('.tool-guide-content .guides a')).toHaveCount(2);
    } else {
      await expect(page.locator('.landing-related a')).toHaveCount(3);
      expect(await page.locator('.landing-strengths li').count()).toBeLessThanOrEqual(6);
      await expect(page.locator('.landing-guides a')).toHaveCount(2);
      await expect(page.locator('.workspace-shot img')).toBeVisible();
    }
    await expect(page.locator('.guides-section')).toHaveCount(0);
    await expect(page.locator('.related-section')).toHaveCount(0);
    await expect(page.locator('.tool-directory')).toHaveCount(0);

    const jsonLd = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
    const [tool, faq] = jsonLd['@graph'];
    expect(tool).toMatchObject({
      '@type': 'WebApplication',
      name: await heading.innerText(),
      description: await page.locator('.sub-lead').innerText(),
      url: await page.locator('link[rel="canonical"]').getAttribute('href'),
      offers: { '@type': 'Offer', price: 0 },
    });
    expect(faq['@type']).toBe('FAQPage');
    expect(faq.mainEntity.map(({ name }: { name: string }) => name)).toEqual(
      await page.locator('.faq-item summary').allTextContents().then((values) => values.map((value) => value.trim())),
    );
    expect(faq.mainEntity.map(({ acceptedAnswer }: { acceptedAnswer: { text: string } }) => acceptedAnswer.text)).toEqual(
      await page.locator('.faq-answer p').allTextContents(),
    );
  }

  // Test FAQ accordion toggle + desktop Tools mega-menu
  await page.goto('/pdf-tools/pdf-converter/');
  const secondFaq = page.locator('.faq-item').nth(1);
  await expect(secondFaq).not.toHaveAttribute('open', '');
  await secondFaq.locator('summary').click();
  await expect(secondFaq).toHaveAttribute('open', '');

  if (!isMobile) {
    const toolsTrigger = page.locator('[data-tools-menu] > summary');
    await toolsTrigger.click();
    await expect(page.locator('[data-tools-menu]')).toHaveAttribute('open', '');
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-tools-menu]')).not.toHaveAttribute('open', '');
  }
});

test('tool landing pages omit On this page nav and back-to-tool links', async ({ page, isMobile }) => {
  await page.setViewportSize({ width: isMobile ? 320 : 1280, height: 720 });
  await page.goto('/image-tools/jpg-to-png/');
  const guide = page.locator('.tool-guide-content');
  await expect(page.locator('.tool-section-links')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'On this tool page' })).toHaveCount(0);
  await expect(guide.getByRole('link', { name: /back to tool/i })).toHaveCount(0);
  await expect(page.locator('#faq-title')).toHaveAttribute('tabindex', '-1');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(isMobile ? 320 : 1280);
});

test('merge and compression landing pages explain their actual outputs', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });

  await page.goto('/pdf-tools/merge-pdf/');
  await expect(page).toHaveTitle('Merge PDFs in the Order You Choose | Scribbleminds');
  await expect(page.locator('#instructions-title').locator('..')).toContainText('merged.pdf');
  await expect(page.locator('.tool-example, [href^="/examples/"], [src^="/examples/"]')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);

  await page.goto('/pdf-tools/compress-pdf/');
  await expect(page).toHaveTitle('Compress PDF — Compare Three Compression Levels | Scribbleminds');
  const levels = page.locator('#choose-level').locator('..').getByRole('article');
  await expect(levels.filter({ has: page.getByRole('heading', { name: 'Basic', exact: true }) })).toContainText(/selectable text/i);
  await expect(levels.filter({ has: page.getByRole('heading', { name: 'Moderate', exact: true }) })).toContainText('keeping searchable text');
  await expect(levels.filter({ has: page.getByRole('heading', { name: 'Strong', exact: true }) })).toContainText('Fine print');
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  for (const slug of ['merge-pdf', 'compress-pdf']) {
    await page.goto(`/app/${slug}/`);
    await expect(page.locator('.tool-marketing-stack')).toHaveCount(0);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /\bnoindex\b/);
  }
});

test('text workbench guidance matches its available controls', async ({ page }) => {
  await page.goto('/text-tools/word-count/');
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(main.getByRole('button', { name: 'Try sample' })).toHaveCount(0);
  await expect(main.locator('.howto-steps > li').first()).toBeVisible();
  await expect(main).not.toContainText('Optional Recipient-Only Sharing');
  await expect(main).not.toContainText('click Share privately');
});

test('guides index and articles render and link to working tools without 320px overflow', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /^Free tools for your files\./, level: 1 })).toBeVisible();
  await expect(page.locator('.hero-chips')).toHaveCount(0);
  await expect(page.locator('.hero-facts')).toHaveCount(0);
  await expect(page.locator('.directory-count')).toHaveCount(0);
  // Homepage is a tool finder only: no smart dropzone, launch CTA, trust/pillars, guides, or directory.
  await expect(page.locator('[data-smart-dropzone]')).toHaveCount(0);
  await expect(page.locator('.catalog-launch')).toHaveCount(0);
  await expect(page.locator('.catalog-trust')).toHaveCount(0);
  await expect(page.locator('.catalog-pillars')).toHaveCount(0);
  await expect(page.locator('.guides-section')).toHaveCount(0);
  await expect(page.locator('.tool-directory')).toHaveCount(0);
  await page.goto('/guides/');
  await expect(page.getByRole('heading', { name: 'File preparation guides', level: 1 })).toBeVisible();
  await page.getByRole('link', { name: 'How to Shrink a PDF Under Portal Upload Limits' }).click();
  await expect(page).toHaveURL(/\/guides\/compress-pdf-for-portal-limits\/$/);
  await page.getByRole('navigation', { name: 'On this page' }).getByRole('link', { name: 'Tools for this task' }).click();
  await expect(page).toHaveURL(/#guide-tools-title$/);
  await expect(page.getByRole('link', { name: 'Compress PDF' }).first()).toBeVisible();

  await page.setViewportSize({ width: 320, height: 568 });
  for (const path of ['/', '/app/', '/app/merge-pdf/', '/app/png-to-jpg/', '/pdf-tools/', '/image-tools/', '/pdf-tools/pdf-converter/', '/pdf-tools/merge-pdf/', '/guides/', '/guides/compress-pdf-for-portal-limits/']) {
    await page.goto(path);
    const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(noOverflow, `horizontal overflow for ${path} at 320px`).toBe(true);
  }
});

test('app and guide cards share a radius while workspace controls use smaller corners', async ({ page }) => {
  await page.goto('/app/');
  await expect(page.locator('.app-card').first()).toHaveCSS('border-radius', '12px');
  await page.goto('/guides/');
  await expect(page.locator('.guide-card').first()).toHaveCSS('border-radius', '12px');
  await page.goto('/app/csv-formatter/');
  for (const selector of ['.app-reset-btn', '.wb-textarea', '.wb-run-btn', 'select.wb-control']) {
    await expect(page.locator(selector).first()).toHaveCSS('border-radius', '8px');
  }
});

test('all select dropdowns and header dropdown triggers render at consistent 44px height', async ({ page, isMobile }) => {
  for (const path of ['/image-tools/resize-image/', '/pdf-tools/split-pdf/']) {
    await page.goto(path);
    if (path.endsWith('/split-pdf/')) {
      const pdf = await PDFDocument.create();
      pdf.addPage([200, 200]);
      await page.locator('input[type=file]').setInputFiles({
        name: 'split.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()),
      });
    } else {
      await page.locator('input[type=file]').setInputFiles(pngFixture);
    }
    await expect(page.locator('[data-generic-workspace]')).toBeVisible();
    const heights = await page.evaluate(() => ({
      selects: [...document.querySelectorAll<HTMLElement>('[data-generic-workspace] select')].filter((el) => el.offsetParent).map((el) => ({
        h: Math.round(el.getBoundingClientRect().height),
        radius: getComputedStyle(el).borderRadius,
      })),
      inputs: [...document.querySelectorAll<HTMLElement>('[data-generic-workspace] input:not([type=file]):not([type=checkbox])')].filter((el) => el.offsetParent).map((el) =>
        Math.round(el.getBoundingClientRect().height),
      ),
    }));
    expect(heights.selects.length).toBeGreaterThan(0);
    for (const s of heights.selects) {
      expect(s.h).toBe(44);
      expect(s.radius).toBe('8px');
    }
    for (const h of heights.inputs) expect(h).toBe(44);
  }

  await page.goto('/pdf-tools/pdf-converter/');
  await expect(page.locator('.hero-choose').first()).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  const heroRadii = await page.evaluate(() => {
    const choose = getComputedStyle(document.querySelector('.hero-choose')!);
    return {
      drop: getComputedStyle(document.querySelector('.tool-hero-drop')!).borderRadius,
      choose: choose.borderRadius,
      chooseBackground: choose.backgroundColor,
      chooseShadow: choose.boxShadow,
    };
  });
  expect(heroRadii.drop).toBe('0px');
  expect(heroRadii.choose).toBe('12px');
  expect(heroRadii.chooseBackground).toBe('rgb(255, 255, 255)');
  expect(heroRadii.chooseShadow).toContain('rgba(18, 29, 57, 0.08) 0px 1px 3px');

  await page.goto('/pdf-tools/images-to-pdf/');
  await page.locator('input[type=file]').first().setInputFiles(pngFixture);
  const paperHeights = await page.locator('.pdf-paper select').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
  expect(paperHeights.length).toBeGreaterThan(0);
  for (const h of paperHeights) expect(h).toBe(44);

  if (!isMobile) {
    await expect(page.locator('body')).toHaveClass(/tool-workspace-active/);
    await expect(page.locator('[data-tools-menu] > summary')).toBeHidden();
    await page.goto('/pdf-tools/images-to-pdf/');
    await page.locator('[data-tools-menu] > summary').click();
    const triggerHeight = await page.locator('[data-tools-menu] > summary').evaluate((el) => Math.round(el.getBoundingClientRect().height));
    const linkHeights = await page.locator('.mega-col a').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
    expect(triggerHeight).toBe(44);
    for (const h of linkHeights) expect(h).toBe(44);
  }
});

test('app crop-pdf-pages uses a 3-column studio with draggable crop handles and grid studios render thumbnails', async ({ page, isMobile }) => {
  const doc = await PDFDocument.create();
  doc.addPage([595, 842]).drawText('Crop page 1');
  doc.addPage([595, 842]).drawText('Crop page 2');
  const twoPagePdf = Buffer.from(await doc.save());

  await page.goto('/app/crop-pdf-pages/');
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'crop-test.pdf', mimeType: 'application/pdf', buffer: twoPagePdf,
  });

  await expect(page.locator('.pdf-crop-studio')).toBeVisible();
  await expect(page.locator('.pdf-thumb-rail .pdf-thumb-button')).toHaveCount(2);
  await expect(page.locator('.pdf-thumb-rail .pdf-thumb-button canvas')).toHaveCount(2);

  const mask = page.locator('[data-crop-mask]');
  await expect(mask).toBeHidden();
  await expect(page.locator('[data-crop-guide-hint]')).toContainText('Enter a margin above 0% to preview.');
  await page.locator('[data-margin="top"]').fill('10');
  await expect(mask).toBeVisible();
  await expect(page.locator('.pdf-crop-handle')).toHaveCount(8);
  await expect(page.locator('[data-crop-scope="all"]')).toBeChecked();

  const handle = page.locator('.pdf-crop-handle.handle-nw');
  await handle.scrollIntoViewIfNeeded();
  const handleBox = (await handle.boundingBox())!;
  expect(handleBox.width).toBeGreaterThanOrEqual(12);
  expect(handleBox.height).toBeGreaterThanOrEqual(12);

  await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(handleBox.x + 55, handleBox.y + 70, { steps: 6 });
  await page.mouse.up();

  const topMargin = Number(await page.locator('[data-margin="top"]').inputValue());
  const leftMargin = Number(await page.locator('[data-margin="left"]').inputValue());
  expect(topMargin).toBeGreaterThan(5);
  expect(leftMargin).toBeGreaterThan(5);

  if (!isMobile) {
    const floatingBottom = await page.locator('.pdf-floating-toolbar').evaluate((el) => el.getBoundingClientRect().bottom);
    const viewportHeight = await page.evaluate(() => window.innerHeight);
    expect(floatingBottom).toBeLessThanOrEqual(viewportHeight);
  }

  const sheet = page.locator('.pdf-stage [data-sheet]');
  const initialHeight = (await sheet.boundingBox())!.height;
  for (let step = 0; step < 4; step++) await page.locator('[data-zoom-in]').click();
  await expect(page.locator('[data-zoom]')).toHaveText('200%');
  await expect.poll(async () => (await sheet.boundingBox())!.height).toBeGreaterThan(initialHeight * 1.9);
  expect(await page.locator('.pdf-stage').evaluate(stage =>
    stage.scrollHeight <= stage.clientHeight + 1,
  )).toBe(true);

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Crop selected pages' }).click();
  await page.locator('[data-downloads] a').first().click();
  const croppedBytes = await readFile((await (await downloadPromise).path())!);
  const croppedDoc = await PDFDocument.load(croppedBytes);
  const firstCrop = croppedDoc.getPage(0).getCropBox();
  expect(firstCrop.width).toBeLessThan(580);
  expect(firstCrop.height).toBeLessThan(820);

  await page.getByRole('button', { name: 'Reset crop' }).click();
  await expect(page.locator('[data-margin="top"]')).toHaveValue('0');
  await expect(page.locator('[data-margin="left"]')).toHaveValue('0');

  await page.locator('[data-crop-scope="selected"]').check();
  await expect(page.locator('.pdf-thumb-rail input[type=checkbox]').nth(0)).toBeChecked();
  await expect(page.locator('.pdf-thumb-rail input[type=checkbox]').nth(1)).toBeChecked();
  await expect(page.locator('[data-status]')).toContainText('still selected');

  const noOverflowCrop = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(noOverflowCrop).toBe(true);

  await page.goto('/app/rotate-pdf-pages/');
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'rotate-test.pdf', mimeType: 'application/pdf', buffer: twoPagePdf,
  });
  await expect(page.locator('.pdf-grid-studio')).toBeVisible();
  await expect(page.locator('.pdf-thumb-grid .pdf-card-thumb canvas')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Save rotations' })).toBeVisible();

  await page.goto('/app/merge-pdf/');
  await page.locator('input[type=file]').first().setInputFiles([
    { name: 'merge-a.pdf', mimeType: 'application/pdf', buffer: twoPagePdf },
    { name: 'merge-b.pdf', mimeType: 'application/pdf', buffer: twoPagePdf },
  ]);
  await expect(page.locator('.pdf-thumb-grid .pdf-card-thumb img')).toHaveCount(2);
  await expect(page.locator('.pdf-add-card')).toBeVisible();

  await page.goto('/app/protect-pdf/');
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'protect.pdf', mimeType: 'application/pdf', buffer: twoPagePdf,
  });
  const pwd = page.getByLabel('Open password', { exact: true });
  const confirm = page.getByLabel('Confirm password', { exact: true });
  await pwd.fill('secret-123');
  await confirm.fill('secret-123');
  await expect(pwd).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Reveal characters' }).first().click();
  await expect(pwd).toHaveAttribute('type', 'text');
  await expect(confirm).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Mask characters' }).first().click();
  await expect(pwd).toHaveAttribute('type', 'password');
  await expect(confirm).toHaveAttribute('type', 'password');
});

test('workbench tools and interactive studios follow strict two-screen flow with app reset and zero On this page nav', async ({ page, isMobile }) => {
  // 1. Word Counter: Screen 1 stays clean on typing; CTA opens Screen 2 workspace; Reset stays in app shell.
  await page.goto('/text-tools/word-count/');
  await expect(page.locator('.tool-section-links')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'On this tool page' })).toHaveCount(0);
  await expect(page.locator('body')).not.toHaveClass(/tool-workspace-active/);
  await expect(page.locator('[data-wb-output]')).toBeHidden();

  await page.locator('textarea[name="input"]').fill('Two screen check passes cleanly.');
  await expect(page.locator('body')).not.toHaveClass(/tool-workspace-active/);
  await expect(page.locator('[data-wb-output]')).toBeHidden();

  await page.getByRole('button', { name: 'Count Text' }).click();
  await expect(page.locator('body')).toHaveClass(/tool-workspace-active/);
  await expect(page.locator('.tool-marketing-stack')).toBeHidden();
  await expect(page.locator('.workspace-rail')).toBeVisible({ visible: !isMobile });
  await expect(page.locator('[data-wb-output] table')).toContainText('5');

  await page.locator('[data-app-reset]').click();
  await expect(page.locator('body')).toHaveClass(/tool-workspace-active/);
  await expect(page.locator('body')).toHaveClass(/app-empty/);
  await expect(page.locator('.tool-marketing-stack')).toBeHidden();

  // 2. JSON Formatter: Secondary controls stay hidden on Screen 1 and reveal on Screen 2.
  await page.goto('/developer-tools/json-formatter/');
  await expect(page.locator('.tool-section-links')).toHaveCount(0);
  await expect(page.getByLabel('Indentation')).toBeHidden();
  await expect(page.locator('[data-wb-output]')).toBeHidden();
  await page.getByLabel('JSON input').fill('{"b":1,"a":2}');
  await page.getByRole('button', { name: 'Format JSON' }).click();
  await expect(page.locator('body')).toHaveClass(/tool-workspace-active/);
  await expect(page.getByLabel('Indentation')).toBeVisible();
  await expect(page.locator('[data-wb-output] pre')).toContainText('"b": 1');

  await page.locator('[data-app-reset]').click();
  await expect(page.locator('body')).toHaveClass(/tool-workspace-active/);
  await expect(page.locator('body')).toHaveClass(/app-empty/);

  // 3. Interactive studio (Markdown Preview): Screen 1 shows launcher CTA; launch opens Screen 2; Reset clears inside app shell.
  await page.goto('/text-tools/markdown-preview/');
  await expect(page.locator('.tool-section-links')).toHaveCount(0);
  await expect(page.locator('[data-studio-body]')).toBeHidden();
  await expect(page.locator('[data-studio-launch]')).toBeVisible();
  const draft = page.locator('[data-entry-for="input"]');
  await expect(draft).toHaveValue('');
  await draft.fill('# Launch checklist');
  await page.locator('[data-studio-launch]').click();
  await expect(page.locator('body')).toHaveClass(/tool-workspace-active/);
  await expect(page.locator('[data-studio-body]')).toBeVisible();
  await expect(page.locator('[data-preview] h1')).toHaveText('Launch checklist');

  await page.locator('[data-app-reset]').click();
  await expect(page.locator('body')).toHaveClass(/tool-workspace-active/);
  await expect(page.locator('body')).toHaveClass(/app-empty/);
  await expect(page.locator('.tool-marketing-stack')).toBeHidden();
});

test('category and tool landing banners share an inset frame and centered controls', async ({ page, isMobile }) => {
  await page.setViewportSize(isMobile ? { width: 320, height: 844 } : { width: 1440, height: 900 });
  await page.goto('/pdf-tools/');
  const getFrame = (hero: Element) => ({
    top: Math.round(hero.getBoundingClientRect().top),
    left: Math.round(hero.getBoundingClientRect().left),
    width: Math.round(hero.getBoundingClientRect().width),
    background: getComputedStyle(hero).backgroundColor,
    padding: getComputedStyle(hero).padding,
    radius: getComputedStyle(hero).borderRadius,
    frameRadius: getComputedStyle(hero, '::before').borderRadius,
    frameStyle: getComputedStyle(hero, '::before').borderStyle,
  });
  const listingFrame = await page.locator('.category-heading').evaluate(getFrame);
  const pageWidth = await page.evaluate(() => document.documentElement.clientWidth);
  const headerBottom = await page.locator('.site-header').evaluate((header) => Math.round(header.getBoundingClientRect().bottom));
  expect(listingFrame).toMatchObject({ frameStyle: 'dashed', frameRadius: '10px', radius: '16px' });
  expect(listingFrame.top).toBeGreaterThan(headerBottom);
  expect(listingFrame.left).toBeGreaterThan(0);
  expect(listingFrame.left * 2 + listingFrame.width).toBe(pageWidth);
  const listingIcon = await page.locator('.category-heading .category-title > svg').boundingBox();
  const iconSize = isMobile ? 40 : 54;
  expect(listingIcon).toMatchObject({ width: iconSize, height: iconSize });
  const search = page.getByRole('searchbox', { name: 'Search this category' });
  await expect(search).toBeVisible();
  const searchBox = (await page.locator('.category-heading .search-field').boundingBox())!;
  expect(searchBox.x).toBeGreaterThan(0);
  expect(searchBox.x + searchBox.width / 2).toBeCloseTo(pageWidth / 2);
  await search.fill('merge pdf');
  const grid = page.locator('#category-grid');
  await expect(grid.getByRole('link', { name: /Merge PDFs/ })).toBeVisible();
  await expect(grid.getByRole('link', { name: /Compress PDF/ })).toBeHidden();

  const routes = [
    '/image-tools/compress-image/',
    '/pdf-tools/pdf-converter/',
    '/pdf-tools/pdf-header-footer/',
    '/text-tools/word-count/',
    '/text-tools/markdown-preview/',
    '/utilities-tools/stopwatch/',
    '/image-tools/image-viewer/',
  ];
  for (const path of routes) {
    await page.goto(path);
    const hero = page.locator('.tool-landing-stack');
    expect(await hero.locator('.tool-landing-glyph').boundingBox(), path).toMatchObject({ width: iconSize, height: iconSize });
    await expect(hero.locator('.catalog-lead'), path).toHaveText(/\S/);
    if (path === '/pdf-tools/pdf-header-footer/') {
      await expect(hero.locator('.wb-file-status')).toHaveText('Or drop a file here');
      await expect(hero.locator('.wb-file-status')).toBeVisible();
    }
    const action = hero.locator(':is(.hero-choose, .wb-drop-choose, .wb-run-btn):visible').first();
    await expect(action, path).toBeVisible();
    await expect(action, path).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    const frame = await hero.evaluate(getFrame);
    expect(frame, path).toEqual({ ...listingFrame, background: path.startsWith('/pdf-tools/') ? listingFrame.background : frame.background });
    const metrics = await action.evaluate((cta) => {
      const hero = cta.closest('.tool-landing-stack')!;
      const icon = hero.querySelector('.tool-landing-glyph')!.getBoundingClientRect();
      const heading = hero.querySelector('h1')!;
      const title = heading.getBoundingClientRect();
      const lead = hero.querySelector('.catalog-lead')!.getBoundingClientRect();
      const button = cta.getBoundingClientRect();
      const banner = hero.getBoundingClientRect();
      const frameBottom = banner.bottom - parseFloat(getComputedStyle(hero, '::before').bottom);
      const hints = [...hero.querySelectorAll('.drag-hint, .wb-file-status')]
        .map((hint) => hint.getBoundingClientRect())
        .filter((hint) => hint.width && hint.height);
      const range = document.createRange();
      range.selectNodeContents(heading);
      const center = (rect: DOMRect) => rect.left + rect.width / 2;
      return {
        centered: [icon, title, lead, button].every((box) => Math.abs(center(box) - center(banner)) < 2),
        stacked: icon.bottom <= title.top && title.bottom <= lead.top && lead.bottom <= button.top,
        hintInsideFrame: hints.every((hint) => hint.top >= button.bottom && frameBottom - hint.bottom >= 12),
        titleLines: range.getClientRects().length,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    expect(metrics, path).toMatchObject({ centered: true, stacked: true, hintInsideFrame: true, overflow: false });
    if (!isMobile) expect(metrics.titleLines, path).toBe(1);
  }
});

test('PDF tools use the primary blue Choose button inside the app while keeping landing banners white', async ({ page }) => {
  const appPdfRoutes = [
    '/app/compress-pdf/',
    '/app/split-pdf/',
    '/app/pdf-converter/',
    '/app/pdf-to-pdfa/',
    '/app/word-to-pdf/',
    '/app/merge-pdf/',
    '/app/pdf-viewer/',
    '/app/rotate-pdf-pages/',
    '/app/edit-pdf/',
    '/app/sign-pdf/',
    '/app/redact-pdf/',
    '/app/fill-pdf-form/',
    '/app/pdf-annotator/',
    '/app/pdf-presentation/',
    '/app/pdf-header-footer/',
    '/app/pdf-to-text/',
    '/app/pdf-resize/',
  ];
  for (const path of appPdfRoutes) {
    await page.goto(path);
    const choose = page.locator(':is(.tool-hero-drop .hero-choose, .wb-drop-choose):visible').first();
    await expect(choose, path).toBeVisible();
    await expect(choose, path).toHaveCSS('background-color', 'rgb(38, 84, 236)');
    await expect(choose, path).toHaveCSS('border-color', 'rgb(38, 84, 236)');
    await expect(choose, path).toHaveCSS('color', 'rgb(255, 255, 255)');
  }

  // Workbench PDF tool reset to app-empty also uses primary blue.
  const pdf = await PDFDocument.create();
  pdf.addPage([200, 200]);
  const samplePdf = Buffer.from(await pdf.save());
  await page.goto('/app/pdf-to-text/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'sample.pdf',
    mimeType: 'application/pdf',
    buffer: samplePdf,
  });
  await expect(page.locator('.wb-shell')).toHaveAttribute('data-wb-stage', 'workspace');
  await page.locator('[data-app-reset]').click();
  const resetChoose = page.locator('.wb-shell[data-wb-stage="app-empty"] .wb-drop-choose');
  await expect(resetChoose).toBeVisible();
  await expect(resetChoose).toHaveCSS('background-color', 'rgb(38, 84, 236)');
  await expect(resetChoose).toHaveCSS('color', 'rgb(255, 255, 255)');

  // Public PDF landing pages keep the white CTA on the saturated red hero banner.
  for (const path of ['/pdf-tools/compress-pdf/', '/pdf-tools/merge-pdf/', '/pdf-tools/pdf-presentation/', '/pdf-tools/pdf-header-footer/', '/pdf-tools/pdf-to-text/']) {
    await page.goto(path);
    const choose = page.locator(':is(.tool-hero-drop .hero-choose, .wb-drop-choose):visible').first();
    await expect(choose, path).toBeVisible();
    await expect(choose, path).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  }

  // Resetting a PDF tool from its public landing enters app-empty with the blue button.
  await page.goto('/pdf-tools/compress-pdf/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'sample.pdf',
    mimeType: 'application/pdf',
    buffer: samplePdf,
  });
  await expect(page.locator('body')).toHaveClass(/tool-workspace-active/);
  await page.locator('[data-app-reset]').click();
  const appEmptyChoose = page.locator('.tool-hero-drop .hero-choose');
  await expect(appEmptyChoose).toBeVisible();
  await expect(appEmptyChoose).toHaveCSS('background-color', 'rgb(38, 84, 236)');
  await expect(appEmptyChoose).toHaveCSS('color', 'rgb(255, 255, 255)');

  // Non-PDF app routes remain unaffected.
  await page.goto('/app/compress-image/');
  await expect(page.locator('.tool-hero-drop .hero-choose')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
});

test('PDF tools show a uniform Settings heading in the right pane', async ({ page }) => {
  const pdf = await PDFDocument.create();
  pdf.addPage([200, 200]);
  const pdfFile = {
    name: 'sample.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await pdf.save()),
  };

  const cases: readonly { path: string; heading: string; iconContainer: string }[] = [
    { path: '/app/pdf-header-footer/', heading: '.converter-panel > h2[data-title]', iconContainer: '.converter-panel > h2[data-title]' },
    { path: '/app/compress-pdf/', heading: '[data-generic-workspace] .converter-panel > h3', iconContainer: '[data-generic-workspace] .converter-panel > h3' },
    { path: '/app/pdf-converter/', heading: '[data-converter-heading]', iconContainer: '[data-converter-heading]' },
    { path: '/app/crop-pdf-pages/', heading: '.pdf-studio-head h2', iconContainer: '.pdf-studio-head' },
    { path: '/app/pdf-viewer/', heading: '.pdf-studio-head h2', iconContainer: '.pdf-studio-head' },
    { path: '/app/edit-pdf/', heading: '.edit-panel > h2[data-title]', iconContainer: '.edit-panel > h2[data-title]' },
    { path: '/app/sign-pdf/', heading: '.sign-panel > h2[data-title]', iconContainer: '.sign-panel > h2[data-title]' },
    { path: '/app/redact-pdf/', heading: '.redact-panel > h2[data-title]', iconContainer: '.redact-panel > h2[data-title]' },
    { path: '/app/pdf-annotator/', heading: '.edit-panel > h2[data-title]', iconContainer: '.edit-panel > h2[data-title]' },
  ];

  for (const { path, heading, iconContainer } of cases) {
    await page.goto(path);
    await page.locator('input[type=file]').first().setInputFiles(pdfFile);
    const locator = page.locator(heading);
    await expect(locator, path).toBeVisible();
    await expect(locator, path).toHaveText('Settings');
    const icon = page.locator(`${iconContainer} svg`).first();
    await expect(icon.locator('circle[r="3"]'), path).toBeVisible();
    await expect(icon, path).toHaveCSS('color', 'rgb(18, 29, 57)');
    await expect(page.locator(`${iconContainer} img.tool-glyph`), path).toHaveCount(0);
  }

  // Fill PDF form requires an interactive form field to enter its workspace.
  const formPdf = await PDFDocument.create();
  const formPage = formPdf.addPage([200, 200]);
  formPdf.getForm().createTextField('name').addToPage(formPage, { x: 20, y: 120, width: 120, height: 24 });
  await page.goto('/app/fill-pdf-form/');
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'form.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await formPdf.save()),
  });
  const formHeading = page.locator('.converter-panel > h2[data-title]');
  await expect(formHeading).toBeVisible();
  await expect(formHeading).toHaveText('Settings');
  await expect(formHeading.locator('svg circle[r="3"]')).toBeVisible();
  await expect(formHeading.locator('img.tool-glyph')).toHaveCount(0);

  // Non-PDF browser tools keep their action title.
  await page.goto('/app/compress-image/');
  await page.locator('input[type=file]').first().setInputFiles(pngFixture);
  await expect(page.locator('[data-generic-workspace] .converter-panel > h3')).not.toHaveText('Settings');
});
