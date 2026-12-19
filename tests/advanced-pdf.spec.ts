import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, degrees, rgb } from 'pdf-lib';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import sharp from 'sharp';

async function pickPdf(page: Page, bytes: Uint8Array, name = 'input.pdf') {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose PDF', exact: true }).click();
  await (await picker).setFiles({ name, mimeType: 'application/pdf', buffer: Buffer.from(bytes) });
}

async function downloadPdf(page: Page) {
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download PDF/ }).click();
  return readFile((await (await download).path())!);
}

async function sourcePdf() {
  const pdf = await PDFDocument.create();
  pdf.addPage([400, 500]).drawText('Original PDF text', { x: 45, y: 430, size: 22 });
  return pdf;
}

async function readText(bytes: Uint8Array, password?: string) {
  const task = getDocument({ data: new Uint8Array(bytes), password, useSystemFonts: true });
  try {
    const document = await task.promise;
    return await Promise.all(Array.from({ length: document.numPages }, async (_, index) => {
      const text = await (await document.getPage(index + 1)).getTextContent();
      return text.items.flatMap((item) => 'str' in item ? [item.str] : []).join(' ');
    }));
  } finally {
    await task.destroy();
  }
}

test('a guest protects a PDF and unlocks it with the applicable password', async ({ page }) => {
  const password = 'Montréal-étoile';
  await page.goto('/pdf-tools/protect-pdf/');
  const origin = new URL(page.url()).origin;
  const privateRequests: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || !request.url().startsWith(origin) || request.postDataBuffer()) {
      privateRequests.push(`${request.method()} ${request.url()}`);
    }
  });
  await pickPdf(page, await (await sourcePdf()).save());
  await page.getByLabel('Open password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Protect PDF', exact: true }).click();
  const protectedBytes = await downloadPdf(page);
  await expect(readText(protectedBytes)).rejects.toMatchObject({ name: 'PasswordException' });
  await expect(readText(protectedBytes, 'wrong')).rejects.toMatchObject({ name: 'PasswordException' });
  expect(await readText(protectedBytes, password)).toEqual(['Original PDF text']);

  await page.goto('/pdf-tools/unlock-pdf/');
  await pickPdf(page, protectedBytes, 'protected.pdf');
  const input = page.getByLabel('PDF password', { exact: true });
  await input.fill('wrong');
  await page.getByRole('button', { name: 'Unlock PDF', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('password');
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);
  await input.fill(password);
  await page.getByRole('button', { name: 'Unlock PDF', exact: true }).click();
  expect(await readText(await downloadPdf(page))).toEqual(['Original PDF text']);
  expect(privateRequests).toEqual([]);
});

test('protect requires a matching password confirmation', async ({ page }) => {
  await page.goto('/pdf-tools/protect-pdf/');
  await pickPdf(page, await (await sourcePdf()).save());
  const openField = page.getByLabel('Open password', { exact: true });
  const confirmField = page.getByLabel('Confirm password', { exact: true });
  await openField.fill('first-secret-1');
  await confirmField.fill('different-secret-2');
  await page.getByRole('button', { name: 'Protect PDF', exact: true }).click();
  await expect(page.locator('#field-confirm-password-error')).toBeVisible();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toHaveCount(0);

  // Correcting the confirmation clears the mismatch without losing the file.
  await confirmField.fill('first-secret-1');
  await expect(page.locator('#field-confirm-password-error')).toBeHidden();

  // Keyboard order reaches the confirmation field from the first password field.
  await openField.focus();
  await expect(openField).toBeFocused();
  let confirmReached = false;
  for (let step = 0; step < 6 && !confirmReached; step += 1) {
    await page.keyboard.press('Tab');
    confirmReached = await confirmField.evaluate((node) => node === document.activeElement);
  }
  expect(confirmReached).toBe(true);

  await page.getByRole('button', { name: 'Protect PDF', exact: true }).click();
  expect(await readText(await downloadPdf(page), 'first-secret-1')).toEqual(['Original PDF text']);
});

