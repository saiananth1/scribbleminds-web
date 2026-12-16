export default async function run(t) {
  const { page } = t;

  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/PDF Viewer/i.test(h), `heading is PDF Viewer: "${h.trim()}"`);

  const choose = page.getByRole('button', { name: /Choose PDF/i }).first();
  t.assert(await choose.count() > 0, 'Choose PDF button present');
  await choose.waitFor({ state: 'visible', timeout: 15000 }).catch(() => {});
  // Wait until JS enables the picker
  await page.waitForFunction(() => {
    const b = [...document.querySelectorAll('button')].find((x) => /Choose PDF/i.test(x.textContent || ''));
    return b && !b.disabled;
  }, { timeout: 15000 }).catch(() => {});
  const chooseEnabled = await choose.isEnabled().catch(() => false);
  t.assert(chooseEnabled, 'Choose PDF button enabled');

  const fileCount = await page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, `file input present (count=${fileCount})`);

  // PRIMARY use case: customer uploads their own PDF (fixture sample.pdf, 2 pages)
  await t.uploadFirst(['sample.pdf']);
  t.note('uploaded sample.pdf');

  // Wait for the preview canvas to render page 1
  await page.locator('[data-sheet] canvas').first()
    .waitFor({ state: 'visible', timeout: 25000 }).catch(() => {});
  await page.waitForFunction(() => {
    const s = document.querySelector('[data-preview-status]');
    return s && /ready/i.test(s.textContent || '');
  }, { timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(500);

  const statusText = await page.locator('[data-status]').first().textContent().catch(() => '');
  const previewStatus = await page.locator('[data-preview-status]').first().textContent().catch(() => '');
  const pageCountText = await page.locator('[data-page-count]').first().textContent().catch(() => '');
  const canvasCount = await page.locator('[data-sheet] canvas').count();
  const canvasLabel = await page.locator('[data-sheet] canvas').first().getAttribute('aria-label').catch(() => '');
  const pageVal1 = await page.locator('[data-page]').first().inputValue().catch(() => '');
  t.note(`status="${statusText}" preview="${previewStatus}" count="${pageCountText}" canvases=${canvasCount} label="${canvasLabel}" pageVal=${pageVal1}`);

  t.assert(canvasCount > 0, `preview canvas rendered (count=${canvasCount})`);
  t.assert(/sample\.pdf/.test(statusText || '') && /2\s*pages/.test(statusText || ''), `status shows sample.pdf · 2 pages: "${statusText}"`);
  t.assert(/of 2/.test(pageCountText || ''), `page count shows "of 2": "${pageCountText}"`);
  t.assert(/Page 1 ready/i.test(previewStatus || ''), `preview status Page 1 ready: "${previewStatus}"`);
  t.assert(/page 1/i.test(canvasLabel || ''), `canvas aria-label mentions page 1: "${canvasLabel}"`);
  t.assert(pageVal1 === '1' || pageVal1 === '1.0', `page number input is 1 initially: "${pageVal1}"`);

  const canvasBox = await page.locator('[data-sheet] canvas').first().boundingBox().catch(() => null);
  t.assert(!!canvasBox && canvasBox.width > 50 && canvasBox.height > 50, `canvas has rendered size ${canvasBox ? Math.round(canvasBox.width) + 'x' + Math.round(canvasBox.height) : 'none'}`);

  // Navigate to page 2 like a reader would
  await t.clickButton(/Next page/i);
  await page.waitForFunction(() => {
    const s = document.querySelector('[data-preview-status]');
    const inp = document.querySelector('[data-page]');
    return s && /Page 2 ready/i.test(s.textContent || '') && inp && inp.value === '2';
  }, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(400);
  const preview2 = await page.locator('[data-preview-status]').first().textContent().catch(() => '');
  const pageVal2 = await page.locator('[data-page]').first().inputValue().catch(() => '');
  const canvasLabel2 = await page.locator('[data-sheet] canvas').first().getAttribute('aria-label').catch(() => '');
  t.note(`after Next: preview="${preview2}" pageVal=${pageVal2} label="${canvasLabel2}"`);
  t.assert(/Page 2 ready/i.test(preview2 || ''), `after Next page preview Page 2 ready: "${preview2}"`);
  t.assert(pageVal2 === '2', `page number input is 2 after Next: "${pageVal2}"`);
  t.assert(/page 2/i.test(canvasLabel2 || ''), `canvas aria-label mentions page 2: "${canvasLabel2}"`);

  // Zoom in like a reader inspecting details (100% -> 125%)
  const zoomBefore = (await page.locator('[data-zoom]').first().textContent().catch(() => '') || '').trim();
  await t.clickButton(/Zoom in/i);
  await page.waitForFunction(() => {
    const z = document.querySelector('[data-zoom]');
    return z && /125%/.test(z.textContent || '');
  }, { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(400);
  const zoomAfter = (await page.locator('[data-zoom]').first().textContent().catch(() => '') || '').trim();
  t.note(`zoom before=${zoomBefore} after=${zoomAfter}`);
  t.assert(zoomBefore === '100%', `zoom starts at 100%: "${zoomBefore}"`);
  t.assert(zoomAfter === '125%', `zoom in changes to 125%: "${zoomAfter}"`);

  // Back to page 1 via Previous — proves bidirectional navigation
  await t.clickButton(/Previous page/i);
  await page.waitForFunction(() => {
    const s = document.querySelector('[data-preview-status]');
    return s && /Page 1 ready/i.test(s.textContent || '');
  }, { timeout: 10000 }).catch(() => {});
  const previewBack = await page.locator('[data-preview-status]').first().textContent().catch(() => '');
  t.assert(/Page 1 ready/i.test(previewBack || ''), `Previous page returns to Page 1: "${previewBack}"`);

  // Download the original PDF back (primary verifiable output of the viewer)
  const dlClicked = await t.clickDownloadLink(/Download original PDF/i);
  t.assert(dlClicked, 'Download original PDF link clicked');
  await page.waitForTimeout(1200);
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, `download captured (${saved.length})`);
  t.assert(saved.some((d) => d.bytes > 0), 'download non-empty');
  t.assert(saved.some((d) => d.magic === 'pdf'), `download magic is pdf: ${saved.map((d) => d.magic).join(',')}`);
  // Fixture sample.pdf is 885 bytes; downloaded original should be same size-ish (>500)
  t.assert(saved.some((d) => d.bytes > 500), `download size plausible for sample.pdf (>500 bytes): ${saved.map((d) => d.bytes).join(',')}`);
  t.assert(saved.some((d) => /sample\.pdf/i.test(d.name || '')), `download filename is sample.pdf: ${saved.map((d) => d.name).join(',')}`);

  // Primary action button: Print PDF (prepares print images then requests print dialog)
  await t.clickButton(/Print PDF/i);
  // Poll status for print preparation / dialog request (headless print dialog is suppressed)
  let printStatus = '';
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {
    printStatus = (await page.locator('[data-status]').first().textContent().catch(() => '') || '').trim();
    if (/Print dialog requested/i.test(printStatus) || /Preparing page/i.test(printStatus)) break;
    await page.waitForTimeout(500);
  }
  t.note(`after Print PDF status="${printStatus}"`);
  t.assert(/Print dialog requested|Preparing page/i.test(printStatus), `Print PDF action ran (status: "${printStatus}")`);

  const err = await t.errorText();
  t.note(`final harness errorText="${err}"`);
}
