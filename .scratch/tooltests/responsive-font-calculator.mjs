export default async function run(t) {
  await t.goto();
  await t.page.waitForFunction(
    () => !!document.querySelector('input[name="minSize"]'),
    null,
    { timeout: 15000 }
  ).catch(() => {});
  await t.page.waitForTimeout(500);

  const h = (await t.heading()) || '';
  t.note(`heading: ${h.trim()}`);
  t.assert(/Responsive Font Calculator/i.test(h), `heading is Responsive Font Calculator (got: ${h.trim()})`);

  // Controls present with defaults 16 / 32 / 360 / 1200
  const defaults = { minSize: '16', maxSize: '32', minViewport: '360', maxViewport: '1200' };
  for (const [name, exp] of Object.entries(defaults)) {
    const loc = t.page.locator(`input[name="${name}"]`);
    const count = await loc.count().catch(() => 0);
    t.assert(count >= 1, `control present: ${name} count=${count}`);
    if (count) {
      const v = await loc.first().inputValue().catch(() => '');
      t.note(`${name} initial=${v}`);
      t.assert(String(v) === exp, `${name} default is ${exp} (got ${v})`);
    }
  }

  const body0 = await t.page.evaluate(() => document.body?.innerText || '').catch(() => '');
  t.assert(/Min size/i.test(body0), 'label Min size visible');
  t.assert(/Max size/i.test(body0), 'label Max size visible');
  t.assert(/Min viewport \(px\)/i.test(body0), 'label Min viewport (px) visible');
  t.assert(/Max viewport \(px\)/i.test(body0), 'label Max viewport (px) visible');

  const btnCount = await t.page.getByRole('button', { name: /Responsive Font Calculator/i }).count().catch(() => 0);
  t.note(`primary button count=${btnCount}`);
  t.assert(btnCount >= 1, `primary action button present count=${btnCount}`);

  async function readCombined() {
    return t.page.evaluate(() => {
      const meta = document.querySelector('[data-wb-meta]');
      const out = document.querySelector('[data-wb-output]');
      return [
        meta ? meta.textContent || '' : '',
        out ? out.textContent || '' : '',
        document.body?.innerText || '',
      ].join('\n');
    }).catch(() => '');
  }

  async function readRows() {
    return t.page.evaluate(() => {
      const rows = [...document.querySelectorAll('[data-wb-output] table tr')];
      return rows.map((tr) => [...tr.children].map((c) => (c.textContent || '').trim()));
    }).catch(() => []);
  }

  async function waitForClamp(needle, timeoutMs = 20000) {
    const start = Date.now();
    let combined = '';
    while (Date.now() - start < timeoutMs) {
      combined = await readCombined();
      if (combined.includes(needle)) return combined;
      const err = await t.errorText().catch(() => '');
      if (err) { t.note(`error during poll: ${err}`); break; }
      await t.page.waitForTimeout(400);
    }
    t.note(`waitForClamp timeout needle=${needle}`);
    return combined;
  }

  async function runCase({ minSize, maxSize, minViewport, maxViewport, expectedClamp, midLabel, midSize }, label) {
    await t.fill('minSize', String(minSize));
    await t.fill('maxSize', String(maxSize));
    await t.fill('minViewport', String(minViewport));
    await t.fill('maxViewport', String(maxViewport));

    for (const [name, exp] of Object.entries({ minSize, maxSize, minViewport, maxViewport })) {
      const v = await t.page.locator(`input[name="${name}"]`).first().inputValue().catch(() => '');
      t.assert(String(v) === String(exp), `${label}: field ${name} set to ${exp} (got ${v})`);
    }

    // Run the way a customer would: click primary action
    let clicked = false;
    try {
      await t.clickButton(/Responsive Font Calculator/i);
      clicked = true;
    } catch (e) {
      t.note(`${label}: clickButton failed: ${String(e).slice(0, 300)}`);
    }
    t.note(`${label}: primary button clicked=${clicked}`);

    // Poll until output reflects OUR custom input (not default placeholder:
    // clamp(16px, 9.14px + 1.905vw, 32px))
    const combined = await waitForClamp(expectedClamp, 20000);
    await t.page.waitForTimeout(400);
    const finalCombined = await readCombined();
    const rows = await readRows();
    const err = await t.errorText().catch(() => '');
    t.note(`${label}: error="${err || ''}" rows=${JSON.stringify(rows)}`);
    t.note(`${label}: combined snippet=${finalCombined.slice(0, 1200).replace(/\s+/g, ' ')}`);

    t.assert(!err, `${label}: no tool error after run`);
    t.assert(finalCombined.includes(expectedClamp), `${label}: output contains expected clamp ${expectedClamp}`);
    t.assert(finalCombined.includes(`font-size: ${expectedClamp};`), `${label}: output contains full font-size declaration`);
    t.assert(finalCombined.includes(`${minSize}px`) && finalCombined.includes(`${maxSize}px`), `${label}: clamp bounds ${minSize}px/${maxSize}px present`);
    t.assert(rows.length >= 3, `${label}: result table has >=3 rows (got ${rows.length}): ${JSON.stringify(rows)}`);
    if (rows.length >= 2) {
      t.assert(rows.some((r) => r.join(' ').includes(`${minSize}px`)), `${label}: table shows min ${minSize}px row`);
      t.assert(rows.some((r) => r.join(' ').includes(`${maxSize}px`)), `${label}: table shows max ${maxSize}px row`);
      if (midLabel) t.assert(rows.some((r) => r.join(' ').includes(midLabel)), `${label}: table shows midpoint viewport ${midLabel}`);
      if (midSize) t.assert(rows.some((r) => r.join(' ').includes(midSize)), `${label}: table shows midpoint font ${midSize}`);
    }
    return finalCombined;
  }

  // PRIMARY realistic custom case: hero/body heading scaling 18px (375px phone)
  // to 48px (1440px desktop). NOT the defaults (16/32 over 360/1200).
  // slope = (48-18)/(1440-375)*100 = 2.8169 -> 2.817vw
  // intercept = 18 - (30/1065)*375 = 7.4366 -> 7.44px
  // midpoint viewport = 908px, midpoint size = 33.0px
  const primary = await runCase({
    minSize: 18, maxSize: 48, minViewport: 375, maxViewport: 1440,
    expectedClamp: 'clamp(18px, 7.44px + 2.817vw, 48px)',
    midLabel: '908px', midSize: '33.0px',
  }, 'primary');
  t.assert(!primary.includes('clamp(16px, 9.14px + 1.905vw, 32px)'), 'primary: output is not the default clamp');

  // SECOND custom case to prove recalculation (not stale):
  // slope = (28-14)/(1024-320)*100 = 1.9886 -> 1.989vw
  // intercept = 14 - (14/704)*320 = 7.6364 -> 7.64px
  // midpoint viewport = 672px, midpoint size = 21.0px
  const second = await runCase({
    minSize: 14, maxSize: 28, minViewport: 320, maxViewport: 1024,
    expectedClamp: 'clamp(14px, 7.64px + 1.989vw, 28px)',
    midLabel: '672px', midSize: '21.0px',
  }, 'second');
  t.assert(second.includes('clamp(14px, 7.64px + 1.989vw, 28px)'), 'second: output updated to second clamp (not stale primary)');
  t.assert(!second.includes('clamp(18px, 7.44px + 2.817vw, 48px)'), 'second: primary clamp replaced in output');

  // Download is optional for this text/code tool; if present, it must be non-empty.
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  t.note(`clickDownloadLink=${dlClicked}`);
  if (dlClicked) {
    await t.page.waitForTimeout(800);
    const saved = await t.saveDownloads().catch(() => []);
    t.note(`downloads=${JSON.stringify(saved)}`);
    if (saved.length) t.assert(saved.every((d) => d.bytes > 0), 'any downloads non-empty');
  } else {
    const saved = await t.saveDownloads().catch(() => []);
    t.note(`no download link; downloads=${JSON.stringify(saved)} (text output is the result)`);
    if (saved.length) t.assert(saved.every((d) => d.bytes > 0), 'any downloads non-empty');
  }
}
