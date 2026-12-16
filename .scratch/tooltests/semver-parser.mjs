export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(600);

  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/Semantic Version.*Parser|SemVer Parser/i.test(h), `heading is SemVer Parser (got: ${h})`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body preview: ${body0.slice(0, 500).replace(/\s+/g, ' ')}`);
  t.assert(/SemVer string/i.test(body0), 'label "SemVer string" present');
  t.assert(/Parse SemVer/i.test(body0), 'Parse SemVer action present in page text');

  const inputCount = await t.page.locator('input[name="input"], textarea[name="input"]').count();
  t.note(`input[name=input] count=${inputCount}`);
  t.assert(inputCount > 0, 'input field name="input" present');

  const parseBtn = t.page.getByRole('button', { name: /Parse SemVer/i });
  t.assert((await parseBtn.count()) > 0, 'Parse SemVer button present');

  // PRIMARY custom use case: realistic release candidate not the default v2.4.1...
  const custom = '3.7.12-rc.1+build.98';
  t.note(`custom input: ${custom}`);
  try {
    await t.fill('input', custom);
  } catch (e) {
    t.note(`fill('input') failed (${e.message}), falling back to fillFirstInput`);
    await t.fillFirstInput(custom);
  }
  await t.page.waitForTimeout(300);

  let fieldVal = '';
  try {
    fieldVal = await t.page.locator('input[name="input"], textarea[name="input"]').first().inputValue();
  } catch {
    fieldVal = await t.page.locator('input[type="text"], textarea').first().inputValue().catch(() => '');
  }
  t.note(`field value: ${fieldVal}`);
  t.assert(fieldVal === custom, 'input field holds custom realistic version 3.7.12-rc.1+build.98');

  await t.clickButton(/Parse SemVer/i);
  await t.page.waitForTimeout(500);

  async function getCombined() {
    const out = await t.outputText().catch(() => '');
    const body = await t.page.locator('body').innerText().catch(() => '');
    const meta = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-meta]');
      return el ? (el.textContent || '').trim() : '';
    }).catch(() => '');
    return { out, body, meta, combined: `${out}\n${meta}\n${body}` };
  }

  // Poll until output reflects OUR custom input (waitSettled can false-positive on placeholder)
  let combined = '';
  let outOnly = '';
  let meta = '';
  const started = Date.now();
  while (Date.now() - started < 20000) {
    const c = await getCombined();
    combined = c.combined; outOnly = c.out; meta = c.meta;
    if (combined.includes('3.7.13') && combined.includes('3.8.0') && combined.includes('4.0.0')) break;
    await t.page.waitForTimeout(400);
  }
  const final = await getCombined();
  combined = final.combined; outOnly = final.out; meta = final.meta;
  const errTxt = await t.errorText().catch(() => '');
  t.note(`meta: ${meta}`);
  t.note(`outputText preview: ${(outOnly || '').slice(0, 800).replace(/\s+/g, ' ')}`);
  t.note(`combined preview: ${combined.slice(0, 1000).replace(/\s+/g, ' ')}`);
  t.note(`errorText: ${errTxt}`);

  t.assert(!errTxt, `no tool error after Parse SemVer${errTxt ? ': ' + errTxt : ''}`);
  t.assert(outOnly.length > 0 || combined.length > 0, 'output non-empty after parse');
  // Semantic checks: parsed components + bumps for 3.7.12-rc.1+build.98
  t.assert(combined.includes('3 / 7 / 12') || combined.includes('3/7/12') || (combined.includes('Major') && combined.includes('7') && combined.includes('12')), 'output shows Major/Minor/Patch 3 / 7 / 12');
  t.assert(combined.includes('rc.1'), 'output contains pre-release rc.1');
  t.assert(combined.includes('build.98'), 'output contains build metadata build.98');
  t.assert(combined.includes('3.7.13'), 'output contains Next Patch 3.7.13');
  t.assert(combined.includes('3.8.0'), 'output contains Next Minor 3.8.0');
  t.assert(combined.includes('4.0.0'), 'output contains Next Major 4.0.0');
  t.assert(meta.includes('v3.7.12') || combined.includes('v3.7.12'), 'meta/output shows normalized v3.7.12');

  // Optional download if offered
  const clickedDl = await t.clickDownloadLink().catch(() => false);
  if (clickedDl) {
    const saved = await t.saveDownloads();
    t.note(`downloads after click: ${JSON.stringify(saved)}`);
    t.assert(saved.length > 0, 'download captured when download link present');
    t.assert(saved.some((d) => d.bytes > 0), 'download non-empty');
  } else {
    t.note('no download link offered — verified via output text');
  }
}
