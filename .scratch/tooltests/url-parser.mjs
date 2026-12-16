export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(600);

  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/URL Parser/i.test(h), `heading is URL Parser (got: ${h})`);
  t.assert(/UTM Cleaner/i.test(h), `heading mentions UTM Cleaner (got: ${h})`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body preview: ${body0.slice(0, 500).replace(/\s+/g, ' ')}`);
  t.assert(/Full URL/i.test(body0), 'label "Full URL (including https://)" present');
  t.assert(/Parse URL/i.test(body0), 'Parse URL action/button present in page text');

  const inputCount = await t.page.locator('input[name="input"], textarea[name="input"]').count();
  t.note(`input[name=input] count=${inputCount}`);
  t.assert(inputCount > 0, 'input field name="input" present');

  const parseBtn = t.page.getByRole('button', { name: /Parse URL/i });
  t.assert((await parseBtn.count()) > 0, 'Parse URL button present');

  // PRIMARY custom use case: realistic e-commerce URL with tracking + real params + hash
  const customUrl = 'https://www.example-shop.com/products/wireless-headphones?color=midnight-blue&utm_source=google&utm_medium=cpc&gclid=abc123XYZ&size=large#reviews';
  const expectedOrigin = 'https://www.example-shop.com';
  const expectedHostname = 'www.example-shop.com';
  const expectedPath = '/products/wireless-headphones';
  const expectedHash = '#reviews';
  const expectedClean = 'https://www.example-shop.com/products/wireless-headphones?color=midnight-blue&size=large#reviews';
  t.note(`customUrl: ${customUrl}`);
  t.note(`expectedClean: ${expectedClean}`);

  try {
    await t.fill('input', customUrl);
  } catch (e) {
    t.note(`fill('input') failed (${e.message}), falling back to fillFirstInput`);
    await t.fillFirstInput(customUrl);
  }
  await t.page.waitForTimeout(300);

  let fieldVal = '';
  try {
    fieldVal = await t.page.locator('input[name="input"], textarea[name="input"]').first().inputValue();
  } catch {
    fieldVal = await t.page.locator('input[type="text"], input[type="url"], textarea').first().inputValue().catch(() => '');
  }
  t.note(`field value: ${fieldVal}`);
  t.assert(fieldVal === customUrl, 'input field holds custom realistic URL');

  await t.clickButton(/Parse URL/i);
  await t.page.waitForTimeout(500);

  // Poll for expected clean URL in output/body (waitSettled may return early on placeholder)
  async function getCombined() {
    const out = await t.outputText().catch(() => '');
    const body = await t.page.locator('body').innerText().catch(() => '');
    const meta = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-meta]');
      return el ? (el.textContent || '').trim() : '';
    }).catch(() => '');
    return { out, body, meta, combined: `${out}\n${body}\n${meta}` };
  }

  let combined = '';
  let outOnly = '';
  let meta = '';
  const started = Date.now();
  while (Date.now() - started < 20000) {
    const c = await getCombined();
    combined = c.combined; outOnly = c.out; meta = c.meta;
    if (combined.includes(expectedClean)) break;
    const err = await t.errorText().catch(() => '');
    if (err && Date.now() - started > 5000 && !combined.includes(expectedClean)) {
      // keep polling a bit
    }
    await t.page.waitForTimeout(400);
  }

  const settled = await t.waitSettled(5000).catch(() => ({ kind: 'timeout' }));
  t.note(`settled kind=${settled.kind}`);
  const final = await getCombined();
  combined = final.combined; outOnly = final.out; meta = final.meta;
  const errTxt = await t.errorText().catch(() => '');
  t.note(`meta: ${meta}`);
  t.note(`outputText preview: ${(outOnly || '').slice(0, 800).replace(/\s+/g, ' ')}`);
  t.note(`combined preview: ${combined.slice(0, 1000).replace(/\s+/g, ' ')}`);
  t.note(`errorText: ${errTxt}`);

  t.assert(!errTxt, `no tool error after Parse URL${errTxt ? ': ' + errTxt : ''}`);
  t.assert(outOnly.length > 0 || combined.length > 0, 'output/body non-empty after parse');
  t.assert(combined.includes(expectedClean), `output contains exact clean tracking-free URL: ${expectedClean}`);
  t.assert(combined.includes(expectedOrigin), `output contains origin ${expectedOrigin}`);
  t.assert(combined.includes(expectedPath), `output contains pathname ${expectedPath}`);
  t.assert(combined.includes(expectedHash), `output contains hash ${expectedHash}`);
  t.assert(combined.includes(expectedHostname), `output/meta contains hostname ${expectedHostname}`);
  t.assert(/5\s+query param/i.test(combined), 'meta/output says 5 query param(s)');
  // param breakdown: real params visible as Param rows (or k=v somewhere)
  t.assert(combined.includes('midnight-blue'), 'output contains param value midnight-blue (color)');
  t.assert(combined.includes('large'), 'output contains param value large (size)');
  t.assert(combined.includes('utm_source'), 'output breakdown mentions utm_source param');
  t.assert(combined.includes('google'), 'output breakdown contains utm_source value google');
  t.assert(combined.includes('gclid'), 'output breakdown mentions gclid param');
  // Clean URL itself must not contain tracking keys — the exact clean string asserted above proves this,
  // double-check no tracking inside that exact substring
  const idxClean = combined.indexOf(expectedClean);
  t.assert(idxClean >= 0 && !expectedClean.includes('utm_') && !expectedClean.includes('gclid'), 'expected clean URL has no utm_/gclid tracking');

  // Optional download if workbench offers one (do not fail on absence — output verification above is primary)
  const clickedDl = await t.clickDownloadLink().catch(() => false);
  if (clickedDl) {
    const saved = await t.saveDownloads();
    t.note(`downloads after click: ${JSON.stringify(saved)}`);
    t.assert(saved.length > 0, 'download captured when download link present');
    t.assert(saved.some((d) => d.bytes > 0), 'download non-empty');
  } else {
    t.note('no download link offered — verified via output text');
    const saved = await t.saveDownloads();
    t.note(`downloads (none expected): ${JSON.stringify(saved)}`);
  }

  // SECONDARY: Try sample (in addition to custom, not instead of)
  const hadSample = await t.clickSample().catch(() => false);
  t.note(`clickSample returned: ${hadSample}`);
  if (hadSample) {
    const sampleClean = 'https://scribbleminds.example/pdf-tools/merge-pdf/#workspace';
    const sStarted = Date.now();
    let sCombined = '';
    while (Date.now() - sStarted < 15000) {
      const c = await getCombined();
      sCombined = c.combined;
      if (sCombined.includes(sampleClean)) break;
      await t.page.waitForTimeout(400);
    }
    t.note(`sample combined preview: ${sCombined.slice(0, 800).replace(/\s+/g, ' ')}`);
    t.assert(sCombined.includes(sampleClean), `Try sample produces clean URL ${sampleClean}`);
    t.assert(sCombined.includes('scribbleminds.example'), 'sample output contains hostname scribbleminds.example');
    t.assert(sCombined.includes('/pdf-tools/merge-pdf/'), 'sample output contains pathname /pdf-tools/merge-pdf/');
    const err2 = await t.errorText().catch(() => '');
    t.assert(!err2, `no error after Try sample${err2 ? ': ' + err2 : ''}`);
  } else {
    t.note('no Try sample button found — custom case already verified');
  }
}
