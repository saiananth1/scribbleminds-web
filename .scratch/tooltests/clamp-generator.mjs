export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/Fluid CSS clamp\(\) Generator/i.test(h || ''), `heading is Fluid CSS clamp() Generator (got: ${h})`);

  // Verify controls exist with defaults
  const fields = ['minSize', 'maxSize', 'minViewport', 'maxViewport'];
  for (const name of fields) {
    const loc = t.page.locator(`input[name="${name}"]`);
    const count = await loc.count();
    t.assert(count >= 1, `control present: ${name} count=${count}`);
    if (count) {
      const val = sniffVal(await loc.first().inputValue().catch(() => ''), null);
      t.note(`${name} initial=${val}`);
    }
  }
  const labelsText = await t.page.locator('body').innerText();
  t.assert(/Min font size \(px\)/.test(labelsText), 'label Min font size (px) visible');
  t.assert(/Max font size \(px\)/.test(labelsText), 'label Max font size (px) visible');
  t.assert(/Min viewport \(px\)/.test(labelsText), 'label Min viewport (px) visible');
  t.assert(/Max viewport \(px\)/.test(labelsText), 'label Max viewport (px) visible');
  const btnCount = await t.page.getByRole('button', { name: /Generate clamp/i }).count();
  t.assert(btnCount >= 1, `primary action button present count=${btnCount}`);

  // Custom realistic input: hero heading 20px on iPhone (375) to 64px on desktop (1440)
  // Expected: slope=(64-20)/(1440-375)=0.041314..., intercept=20-slope*375=4.507...
  // clamp(1.250rem, 0.2817rem + 4.1315vw, 4.000rem)
  await t.fill('minSize', '20');
  await t.fill('maxSize', '64');
  await t.fill('minViewport', '375');
  await t.fill('maxViewport', '1440');

  for (const [name, exp] of [['minSize','20'],['maxSize','64'],['minViewport','375'],['maxViewport','1440']]) {
    const v = await t.page.locator(`input[name="${name}"]`).first().inputValue().catch(() => '');
    t.assert(String(v) === exp, `field ${name} set to ${exp} (got ${v})`);
  }

  await t.clickButton(/Generate clamp/i);
  await t.page.waitForFunction(() => (document.querySelector('[data-wb-output]')?.textContent || '').includes('4.1315vw'), null, { timeout: 15000 }).catch(() => {});
  const settled = await t.waitSettled(15000);
  t.note(`settled kind=${settled.kind} error=${settled.error || ''}`);
  t.assert(settled.kind !== 'error', `no tool error after Generate (kind=${settled.kind} ${settled.error || ''})`);

  // Get output from wb-output or body fallback
  let out = '';
  try { out = await t.outputText(); } catch {}
  if (!out) {
    out = await t.page.evaluate(() => document.body.innerText || '');
  }
  t.note(`output snippet: ${(out || '').slice(0, 500)}`);
  const expectedClamp = 'clamp(1.250rem, 0.2817rem + 4.1315vw, 4.000rem)';
  const expectedCss = `font-size: ${expectedClamp};`;
  t.assert((out || '').includes(expectedClamp), `output contains expected clamp ${expectedClamp}`);
  t.assert((out || '').includes(expectedCss) || (out || '').includes('font-size:'), 'output contains font-size declaration');
  // meta line may be present in output area
  t.assert((out || '').includes('1.250rem') && (out || '').includes('4.000rem'), 'output clamp bounds are 20px(1.25rem) and 64px(4rem)');
  t.assert((out || '').includes('0.2817rem'), 'output intercept reflects 375px/1440px viewport slope');

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no error text visible (err=${err || 'none'})`);

  // Downloads are optional for this text tool; check if any exist and sanity check
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  t.note(`clickDownloadLink=${dlClicked}`);
  const saved = await t.saveDownloads().catch(() => []);
  t.note(`downloads=${JSON.stringify(saved)}`);
  if (saved.length) {
    t.assert(saved.every(d => d.bytes > 0), 'any downloads non-empty');
  } else {
    t.note('no download for text/code tool - output text is the result');
  }
}

function sniffVal(v, fb) { return v === '' ? fb : v; }
