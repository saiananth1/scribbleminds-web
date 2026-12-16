export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(600);

  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/User-Agent Inspector/i.test(h), `heading is User-Agent Inspector (got: ${h})`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body preview: ${body0.slice(0, 600).replace(/\s+/g, ' ')}`);
  t.assert(/Parse browser/i.test(body0), 'description "Parse browser..." present');
  t.assert(/User-Agent Inspector/i.test(body0), 'primary action text present in page');

  const inputCount = await t.page.locator('input[name="input"], textarea[name="input"]').count();
  t.note(`input[name=input] count=${inputCount}`);
  t.assert(inputCount > 0, 'input field name="input" present');

  const btnCount = await t.page.getByRole('button', { name: /User-Agent Inspector/i }).count();
  t.note(`User-Agent Inspector button count=${btnCount}`);
  t.assert(btnCount > 0, 'primary "User-Agent Inspector" button present');

  async function getCombined() {
    const out = await t.outputText().catch(() => '');
    const body = await t.page.locator('body').innerText().catch(() => '');
    const meta = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-meta]');
      return el ? (el.textContent || '').trim() : '';
    }).catch(() => '');
    return { out, body, meta, combined: `${out}\n${body}\n${meta}` };
  }

  async function pollFor(needle, ms = 20000) {
    const started = Date.now();
    let last = { out: '', body: '', meta: '', combined: '' };
    while (Date.now() - started < ms) {
      last = await getCombined();
      if (last.combined.includes(needle)) return last;
      await t.page.waitForTimeout(400);
    }
    return last;
  }

  // PRIMARY custom case: realistic iPhone Safari UA, distinct from sample (Chrome/macOS)
  const ipUA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
  t.note(`custom iPhone UA: ${ipUA}`);

  try {
    await t.fill('input', ipUA);
  } catch (e) {
    t.note(`fill('input') failed (${e.message}), falling back to fillFirstInput`);
    await t.fillFirstInput(ipUA);
  }
  await t.page.waitForTimeout(300);
  let fieldVal = await t.page.locator('input[name="input"], textarea[name="input"]').first().inputValue().catch(() => '');
  t.note(`field value: ${fieldVal}`);
  t.assert(fieldVal === ipUA, 'input field holds custom iPhone UA');

  await t.clickButton(/User-Agent Inspector/i);
  await t.page.waitForTimeout(500);

  // Poll until output reflects OUR custom input (avoid placeholder false-positive)
  let c = await pollFor('Safari 17.4', 20000);
  t.note(`meta after iPhone: ${c.meta}`);
  t.note(`output preview: ${(c.out || '').slice(0, 900).replace(/\s+/g, ' ')}`);
  t.note(`combined preview: ${c.combined.slice(0, 1200).replace(/\s+/g, ' ')}`);

  const settled = await t.waitSettled(3000).catch(() => ({ kind: 'timeout' }));
  t.note(`settled kind=${settled.kind}`);
  c = await getCombined();
  const errTxt = await t.errorText().catch(() => '');
  t.note(`errorText: ${errTxt}`);
  t.assert(!errTxt, `no tool error after iPhone inspect${errTxt ? ': ' + errTxt : ''}`);
  t.assert(c.combined.includes('Safari 17.4'), 'output contains browser Safari 17.4');
  t.assert(c.combined.includes('iOS 17.4'), 'output contains OS iOS 17.4');
  t.assert(/\bMobile\b/.test(c.combined), 'output contains device class Mobile');
  t.assert(c.combined.includes(ipUA), 'output contains raw custom iPhone UA verbatim');
  t.assert(/Safari 17\.4 on iOS 17\.4 \(Mobile\)/.test(c.combined), 'meta/output is "Safari 17.4 on iOS 17.4 (Mobile)"');
  // Ensure not just sample chrome/mac result
  t.assert(!/Chrome 140/.test(c.combined) || c.combined.includes('Safari 17.4'), 'output is not sample Chrome 140 result (custom Safari present)');

  // SECOND custom case: Firefox on Windows Desktop
  const ffUA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:132.0) Gecko/20100101 Firefox/132.0';
  t.note(`custom Firefox UA: ${ffUA}`);
  try {
    await t.fill('input', ffUA);
  } catch (e) {
    t.note(`fill('input') FF failed (${e.message}), falling back`);
    await t.fillFirstInput(ffUA);
  }
  await t.page.waitForTimeout(300);
  await t.clickButton(/User-Agent Inspector/i);
  await t.page.waitForTimeout(500);

  let c2 = await pollFor('Firefox 132.0', 20000);
  t.note(`meta after FF: ${c2.meta}`);
  t.note(`output2 preview: ${(c2.out || '').slice(0, 900).replace(/\s+/g, ' ')}`);
  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error after Firefox inspect${err2 ? ': ' + err2 : ''}`);
  t.assert(c2.combined.includes('Firefox 132.0'), 'output2 contains browser Firefox 132.0');
  t.assert(c2.combined.includes('Windows NT 10.0'), 'output2 contains OS Windows NT 10.0');
  t.assert(c2.combined.includes(ffUA), 'output2 contains raw custom Firefox UA verbatim');
  t.assert(/Firefox 132\.0 on Windows NT 10\.0 \(Desktop\)/.test(c2.combined), 'meta/output2 is "Firefox 132.0 on Windows NT 10.0 (Desktop)"');

  // Optional download if offered (not required for this text inspector)
  const clickedDl = await t.clickDownloadLink().catch(() => false);
  if (clickedDl) {
    const saved = await t.saveDownloads();
    t.note(`downloads after click: ${JSON.stringify(saved)}`);
    if (saved.length) {
      t.assert(saved.some((d) => d.bytes > 0), 'download non-empty when download link present');
    }
  } else {
    t.note('no download link offered — verified via output text');
  }
}