test('unlock shows a busy state and previews the decrypted copy', async ({ page }) => {
  const password = 'unlock-busy-42';
  await page.goto('/pdf-tools/protect-pdf/');
  await pickPdf(page, await (await sourcePdf()).save());
  await page.getByLabel('Open password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Protect PDF', exact: true }).click();
  const lockedBytes = await downloadPdf(page);

  await page.goto('/pdf-tools/unlock-pdf/');
  await pickPdf(page, lockedBytes, 'locked.pdf');
  await expect(page.getByText('Preview unavailable')).toBeVisible();
  await page.getByLabel('PDF password', { exact: true }).fill(password);
  const run = page.locator('form [data-run]');
  await expect(run).toHaveText('Unlock PDF');
  await run.click();
  await expect(run).toBeDisabled();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible();
  await expect(run).toBeEnabled();
  expect(await readText(await downloadPdf(page))).toEqual(['Original PDF text']);
  await expect(page.locator('[data-generic-preview] canvas')).toBeVisible();
  await expect(page.getByText('Preview unavailable')).toBeHidden();
});

test('protect and unlock stay usable at 320px width', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const fitsViewport = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

  await page.goto('/pdf-tools/protect-pdf/');
  await pickPdf(page, await (await sourcePdf()).save());
  await page.getByLabel('Open password', { exact: true }).fill('narrow-320-pw');
  await page.getByLabel('Confirm password', { exact: true }).fill('narrow-320-pw');
  expect(await fitsViewport()).toBe(true);
  await page.getByRole('button', { name: 'Protect PDF', exact: true }).click();
  const locked = await downloadPdf(page);
  expect(await fitsViewport()).toBe(true);

  await page.goto('/pdf-tools/unlock-pdf/');
  await pickPdf(page, locked, 'locked.pdf');
  await page.getByLabel('PDF password', { exact: true }).fill('narrow-320-pw');
  await page.getByRole('button', { name: 'Unlock PDF', exact: true }).click();
  await expect(page.locator('[data-generic-preview] canvas')).toBeVisible();
  expect(await fitsViewport()).toBe(true);
  expect(await readText(await downloadPdf(page))).toEqual(['Original PDF text']);
});

test('a guest signs a PDF with their own name without uploading it', async ({ page }) => {
  await page.goto('/pdf-tools/sign-pdf/');
  const origin = new URL(page.url()).origin;
  const privateRequests: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || !request.url().startsWith(origin) || request.postDataBuffer()) {
      privateRequests.push(`${request.method()} ${request.url()}`);
    }
  });
  await pickPdf(page, await (await sourcePdf()).save());
  await page.getByLabel('Full name', { exact: true }).fill('Amelia Reyes');
  await page.getByRole('button', { name: 'Sign PDF', exact: true }).click();
  const signed = await downloadPdf(page);
  const text = await readText(signed);
  expect(text.join(' ')).toContain('Amelia Reyes');
  expect(text.join(' ')).toContain('Original PDF text');
  expect(privateRequests).toEqual([]);
});

test('a guest compresses a PDF without uploading it', async ({ page }) => {
  await page.goto('/pdf-tools/compress-pdf/');
  const origin = new URL(page.url()).origin;
  const privateRequests: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || !request.url().startsWith(origin) || request.postDataBuffer()) {
      privateRequests.push(`${request.method()} ${request.url()}`);
    }
  });
  const input = await (await sourcePdf()).save();
  await pickPdf(page, input);
  await page.getByRole('button', { name: 'Compress PDF', exact: true }).click();
  const output = await downloadPdf(page);
  const text = await readText(output);
  expect(text).toEqual(['Original PDF text']);
  expect(output.length).toBeGreaterThan(0);
  expect(privateRequests).toEqual([]);
});

