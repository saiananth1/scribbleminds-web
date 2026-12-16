export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.assert(/spacing/i.test(h), `heading mentions spacing: ${h.trim()}`);
  t.note(`heading: ${h.trim()}`);

  const body0 = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/Base spacing unit/.test(body0), 'base spacing unit field label present');
  t.assert(/Build Scale/.test(body0), 'Build Scale action present');
  const unitCount = await t.page.locator('input[name="unit"]').count();
  t.assert(unitCount > 0, 'unit number input present');

  // PRIMARY real use case: custom 12px base unit (default is 8px)
  await t.fill('unit', '12');
  t.note('filled unit=12');
  await t.clickButton('Build Scale');
  t.note('clicked Build Scale');

  // Poll until output reflects OUR 12px input (not default 8px placeholder:
  // default space-12 would be 96px/6.000rem, custom space-12 is 144px/9.000rem)
  let out = '';
  let rows = [];
  let meta = '';
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    out = await t.outputText();
    meta = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-meta]');
      return el ? (el.textContent || '').trim() : '';
    }).catch(() => '');
    rows = await t.page.evaluate(() => {
      const trs = [...document.querySelectorAll('[data-wb-output] table tr')];
      return trs.map((tr) => [...tr.querySelectorAll('th,td')].map((c) => (c.textContent || '').trim()));
    }).catch(() => []);
    if (out.includes('144px') && out.includes('9.000rem') && meta.includes('12px')) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`meta: ${meta}`);
  t.note(`rows: ${JSON.stringify(rows)}`);
  t.note(`output-snippet: ${out.slice(0, 400)}`);

  t.assert(meta.includes('12px'), `meta reflects custom 12px base: ${meta}`);
  t.assert(rows.length >= 10, `scale has header + 9 steps (got ${rows.length} rows)`);
  const findRow = (token) => rows.find((r) => r[0] === token);
  const r05 = findRow('space-0.5');
  const r1 = findRow('space-1');
  const r3 = findRow('space-3');
  const r12 = findRow('space-12');
  t.assert(!!r05 && r05[1] === '6px' && r05[2] === '0.375rem', `space-0.5 = 6px/0.375rem: ${JSON.stringify(r05)}`);
  t.assert(!!r1 && r1[1] === '12px' && r1[2] === '0.750rem', `space-1 = 12px/0.750rem: ${JSON.stringify(r1)}`);
  t.assert(!!r3 && r3[1] === '36px' && r3[2] === '2.250rem', `space-3 = 36px/2.250rem: ${JSON.stringify(r3)}`);
  t.assert(!!r12 && r12[1] === '144px' && r12[2] === '9.000rem', `space-12 = 144px/9.000rem (custom-unit proof): ${JSON.stringify(r12)}`);
  t.assert(out.includes('Token') && out.includes('px') && out.includes('rem'), 'output table has Token/px/rem columns');

  const err = await (t.errorText ? t.errorText() : Promise.resolve(''));
  t.assert(!err, `no tool error shown: ${err}`);

  // This tool returns rows only (no download artifact); if a download link
  // unexpectedly appears, exercise it, otherwise output text is the result.
  const hadDownload = await t.clickDownloadLink().catch(() => false);
  if (hadDownload) {
    const dl = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(dl)}`);
    if (dl.length) t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty');
  } else {
    t.note('no download link for this rows-only tool (expected); verified via output table');
  }
}
