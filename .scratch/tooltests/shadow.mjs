export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.assert(/Shadow Generator/i.test(h), `heading is Shadow Generator: ${h.trim()}`);
  t.note(`heading: ${h.trim()}`);

  // Verify primary controls present
  for (const name of ['x', 'y', 'blur', 'spread', 'color', 'opacity']) {
    const count = await t.page.locator(`[name="${name}"]`).count();
    t.assert(count > 0, `field ${name} present`);
  }

  // Custom realistic input — distinct from defaults (0,10,24,0,#051c2c,0.25)
  await t.fill('x', '12');
  await t.fill('y', '18');
  await t.fill('blur', '36');
  await t.fill('spread', '4');
  try {
    await t.fill('color', '#ff5533');
  } catch (e) {
    t.note(`color fill via harness failed, using evaluate: ${String(e).slice(0, 150)}`);
    await t.page.locator('[name="color"]').first().evaluate((el) => {
      el.value = '#ff5533';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }
  await t.fill('opacity', '0.45');

  // Verify field values stuck before running
  const vals = await t.page.evaluate(() => {
    const g = (n) => document.querySelector(`[name="${n}"]`)?.value ?? '';
    return { x: g('x'), y: g('y'), blur: g('blur'), spread: g('spread'), color: g('color'), opacity: g('opacity') };
  });
  t.note(`field values before run: ${JSON.stringify(vals)}`);
  t.assert(vals.x === '12' && vals.y === '18' && vals.blur === '36' && vals.spread === '4', 'numeric fields set to custom values');
  t.assert(String(vals.opacity) === '0.45', `opacity set to 0.45 (got ${vals.opacity})`);
  t.assert(String(vals.color).toLowerCase() === '#ff5533', `color set to #ff5533 (got ${vals.color})`);

  // Run the way a customer would
  await t.clickButton(/Shadow Generator/);

  const expected = 'box-shadow: 12px 18px 36px 4px rgba(255, 85, 51, 0.45);';
  let output = '';
  let err = '';
  const started = Date.now();
  while (Date.now() - started < 30000) {
    output = await t.outputText();
    err = await t.errorText();
    if (err) break;
    if (output && output.includes('12px 18px 36px 4px')) break;
    // also check whole body in case output container differs
    if (!output) {
      const body = await t.page.evaluate(() => document.body?.innerText || '').catch(() => '');
      if (body.includes('12px 18px 36px 4px')) { output = body; break; }
    }
    await t.page.waitForTimeout(500);
  }
  t.note(`output after poll: ${output.slice(0, 400)}`);
  t.note(`error: ${err}`);

  t.assert(!err, `no tool error (got: ${err || 'none'})`);
  t.assert(output.length > 0, 'output non-empty after run');
  t.assert(output.includes(expected), `output contains exact expected CSS: ${expected}`);
  t.assert(output.includes('rgba(255, 85, 51, 0.45)'), 'output RGBA reflects #ff5533 at 0.45 opacity');
  t.assert(!output.includes('0px 10px 24px 0px rgba(5, 28, 44, 0.25)'), 'output is not the default shadow');

  // Check swatch preview reflects custom shadow if present
  const swatchShadow = await t.page.evaluate(() => {
    const els = [...document.querySelectorAll('*')];
    const hit = els.map((el) => el.getAttribute('style') || '').find((s) => /box-shadow/i.test(s));
    return hit || '';
  }).catch(() => '');
  t.note(`swatch inline style: ${swatchShadow}`);
  if (swatchShadow) {
    t.assert(/12px/.test(swatchShadow) || /rgba\(255,\s*85,\s*51/.test(swatchShadow), 'preview swatch style reflects custom shadow');
  }

  // Try download/copy affordances if a download link appears (text tool may not offer one)
  const downloaded = await t.clickDownloadLink().catch(() => false);
  if (downloaded) {
    const saved = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(saved)}`);
    if (saved.length) {
      t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
      // text/css download magic is 'data' in harness; just check non-empty above
    }
  } else {
    t.note('no download link offered (CSS text output is the primary result)');
  }
}