test('a guest makes completed form fields permanent while preserving searchable text', async ({ page }) => {
  const pdf = await sourcePdf();
  const name = pdf.getForm().createTextField('applicant_name');
  name.setText('Jordan Rivera');
  name.addToPage(pdf.getPage(0), { x: 45, y: 350, width: 180, height: 32 });
  await page.goto('/app/flatten-pdf/');
  const origin = new URL(page.url()).origin;
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (!request.url().startsWith(origin) || request.method() !== 'GET' || request.postDataBuffer()) {
      uploads.push(request.url());
    }
  });
  await pickPdf(page, await pdf.save(), 'application.pdf');
  await page.getByLabel(/Make form entries permanent/).check();
  await page.getByRole('button', { name: 'Flatten PDF', exact: true }).click();
  await expect(page.locator('[data-pdf-ready]')).toContainText('PDF ready');
  await expect(page.getByText('1 page · form entries permanent, text still searchable')).toBeVisible();
  await expect(page.locator('[data-compress-continue]')).toContainText('Merge');
  const bytes = await downloadPdf(page);
  expect((await readText(bytes)).join(' ')).toContain('Original PDF text Jordan Rivera');
  const output = getDocument({ data: new Uint8Array(bytes) });
  try {
    const document = await output.promise;
    expect(await document.getFieldObjects()).toBeNull();
    expect(await (await document.getPage(1)).getAnnotations()).toHaveLength(0);
  } finally {
    await output.destroy();
  }
  expect(uploads).toEqual([]);
});

test('a guest renders a static copy with the original visible page size and rotation', async ({ page }) => {
  const pdf = await sourcePdf();
  pdf.getPage(0).setRotation(degrees(90));
  pdf.addPage([210, 297]).drawText('Second page', { x: 24, y: 250, size: 20 });
  await page.goto('/app/flatten-pdf/');
  await pickPdf(page, await pdf.save());
  await page.getByLabel(/Render pages as images/).check();
  await page.getByRole('button', { name: 'Flatten PDF', exact: true }).click();
  await expect(page.locator('[data-pdf-ready]')).toContainText('PDF ready');
  await expect(page.getByText('2 pages · rendered as images, no selectable text')).toBeVisible();
  await expect(page.locator('[data-compress-continue]')).toContainText('Merge');
  const bytes = await downloadPdf(page);
  const output = getDocument({ data: new Uint8Array(bytes) });
  try {
    const document = await output.promise;
    expect(document.numPages).toBe(2);
    const first = await document.getPage(1);
    expect(first.getViewport({ scale: 1 })).toMatchObject({ width: 500, height: 400 });
    expect((await document.getPage(2)).getViewport({ scale: 1 })).toMatchObject({ width: 210, height: 297 });
    expect((await first.getTextContent()).items).toHaveLength(0);
    expect(await first.getAnnotations()).toHaveLength(0);
  } finally {
    await output.destroy();
  }
  await page.goto('/app/pdf-viewer/');
  await pickPdf(page, bytes, 'static.pdf');
  await expect.poll(async () => {
    const canvas = page.locator('[data-sheet] canvas');
    if (!await canvas.count()) return false;
    return canvas.first().evaluate((node: HTMLCanvasElement) => {
      const pixels = node.getContext('2d')?.getImageData(0, 0, node.width, node.height).data;
      return pixels?.some((channel, index) => index % 4 === 0 && channel < 100) ?? false;
    });
  }).toBe(true);
});

test('a guest fills form fields and keeps them interactive in the downloaded PDF', async ({ page }) => {
  const pdf = await sourcePdf();
  const form = pdf.getForm();
  form.createTextField('Applicant name').addToPage(pdf.getPage(0), { x: 45, y: 350, width: 180, height: 32 });
  form.createCheckBox('I agree').addToPage(pdf.getPage(0), { x: 45, y: 290, width: 20, height: 20 });
  const office = form.createDropdown('Office');
  office.setOptions(['North', 'South']);
  office.addToPage(pdf.getPage(0), { x: 45, y: 240, width: 100, height: 28 });
  await page.goto('/app/fill-pdf-form/');
  const origin = new URL(page.url()).origin;
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || !request.url().startsWith(origin) || request.postDataBuffer()) {
      uploads.push(request.url());
    }
  });
  await pickPdf(page, await pdf.save(), 'application.pdf');
  await page.getByLabel('Applicant name', { exact: true }).fill('Jordan Rivera');
  await page.getByLabel('I agree', { exact: true }).check();
  await page.getByLabel('Office', { exact: true }).selectOption('South');
  await page.getByRole('button', { name: 'Save filled PDF' }).click();
  const output = getDocument({ data: new Uint8Array(await downloadPdf(page)) });
  try {
    const document = await output.promise;
    const widgets = await (await document.getPage(1)).getAnnotations();
    expect(widgets).toEqual(expect.arrayContaining([
      expect.objectContaining({ fieldName: 'Applicant name', fieldValue: 'Jordan Rivera' }),
      expect.objectContaining({ fieldName: 'Office', fieldValue: ['South'] }),
      expect.objectContaining({ fieldName: 'I agree', fieldValue: 'Yes' }),
    ]));
  } finally {
    await output.destroy();
  }
  expect(uploads).toEqual([]);
  await page.getByRole('button', { name: 'Reset tool' }).click();
  await expect(page).toHaveURL(/\/app\/fill-pdf-form\/$/);
  await expect(page.getByRole('button', { name: 'Choose PDF', exact: true })).toBeVisible();
});

