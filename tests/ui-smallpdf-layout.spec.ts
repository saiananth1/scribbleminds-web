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
  await page.getByRole('button', { name: 'Choose another file' }).click();
  picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose file' }).click();
  await (await picker).setFiles(pngFixture);
  await page.getByRole('button', { name: 'Convert file' }).click();
  dl = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download converted file red-and-transparent\.pdf/ }).click();
  const imgPdfBytes = await readFile((await (await dl).path())!);
  expect(await readPdfText(imgPdfBytes)).toHaveLength(1);

  // 3. PDF -> PNG
  await page.getByRole('button', { name: 'Choose another file' }).click();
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
  await expect(page.locator('[data-converter-meta]')).toContainText('workspace.pdf');
  await expect(page.locator('[data-panel="pdf"]')).toBeVisible();
  await expect(page.locator('[data-panel="pdf"] .converter-tile[aria-pressed="true"]')).toHaveCount(1);
  await expect(page.locator('body')).toHaveClass(/tool-workspace-active/);
  await page.locator('[data-format-value="png"]').click();
  await expect(page.locator('select[name="pdf-output"]')).toHaveValue('png');
});

test('image tools open a separate workspace screen after upload', async ({ page }) => {
  await page.goto('/image-tools/png-to-jpg/');
  await expect(page.locator('.tool-marketing-stack')).toBeVisible();
  await expect(page.locator('[data-generic-workspace]')).toBeHidden();

  await page.locator('input[type=file]').setInputFiles(pngFixture);
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  await expect(page.locator('[data-generic-meta]')).toContainText('red-and-transparent.png');
  await expect(page.locator('[data-generic-preview] img')).toBeVisible();
  await expect(page.locator('body')).toHaveClass(/tool-workspace-active/);
  await expect(page.locator('.tool-marketing-stack')).toBeHidden();
  await expect(page.locator('.tool-hero-shell .hero-controls')).toBeHidden();

  // Second screen spans the viewport edge to edge, unlike the landing column.
  const workspaceBox = await page.locator('[data-generic-workspace]').boundingBox();
  const viewport = page.viewportSize();
  expect(workspaceBox!.width).toBeGreaterThan(viewport!.width - 48);

  // App-style header: logo, Tools, and Sign in only.
  await expect(page.locator('.site-header .desktop-nav')).toBeHidden();
  await expect(page.locator('.site-header .mobile-nav')).toBeHidden();
  const headerBox = await page.locator('.site-header .header-inner').boundingBox();
  expect(headerBox!.width).toBeGreaterThan(viewport!.width - 48);
  await expect(page.locator('.site-header').getByRole('link', { name: 'Sign in' })).toBeVisible();
  await expect(page.locator('.site-header [data-tools-menu] > summary')).toBeVisible();

  // Zoom controls scale the preview and report the level.
  await expect(page.locator('[data-zoom-label]')).toHaveText('100%');
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(page.locator('[data-zoom-label]')).toHaveText('125%');
  await page.getByRole('button', { name: 'Fit to width' }).click();
  await expect(page.locator('[data-zoom-label]')).toHaveText('100%');

  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Convert PNG to JPG', exact: true }).click();
  await page.getByRole('link', { name: 'Download JPG red-and-transparent.jpg' }).click();
  await readFile((await (await dl).path())!);

  await page.getByRole('button', { name: 'Choose another file' }).click();
  await expect(page.locator('[data-generic-workspace]')).toBeHidden();
  await expect(page.locator('.tool-marketing-stack')).toBeVisible();
  await expect(page.locator('body')).not.toHaveClass(/tool-workspace-active/);
});

test('PDF previews paginate, zoom, and scroll inside the workspace', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  const sourcePdf = await PDFDocument.create();
  for (let index = 0; index < 3; index += 1) {
    sourcePdf.addPage([240, 320]).drawText(`Workspace page ${index + 1}`, { x: 40, y: 200, size: 14 });
  }
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF' }).click();
  await (await picker).setFiles({
    name: 'three-pages.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(await sourcePdf.save()),
  });
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  await expect(page.locator('[data-preview-count]')).toContainText('3 pages');
  await expect(page.locator('[data-generic-preview] .preview-page')).toHaveCount(3);
  const scrollable = await page.locator('[data-generic-preview]').evaluate((stage) =>
    stage.scrollHeight > stage.clientHeight + 4,
  );
  expect(scrollable).toBe(true);
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(page.locator('[data-zoom-label]')).toHaveText('125%');
});

test('workspace shows an app rail with tool shortcuts on desktop', async ({ page, isMobile }) => {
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
  for (const name of ['Compress', 'Convert', 'Organize', 'Edit', 'Sign', 'More', 'Documents', 'Account']) {
    await expect(rail.getByRole('link', { name })).toBeVisible();
  }
  await expect(rail.getByRole('link', { name: 'Compress' })).toHaveAttribute('aria-current', 'page');
});

