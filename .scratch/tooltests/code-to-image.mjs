export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/code\s*to\s*image/i.test(h), `heading is Code To Image (got: ${h.trim()})`);

  // Controls present
  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount >= 1, `code textarea[name=input] present (count=${textareaCount})`);
  const runBtnCount = await t.page.getByRole('button', { name: 'Code To Image' }).count();
  t.assert(runBtnCount >= 1, `primary Code To Image button present (count=${runBtnCount})`);
  const sampleCount = await t.page.getByRole('button', { name: 'Try sample' }).count();
  t.assert(sampleCount >= 1, `Try sample button present (count=${sampleCount})`);

  // PRIMARY real use case: custom realistic code (NOT the sample)
  const custom = [
    'const customer = "QA-IMAGE-9ZK2";',
    'function greet(name) {',
    '  return "Hello " + name + " from ScribbleMinds";',
    '}',
    'console.log(greet(customer));',
  ].join('\n');
  // 5 lines => height = 5*28+72 = 212, width fixed 1200 per tool logic
  await t.fill('input', custom);
  const filledVal = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filledVal.includes('QA-IMAGE-9ZK2') && filledVal.includes('greet(customer)'), 'textarea filled with custom code containing unique token QA-IMAGE-9ZK2');

  // Run the way a customer would: click primary action
  await t.clickButton('Code To Image');
  t.note('clicked Code To Image primary button');

  // Poll until output reflects OUR custom input (not placeholder/sample).
  // Meta lives in [data-wb-meta], outside [data-wb-output]; preview is an <img>.
  let meta = '';
  let lastErr = '';
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    meta = await t.page.locator('[data-wb-meta]').textContent().then((s) => (s || '').trim()).catch(() => '');
    lastErr = await t.errorText().catch(() => '');
    if (meta.includes('Rendered 5 line(s)') && meta.includes('1200')) break;
    if (lastErr) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`meta: ${meta}; error: ${lastErr}`);
  t.assert(/Rendered 5 line\(s\)/.test(meta), `meta reports Rendered 5 line(s) for custom input (got: ${meta})`);
  t.assert(meta.includes('1200×212') || meta.includes('1200x212') || (meta.includes('1200') && meta.includes('212')), `meta reports 1200x212 PNG size for 5-line input (got: ${meta})`);
  t.assert(!lastErr, `no tool error after run (got: ${lastErr})`);

  // Preview image should be present with natural dimensions matching meta
  let dims = null;
  const deadline2 = Date.now() + 15000;
  while (Date.now() < deadline2) {
    dims = await t.page.evaluate(() => {
      const img = document.querySelector('img.wb-img-preview, img[alt*="code.png"]');
      if (!img) return null;
      return { naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight, complete: img.complete, alt: img.alt || '' };
    }).catch(() => null);
    if (dims && dims.complete && dims.naturalWidth > 0) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`preview dims: ${JSON.stringify(dims)}`);
  t.assert(!!dims, 'preview img for code.png present in output');
  t.assert(dims && dims.naturalWidth === 1200, `preview naturalWidth is 1200 (got: ${dims && dims.naturalWidth})`);
  t.assert(dims && dims.naturalHeight === 212, `preview naturalHeight is 212 for 5 lines (got: ${dims && dims.naturalHeight})`);

  // Download the PNG and verify magic/bytes
  const clicked = await t.clickDownloadLink(/Download code\.png/i);
  t.assert(clicked, 'Download code.png link clicked');
  // give download event a moment if not already captured
  await t.page.waitForTimeout(800);
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length >= 1, `download captured (count=${dl.length})`);
  if (dl.length) {
    t.assert(dl[0].name === 'code.png', `download filename is code.png (got: ${dl[0].name})`);
    t.assert(dl[0].bytes > 800, `download non-empty / sizable PNG (bytes=${dl[0].bytes})`);
    t.assert(dl[0].magic === 'png', `download magic is png (got: ${dl[0].magic})`);
  }
}