test('fill form summarizes skipped fields and humanizes cryptic labels', async ({ page }) => {
  const pdf = await sourcePdf();
  const form = pdf.getForm();
  form.createTextField('applicant_name').addToPage(pdf.getPage(0), { x: 45, y: 350, width: 180, height: 32 });
  const locked = form.createTextField('internal_code');
  locked.addToPage(pdf.getPage(0), { x: 45, y: 300, width: 120, height: 28 });
  locked.enableReadOnly();
  const multi = form.createDropdown('picks');
  multi.setOptions(['North', 'South']);
  multi.enableMultiselect();
  multi.addToPage(pdf.getPage(0), { x: 45, y: 250, width: 100, height: 28 });
  await page.goto('/app/fill-pdf-form/');
  await pickPdf(page, await pdf.save(), 'application.pdf');
  // Cryptic internal name is humanized, with the raw name kept visible for mapping.
  await expect(page.getByLabel('Applicant name', { exact: true })).toBeVisible();
  await expect(page.getByText('PDF field: applicant_name')).toBeVisible();
  // Unsupported controls are named instead of silently dropped.
  await expect(page.getByText(/2 unsupported fields were skipped/)).toContainText('internal_code (read-only)');
  await expect(page.getByText(/2 unsupported fields were skipped/)).toContainText('picks (unsupported control type)');
  // The saved copy keeps the house filename convention.
  await page.getByLabel('Applicant name', { exact: true }).fill('Jordan Rivera');
  await page.getByRole('button', { name: 'Save filled PDF' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: /Download PDF/ }).click();
  expect((await download).suggestedFilename()).toMatch(/-filled\.pdf$/);
});

