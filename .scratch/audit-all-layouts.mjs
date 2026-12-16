import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 850 } });
  const pdfDoc = await PDFDocument.create();
  pdfDoc.addPage([595, 842]).drawText('Page 1 sample content', { x: 48, y: 760, size: 22 });
  pdfDoc.addPage([595, 842]).drawText('Page 2 sample content', { x: 48, y: 760, size: 22 });
  const pdfBuf = Buffer.from(await pdfDoc.save());

  const formDoc = await PDFDocument.create();
  const formPage = formDoc.addPage([595, 842]);
  formPage.drawText('Application Form', { x: 48, y: 760, size: 20 });
  const form = formDoc.getForm();
  const f1 = form.createTextField('applicant_name');
  f1.setText('Jordan Rivera');
  f1.addToPage(formPage, { x: 48, y: 700, width: 200, height: 24 });
  const formBuf = Buffer.from(await formDoc.save());

  const cases = [
    { slug: 'edit-pdf', type: 'pdf' },
    { slug: 'sign-pdf', type: 'pdf' },
    { slug: 'pdf-annotator', type: 'pdf' },
    { slug: 'redact-pdf', type: 'pdf' },
    { slug: 'fill-pdf-form', type: 'form' },
    { slug: 'merge-pdf', type: 'multi-pdf' },
    { slug: 'organize-pdf', type: 'pdf' },
    { slug: 'crop-pdf-pages', type: 'pdf' },
    { slug: 'split-pdf', type: 'pdf' },
    { slug: 'compress-pdf', type: 'pdf-run' },
    { slug: 'pdf-to-word', type: 'pdf' },
    { slug: 'compress-image', type: 'img-run' },
    { slug: 'png-to-jpg', type: 'img-run' },
    { slug: 'batch-compress', type: 'wb-files' },
    { slug: 'crop-image', type: 'img' },
    { slug: 'photo-editor', type: 'img' },
    { slug: 'image-viewer', type: 'img-viewer' },
    { slug: 'mortgage-calculator', type: 'wb' },
    { slug: 'unit-converter', type: 'wb' },
    { slug: 'json-formatter', type: 'wb' },
    { slug: 'markdown-preview', type: 'studio' },
    { slug: 'timer', type: 'studio' },
    { slug: 'http-client', type: 'studio' },
  ];

  for (const item of cases) {
    await page.setViewportSize({ width: 1440, height: 850 });
    await page.goto(`http://127.0.0.1:4475/app/${item.slug}/`);
    await page.waitForTimeout(300);

    if (item.type === 'pdf' || item.type === 'pdf-run') {
      await page.locator('input[type=file]').first().setInputFiles({ name: 'Quarterly-Report-2026-Final-Draft.pdf', mimeType: 'application/pdf', buffer: pdfBuf });
      await page.waitForTimeout(600);
      if (item.type === 'pdf-run') {
        await page.locator('[data-run]').click();
        await page.locator('[data-compress-result]').waitFor({ timeout: 15000 }).catch(() => {});
        await page.waitForTimeout(300);
      }
    } else if (item.type === 'form') {
      await page.locator('input[type=file]').first().setInputFiles({ name: 'application-form.pdf', mimeType: 'application/pdf', buffer: formBuf });
      await page.waitForTimeout(600);
    } else if (item.type === 'multi-pdf') {
      await page.locator('input[type=file]').first().setInputFiles([
        { name: 'first-document.pdf', mimeType: 'application/pdf', buffer: pdfBuf },
        { name: 'second-document.pdf', mimeType: 'application/pdf', buffer: pdfBuf },
      ]);
      await page.waitForTimeout(600);
    } else if (item.type === 'img' || item.type === 'img-run') {
      await page.locator('input[type=file]').first().setInputFiles('tests/fixtures/examples/watermark-image/harbour-scene.png');
      await page.waitForTimeout(600);
      if (item.type === 'img-run') {
        await page.locator('[data-run]').click();
        await page.locator('[data-result-list] li').waitFor({ timeout: 15000 }).catch(() => {});
        await page.waitForTimeout(300);
      }
    } else if (item.type === 'img-viewer') {
      await page.locator('input[type=file]').first().setInputFiles('tests/fixtures/examples/watermark-image/harbour-scene.png');
      await page.waitForTimeout(500);
    } else if (item.type === 'wb-files') {
      await page.locator('input[type=file]').first().setInputFiles('tests/fixtures/examples/watermark-image/harbour-scene.png');
      await page.waitForTimeout(300);
      await page.locator('[data-wb-run]').click();
      await page.locator('[data-wb-download]').waitFor({ timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(300);
    } else if (item.type === 'wb') {
      await page.waitForTimeout(400);
    } else if (item.type === 'studio') {
      await page.waitForTimeout(400);
    }

    await page.screenshot({ path: `.scratch/audit-${item.slug}-desktop.png` });
    const dOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: `.scratch/audit-${item.slug}-mobile.png` });
    const mOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    console.log(item.slug, 'desktopOverflow:', dOverflow, 'mobileOverflow:', mOverflow);
  }
} finally {
  await browser.close();
}