test('app workspace lists every tool in card grids inside the app shell', async ({ page, isMobile }) => {
  await page.goto('/app/');
  await expect(page.getByRole('heading', { name: 'Most Popular PDF Tools', level: 2 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'More tools', level: 2 })).toBeVisible();
  const cards = page.locator('.app-grid .app-card');
  expect(await cards.count()).toBeGreaterThan(100);
  if (isMobile) {
    await expect(page.locator('.workspace-rail')).toBeHidden();
  } else {
    await expect(page.locator('.workspace-rail')).toBeVisible();
  }
  await page.locator('.app-grid').getByRole('link', { name: 'Merge PDFs', exact: true }).click();
  await expect(page).toHaveURL(/\/pdf-tools\/merge-pdf\/$/);
});
test('tool page options move into the workspace screen after upload', async ({ page }) => {
  await page.goto('/image-tools/compress-image/');
  await page.locator('input[type=file]').setInputFiles(pngFixture);
  await expect(page.locator('[data-generic-workspace]')).toBeVisible();
  await expect(page.locator('[data-generic-workspace] [data-option] input').first()).toBeVisible();
});

test('tool pages render all Smallpdf-style sections, FAQ accordion, JSON-LD, and tool directory', async ({ page, isMobile }) => {
  for (const path of ['/pdf-tools/pdf-converter/', '/pdf-tools/merge-pdf/', '/image-tools/png-to-jpg/', '/image-tools/compress-image/']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('.tool-marketing-stack .trust-list > li')).toHaveCount(3);
    // Custom PDF workspaces keep the run panel after the marketing stack;
    // browser tools dock it in the hidden second-screen workspace before marketing.
    const panelPosition = await page.evaluate(() => {
      const marketing = document.querySelector('.tool-marketing-stack');
      const panel = document.querySelector('.tool-workflow-panel, .pdf-drawer.tool-workflow-panel');
      if (!marketing || !panel) return 'missing';
      return (marketing.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 ? 'after' : 'before';
    });
    const expectedPosition =
      path === '/pdf-tools/merge-pdf/' ? 'after' : path === '/pdf-tools/pdf-converter/' ? 'missing' : 'before';
    expect(panelPosition).toBe(expectedPosition);
    const optionsBeforeMarketing = await page.evaluate(() => {
      const options = document.querySelector('.tool-hero-options');
      const marketing = document.querySelector('.tool-marketing-stack');
      if (!options || !marketing) return true;
      return (options.compareDocumentPosition(marketing) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    });
    expect(optionsBeforeMarketing).toBe(true);
    await expect(page.locator('.features-grid > li')).toHaveCount(6);
    await expect(page.locator('.howto-steps > li')).toHaveCount(4);
    await expect(page.locator('.howto-art')).toBeVisible();
    await expect(page.locator('.faq-item')).toHaveCount(6);
    await expect(page.locator('.guides-grid > li')).toHaveCount(3);
    await expect(page.locator('.tool-directory a.active')).toHaveAttribute('aria-current', 'page');

    const jsonLd = await page.locator('script[type="application/ld+json"]').textContent();
    expect(jsonLd).toContain('FAQPage');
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

test('guides index and articles render and link to working tools without 320px overflow', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'The right tool for your files.', level: 1 })).toBeVisible();
  await expect(page.locator('.catalog-trust .trust-check')).toHaveCount(3);
  await page.goto('/guides/');
  await expect(page.getByRole('heading', { name: 'File preparation guides', level: 1 })).toBeVisible();
  await page.getByRole('link', { name: 'How to Shrink a PDF Under Portal Upload Limits' }).click();
  await expect(page).toHaveURL(/\/guides\/compress-pdf-for-portal-limits\/$/);
  await expect(page.getByRole('link', { name: 'Compress PDF' }).first()).toBeVisible();

  await page.setViewportSize({ width: 320, height: 568 });
  for (const path of ['/', '/pdf-tools/', '/image-tools/', '/pdf-tools/pdf-converter/', '/pdf-tools/merge-pdf/', '/guides/']) {
    await page.goto(path);
    const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(noOverflow, `horizontal overflow for ${path} at 320px`).toBe(true);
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
      expect(s.radius).toBe('0px');
    }
    for (const h of heights.inputs) expect(h).toBe(44);
  }

  await page.goto('/pdf-tools/pdf-converter/');
  const heroRadii = await page.evaluate(() => ({
    drop: getComputedStyle(document.querySelector('.tool-hero-drop')!).borderRadius,
    choose: getComputedStyle(document.querySelector('.hero-choose')!).borderRadius,
  }));
  expect(heroRadii.drop).toBe('0px');
  expect(heroRadii.choose).toBe('0px');

  await page.goto('/pdf-tools/images-to-pdf/');
  await page.locator('input[type=file]').first().setInputFiles(pngFixture);
  const paperHeight = await page.locator('.pdf-paper select').evaluate((el) => Math.round(el.getBoundingClientRect().height));
  expect(paperHeight).toBe(44);

  if (!isMobile) {
    await page.locator('[data-tools-menu] > summary').click();
    const triggerHeight = await page.locator('[data-tools-menu] > summary').evaluate((el) => Math.round(el.getBoundingClientRect().height));
    const linkHeights = await page.locator('.mega-col a').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
    expect(triggerHeight).toBe(44);
    for (const h of linkHeights) expect(h).toBe(44);
  }
});