test('a guest redacts visible areas and downloads a PDF without source objects', async ({ page, isMobile }) => {
  const pdf = await PDFDocument.create();
  pdf.setTitle('Confidential source title');
  await pdf.attach(new Uint8Array([12, 34, 56]), 'private-attachment.bin');
  const first = pdf.addPage([400, 500]);
  first.drawRectangle({ x: 40, y: 420, width: 190, height: 40, color: rgb(1, 0, 0) });
  first.drawText('PRIVATE CODE', { x: 46, y: 430, size: 20 });
  first.drawRectangle({ x: 310, y: 420, width: 45, height: 40, color: rgb(0, 1, 0) });
  pdf.addPage([200, 300]).drawText('Second page', { x: 18, y: 250 });
  await page.goto('/app/redact-pdf/');
  const origin = new URL(page.url()).origin;
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (!request.url().startsWith(origin) || request.method() !== 'GET' || request.postDataBuffer()) uploads.push(request.url());
  });
  await pickPdf(page, await pdf.save(), 'application.pdf');
  await expect(page.getByRole('img', { name: 'Preview of page 1' })).toBeVisible();

  if (isMobile) {
    await page.getByText('Enter coordinates instead').click();
    await page.getByLabel('Left (%)', { exact: true }).fill('9');
    await page.getByLabel('Top (%)', { exact: true }).fill('7');
    await page.getByLabel('Width (%)', { exact: true }).fill('52');
    await page.getByLabel('Height (%)', { exact: true }).fill('11');
    await page.getByRole('button', { name: 'Add redaction area' }).click();
  } else {
    await page.getByRole('button', { name: 'Draw boxes' }).click();
    const box = (await page.locator('[data-overlay]').boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.09, box.y + box.height * 0.07);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.61, box.y + box.height * 0.18);
    await page.mouse.up();
  }

  await expect(page.getByText('1 area marked')).toBeVisible();
  await expect(page.locator('[data-overlay] .redact-mark')).toHaveCount(1);
  await page.locator('[data-stage] [data-page-index="1"]').scrollIntoViewIfNeeded();
  await expect(page.getByRole('img', { name: 'Preview of page 2' })).toBeVisible();
  await expect(page.locator('[data-stage] [data-page-index="1"] .redact-mark')).toHaveCount(0);
  await page.getByRole('button', { name: 'Apply redactions' }).click();
  const bytes = await downloadPdf(page);
  const output = getDocument({ data: new Uint8Array(bytes) });
  try {
    const document = await output.promise;
    expect(document.numPages).toBe(2);
    expect(await document.getAttachments()).toBeNull();
    expect((await document.getMetadata()).info).not.toMatchObject({ Title: 'Confidential source title' });
    for (const number of [1, 2]) {
      const renderedPage = await document.getPage(number);
      expect((await renderedPage.getTextContent()).items).toHaveLength(0);
      expect(await renderedPage.getAnnotations()).toHaveLength(0);
    }
  } finally {
    await output.destroy();
  }
  expect(uploads).toEqual([]);

  await page.goto('/app/pdf-viewer/');
  await pickPdf(page, bytes, 'redacted.pdf');
  const canvas = page.locator('[data-sheet] canvas');
  await expect(canvas).toBeVisible();
  const pixels = await canvas.evaluate((node: HTMLCanvasElement) => {
    const pixel = (x: number, y: number) => Array.from(node.getContext('2d')!.getImageData(
      Math.floor(node.width * x), Math.floor(node.height * y), 1, 1,
    ).data);
    return [pixel(0.2, 0.12), pixel(0.81, 0.12)];
  });
  expect(pixels[0]).toEqual([0, 0, 0, 255]);
  expect(pixels[1]).toEqual([0, 255, 0, 255]);
});

test('a guest can search a rotated English scan in a mixed PDF without uploading it', async ({ page }) => {
  const pdf = await sourcePdf();
  const scan = pdf.addPage([400, 500]);
  scan.setRotation(degrees(90));
  const fixture = await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="960" height="240"><rect width="960" height="240" fill="white"/><text x="40" y="145" font-family="Arial, sans-serif" font-size="80" fill="black">SAMPLE INVOICE 1482</text></svg>')).png().toBuffer();
  scan.drawImage(await pdf.embedPng(fixture), { x: 300, y: 40, width: 320, height: 80, rotate: degrees(90) });
  await page.goto('/app/pdf-ocr/');
  const origin = new URL(page.url()).origin;
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (!request.url().startsWith(origin) || request.method() !== 'GET' || request.postDataBuffer()) uploads.push(request.url());
  });
  await pickPdf(page, await pdf.save(), 'invoice.pdf');
  await page.getByRole('button', { name: 'Recognize text' }).click();
  await expect(page.getByRole('link', { name: /Download PDF/ })).toBeVisible({ timeout: 20_000 });
  const bytes = await downloadPdf(page);
  expect(await readText(bytes)).toEqual(['Original PDF text', 'SAMPLE INVOICE 1482']);
  const output = getDocument({ data: new Uint8Array(bytes) });
  try {
    const document = await output.promise;
    const scanPage = await document.getPage(2);
    expect(scanPage.getViewport({ scale: 1 })).toMatchObject({ width: 500, height: 400 });
    const operators = await scanPage.getOperatorList();
    expect(operators.argsArray[operators.fnArray.indexOf(OPS.setTextRenderingMode)]).toEqual([3]);
  } finally {
    await output.destroy();
  }
  expect(uploads).toEqual([]);
});
