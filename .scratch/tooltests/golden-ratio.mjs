export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading=${h}`);
  t.assert(/Golden Ratio/i.test(h), `heading is Golden Ratio Calculator: ${h}`);

  const controls = await t.page.evaluate(() => {
    const els = [...document.querySelectorAll('input, textarea, select')];
    return els.map((e) => ({
      tag: e.tagName,
      type: e.getAttribute('type') || '',
      name: e.getAttribute('name') || '',
      id: e.id || '',
      value: e.value ?? '',
    }));
  }).catch(() => []);
  const buttons = await t.page.locator('button').allTextContents().catch(() => []);
  t.note(`controls=${JSON.stringify(controls)}`);
  t.note(`buttons=${JSON.stringify(buttons.map((s) => String(s).trim().slice(0, 80)))}`);
  t.assert(controls.length > 0, 'page has input controls');
  t.assert(buttons.some((b) => /golden ratio|calculate|run/i.test(b)), 'primary action button present');

  // Custom realistic input: 1440px desktop layout width to split by phi.
  // (Default in the tool is 100, so this cannot false-positive on placeholder output.)
  const VALUE = 1440;
  const phi = (1 + Math.sqrt(5)) / 2;
  const larger = VALUE / phi;
  const smaller = VALUE - larger;
  const expWhole = VALUE.toFixed(4);
  const expLarger = larger.toFixed(4);
  const expSmaller = smaller.toFixed(4);
  const expPhi4 = phi.toFixed(4);
  t.note(`expected whole=${expWhole} larger=${expLarger} smaller=${expSmaller} phi=${expPhi4} phi6=${phi.toFixed(6)}`);

  let filled = false;
  let fillErr = '';
  try {
    await t.fill('value', String(VALUE));
    filled = true;
  } catch (e) {
    fillErr = String(e).slice(0, 300);
    t.note(`t.fill('value') failed: ${fillErr}; trying fallbacks`);
    try {
      await t.page.locator('input[name="value"]').first().fill(String(VALUE));
      filled = true;
    } catch (e2) {
      try {
        await t.page.locator('#value, input[type="number"]').first().fill(String(VALUE));
        filled = true;
      } catch (e3) {
        t.note(`fallback fills failed: ${String(e3).slice(0, 300)}`);
      }
    }
  }
  t.assert(filled, `filled custom value=${VALUE}${fillErr ? ' (fill err: ' + fillErr + ')' : ''}`);

  const fieldVal = await t.page.evaluate(() => {
    const el = document.querySelector('input[name="value"], #value, input[type="number"]');
    return el ? String(el.value) : '';
  }).catch(() => '');
  t.note(`field value after fill=${fieldVal}`);
  t.assert(fieldVal === String(VALUE), `value field holds custom ${VALUE}: ${fieldVal}`);

  // Run the way a customer would: click the primary action button.
  let clickedLabel = '';
  const candidates = [/Golden Ratio Calculator/i, /Calculate/i, /^Run$/i, /Run tool/i, /Split/i];
  for (const cand of candidates) {
    try {
      const btn = t.page.getByRole('button', { name: cand }).first();
      if (await btn.count()) {
        const txt = (await btn.textContent().catch(() => '')) || String(cand);
        await btn.click({ timeout: 8000 });
        clickedLabel = txt.trim().slice(0, 80);
        break;
      }
    } catch (e) {
      t.note(`click candidate ${cand} failed: ${String(e).slice(0, 200)}`);
    }
  }
  t.assert(!!clickedLabel, `clicked primary action button: ${clickedLabel || '(none found)'}`);

  // Poll until output reflects OUR custom input (not the default 100 / placeholder).
  let output = '';
  let bodyText = '';
  for (let i = 0; i < 60; i++) {
    output = await t.outputText().catch(() => '');
    if (output.includes(expLarger) && output.includes(expSmaller)) break;
    // Some renders put rows outside [data-wb-output]; keep body as diagnostic fallback.
    bodyText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    if (bodyText.includes(expLarger) && bodyText.includes(expSmaller) && bodyText.includes(expWhole)) {
      // Prefer outputText, but record body evidence if output element is summary-only.
      if (!output) output = bodyText;
      break;
    }
    await t.page.waitForTimeout(500);
  }
  if (!output) output = await t.outputText().catch(() => '');
  bodyText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  const combined = `${output}\n${bodyText}`;
  t.note(`outputText=${JSON.stringify(output.slice(0, 1200))}`);
  t.note(`settled-check bodySnippet=${JSON.stringify(bodyText.slice(0, 800))}`);

  const settled = await t.waitSettled(3000).catch(() => ({ kind: 'unknown' }));
  t.note(`waitSettled=${settled.kind}`);

  t.assert(output.length > 0 || combined.includes(expWhole), 'produced non-empty output for custom input');
  t.assert(combined.includes(expWhole), `output contains whole=${expWhole}`);
  t.assert(combined.includes(expLarger), `output contains larger part=${expLarger} (1440/phi)`);
  t.assert(combined.includes(expSmaller), `output contains smaller part=${expSmaller} (1440-larger)`);
  t.assert(combined.includes(expPhi4), `output contains ratio phi=${expPhi4}`);

  // Semantic cross-check: larger + smaller ≈ whole, larger/smaller ≈ phi (parsed from expected, already asserted present).
  const parsedLarger = parseFloat(expLarger);
  const parsedSmaller = parseFloat(expSmaller);
  t.assert(Math.abs(parsedLarger + parsedSmaller - VALUE) < 0.001, `larger+smaller≈whole (${parsedLarger}+${parsedSmaller}≈${VALUE})`);
  t.assert(Math.abs(parsedLarger / parsedSmaller - phi) < 0.001, `larger/smaller≈phi (${(parsedLarger / parsedSmaller).toFixed(4)})`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error${err ? ': ' + err : ''}`);

  // Downloads are not expected for this calculator; if one appears, it must be non-empty.
  try {
    const hadDownload = await t.clickDownloadLink().catch(() => false);
    const saved = await t.saveDownloads().catch(() => []);
    if (hadDownload || saved.length) {
      t.note(`downloads=${JSON.stringify(saved)}`);
      t.assert(saved.length > 0 && saved.every((d) => d.bytes > 0), 'any download(s) non-empty');
    } else {
      t.note('no download link (text/rows output tool)');
    }
  } catch (e) {
    t.note(`download check note: ${String(e).slice(0, 200)}`);
  }
  await t.screenshot().catch(() => {});
}
