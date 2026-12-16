export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = (await t.heading()) || '';
  t.note(`heading=${h.trim()}`);
  t.assert(/ISO 8601/i.test(h), `heading is ISO 8601 formatter: "${h.trim()}"`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body snippet=${bodyText.slice(0, 700).replace(/\s+/g, ' ')}`);
  t.assert(/Date string or Unix timestamp/i.test(bodyText), 'label "Date string or Unix timestamp" present');
  t.assert(/Format Date/i.test(bodyText), 'primary Format Date action present in text');

  const inputCount = await t.page.locator('input[name="input"], [name="input"], input[type="text"]').count();
  t.assert(inputCount > 0, `input field present (count=${inputCount})`);

  // PRIMARY real use case with OWN realistic input (not default, not Try sample):
  // Unix timestamp 1700000000 (10 digits) = 2023-11-14T22:13:20.000Z
  // RFC 2822 = Tue, 14 Nov 2023 22:13:20 GMT ; Date only = 2023-11-14
  const CUSTOM = '1700000000';
  const EXPECTED_ISO = new Date(Number(CUSTOM) * 1000).toISOString();
  const EXPECTED_DATE = EXPECTED_ISO.slice(0, 10);
  const EXPECTED_RFC = new Date(Number(CUSTOM) * 1000).toUTCString();
  t.note(`expected ISO=${EXPECTED_ISO} date=${EXPECTED_DATE} rfc=${EXPECTED_RFC}`);
  t.assert(EXPECTED_ISO === '2023-11-14T22:13:20.000Z', `sanity expected ISO is 2023-11-14T22:13:20.000Z (got ${EXPECTED_ISO})`);

  let filled = false;
  try {
    await t.fill('input', CUSTOM);
    filled = true;
  } catch (e) {
    t.note(`t.fill('input') failed: ${String(e.message || e).slice(0, 300)}`);
    try {
      await t.page.locator('input[name="input"], #input, input[type="text"]').first().fill(CUSTOM);
      filled = true;
    } catch (e2) {
      t.note(`fallback fill failed: ${String(e2.message || e2).slice(0, 300)}`);
    }
  }
  t.assert(filled, 'custom timestamp filled into input');

  const inputVal = await t.page.evaluate(() => {
    const el = document.querySelector('input[name="input"], input[type="text"]');
    return el ? el.value : '';
  }).catch(() => '');
  t.note(`input value after fill=${inputVal}`);
  t.assert(inputVal === CUSTOM, `input value is custom ${CUSTOM} (got ${inputVal})`);

  // Run the way a customer would: click primary action
  let clicked = false;
  try {
    await t.clickButton(/Format Date/i);
    clicked = true;
  } catch (e) {
    t.note(`clickButton Format Date failed: ${String(e.message || e).slice(0, 300)}`);
  }
  t.assert(clicked, 'clicked Format Date primary button');

  // Poll until output reflects CUSTOM input (waitSettled alone can false-positive on default)
  let output = '';
  let meta = '';
  let fullText = '';
  for (let i = 0; i < 50; i++) {
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim() : '';
    }).catch(() => '');
    meta = await t.page.evaluate(() => {
      const m = document.querySelector('[data-wb-meta]');
      return m ? (m.textContent || '').trim() : '';
    }).catch(() => '');
    fullText = await t.page.locator('body').innerText().catch(() => '');
    const hay = `${output}\n${meta}\n${fullText}`;
    if (hay.includes(EXPECTED_ISO) && hay.includes(EXPECTED_RFC)) break;
    // also stop early on error to report
    const err = await t.errorText().catch(() => '');
    if (err && i > 5) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`meta=${meta}`);
  t.note(`output=${output.slice(0, 800)}`);
  const err = await t.errorText().catch(() => '');
  t.note(`errorText=${err}`);

  const haystack = `${output}\n${meta}\n${fullText}`;
  t.assert(output.length > 0, 'output panel produced text');
  t.assert(!/Enter input or click Try sample/i.test(output), 'placeholder replaced by real result');
  t.assert(haystack.includes(EXPECTED_ISO), `output contains correct ISO 8601 UTC ${EXPECTED_ISO}`);
  t.assert(haystack.includes(EXPECTED_RFC), `output contains correct RFC 2822 ${EXPECTED_RFC}`);
  t.assert(haystack.includes(EXPECTED_DATE), `output contains correct date-only ${EXPECTED_DATE}`);
  t.assert(/ISO 8601 UTC/i.test(haystack), 'output labels ISO 8601 UTC');
  t.assert(/RFC 2822/i.test(haystack), 'output labels RFC 2822');
  t.assert(/Date only/i.test(haystack), 'output labels Date only');
  t.assert(!err, `no tool error shown (${err || 'none'})`);

  // This tool returns table/text output, not necessarily a download. Check any downloads non-empty if present.
  const dl = await t.saveDownloads().catch(() => []);
  t.note(`downloads=${JSON.stringify(dl || [])}`);
  if (dl && dl.length) t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty if present');
}
