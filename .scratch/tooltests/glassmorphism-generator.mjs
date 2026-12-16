export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(h && /glassmorphism/i.test(h), `heading contains Glassmorphism: ${h}`);

  const body1 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/backdrop-filter/i.test(body1) || /frosted-glass/i.test(body1), 'page describes frosted-glass backdrop-filter CSS');
  t.assert(/Generate Glass CSS/i.test(body1), 'primary action "Generate Glass CSS" visible');

  // Inventory controls
  const blurCount = await t.page.locator('input[name="blur"]').count();
  const opacityCount = await t.page.locator('input[name="opacity"]').count();
  t.note(`blur inputs=${blurCount} opacity inputs=${opacityCount}`);
  t.assert(blurCount > 0, 'blur number input exists');
  t.assert(opacityCount > 0, 'opacity number input exists');

  if (blurCount > 0) {
    const initialBlur = await t.page.locator('input[name="blur"]').first().inputValue().catch(() => '');
    t.note(`initial blur=${initialBlur}`);
  }

  // PRIMARY real use case with CUSTOM realistic values (not defaults 14 / 0.24, not just Try sample)
  // A customer building a pricing/modal card over a photo hero: strong blur, milky tint.
  const CUSTOM_BLUR = '18';
  const CUSTOM_OPACITY = '0.32';

  let filledViaHarness = true;
  try {
    await t.fill('blur', CUSTOM_BLUR);
    await t.fill('opacity', CUSTOM_OPACITY);
  } catch (e) {
    filledViaHarness = false;
    t.note(`t.fill failed, falling back to page locators: ${e.message}`);
    await t.page.locator('input[name="blur"]').first().fill(CUSTOM_BLUR);
    await t.page.locator('input[name="opacity"]').first().fill(CUSTOM_OPACITY);
  }
  t.note(`filledViaHarness=${filledViaHarness}`);

  const blurVal = blurCount ? await t.page.locator('input[name="blur"]').first().inputValue().catch(() => '') : '';
  const opacityVal = opacityCount ? await t.page.locator('input[name="opacity"]').first().inputValue().catch(() => '') : '';
  t.note(`after fill blur=${blurVal} opacity=${opacityVal}`);
  t.assert(String(blurVal) === CUSTOM_BLUR, `blur set to custom 18 (got ${blurVal})`);
  // opacity may normalise formatting; accept 0.32
  t.assert(Number(opacityVal) === 0.32, `opacity set to custom 0.32 (got ${opacityVal})`);

  // Run the way a customer would: primary action button
  await t.clickButton(/Generate Glass CSS/i);
  await t.page.waitForTimeout(800);

  const settled = await t.waitSettled(15000);
  t.note(`settled kind=${settled.kind} outputLen=${(settled.output || '').length}`);
  if (settled.kind === 'error') {
    t.note(`settled error: ${settled.error}`);
  }

  // Semantic verification: output area and/or full body must contain transformed custom values
  let outText = '';
  try { outText = await t.outputText(); } catch {}
  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  const combined = `${outText}\n${bodyAfter}`;
  t.note(`outputText snippet: ${(outText || '').slice(0, 500)}`);

  t.assert(settled.kind !== 'error', `no tool error after Generate (kind=${settled.kind})`);
  t.assert(/backdrop-filter:\s*blur\(18px\)/.test(combined), 'output contains backdrop-filter: blur(18px) for custom blur 18');
  t.assert(/-webkit-backdrop-filter:\s*blur\(18px\)/.test(combined), 'output contains -webkit-backdrop-filter: blur(18px)');
  t.assert(/rgba\(255,\s*255,\s*255,\s*0\.32\)/.test(combined), 'output contains rgba(255, 255, 255, 0.32) for custom opacity 0.32');
  t.assert(/border-radius:\s*12px/.test(combined), 'output contains border-radius: 12px glass card radius');
  // Meta line if rendered in output area
  const hasMeta = /18px blur.*32% tint|Glassmorphism.*18px/i.test(combined);
  t.note(`hasMeta 18px/32%: ${hasMeta}`);
  t.assert(hasMeta || /rgba\(255,\s*255,\s*255,\s*0\.32\)/.test(outText || combined), 'output meta/text reflects 18px blur and 32% tint');

  // If a download link exists, try to capture it (expected for text/code tools it may not exist)
  const hasDownload = await t.clickDownloadLink().catch(() => false);
  t.note(`clickDownloadLink=${hasDownload}`);
  const saved = await t.saveDownloads();
  if (saved.length) {
    t.note(`downloads: ${JSON.stringify(saved)}`);
    t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty if present');
  } else {
    t.note('no download captured (expected: CSS text output tool)');
    // Text output already asserted above is the semantic result for this code-generator tool
    t.assert((outText || combined).length > 50, 'non-empty CSS text output present instead of download');
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no final tool error text (got: ${err || 'none'})`);
}
