export default async function run(t) {
  await t.goto();
  const heading = (await t.heading() || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/JSON Studio/i.test(heading), `heading is JSON Studio: ${heading}`);

  // Controls present: textarea for JSON, a mode select, and a path text input
  const textareaCount = await t.page.locator('textarea').count().catch(() => 0);
  const selectCount = await t.page.locator('select').count().catch(() => 0);
  const inputCount = await t.page.locator('input').count().catch(() => 0);
  t.note(`controls textarea=${textareaCount} select=${selectCount} input=${inputCount}`);
  t.assert(textareaCount >= 1, 'JSON textarea present');
  t.assert(selectCount >= 1, 'mode select present');
  t.assert(inputCount >= 1, 'path text input present');

  const unique = 'Zara-Quant-9182';
  const custom = `{"customer":"${unique}","city":"Lisbon","score":87,"active":true,"tags":["json","studio","quant"]}`;

  async function fillInput() {
    try {
      await t.fill('input', custom);
      const v = await t.page.locator('textarea[name="input"], textarea').first().inputValue().catch(() => '');
      if (v && v.includes(unique)) return;
    } catch (e) { t.note(`fill(input) fallback: ${e.message}`); }
    await t.fillFirstTextarea(custom);
  }

  async function setMode(mode) {
    try {
      await t.fill('mode', mode);
      const v = await t.page.locator('select[name="mode"], select').first().inputValue().catch(() => '');
      if (v === mode) return;
      t.note(`mode via fill gave ${v}, trying selectOption`);
    } catch (e) { t.note(`setMode fallback: ${e.message}`); }
    await t.page.locator('select').first().selectOption(mode).catch(() => {});
  }

  async function setPath(p) {
    try {
      await t.fill('path', p);
      const v = await t.page.locator('input[name="path"]').first().inputValue().catch(() => '');
      if (v === p) return;
      t.note(`path via fill gave ${v}`);
    } catch (e) { t.note(`setPath fallback: ${e.message}`); }
    // fallback: text input that follows the select / first visible text input
    const loc = t.page.locator('input[name="path"], input[type="text"]').last();
    await loc.fill(p).catch(() => {});
  }

  async function getOutput() {
    let out = '';
    try { out = await t.outputText(); } catch {}
    if (!out) {
      out = await t.page.evaluate(() => {
        const el = document.querySelector('[data-wb-output]');
        return el ? (el.textContent || '').trim() : '';
      }).catch(() => '');
    }
    if (!out) {
      out = await t.page.evaluate(() => document.body?.innerText || '').catch(() => '');
    }
    return out || '';
  }

  async function pollFor(check, ms = 20000) {
    const start = Date.now();
    let last = '';
    while (Date.now() - start < ms) {
      last = await getOutput();
      if (check(last)) return last;
      await t.page.waitForTimeout(500);
    }
    return last;
  }

  async function clickPrimary() {
    try {
      await t.clickButton('JSON Studio');
    } catch (e) {
      t.note(`clickButton JSON Studio failed: ${e.message}, trying generic`);
      await t.page.getByRole('button', { name: /JSON Studio/ }).first().click({ timeout: 5000 }).catch(() => {});
    }
    await t.page.waitForTimeout(400);
  }

  // --- Phase 1: format (default mode) with custom minified JSON ---
  await fillInput();
  await setMode('format');
  await clickPrimary();
  let out = await pollFor((s) => s.includes(unique) && s.includes('Lisbon'), 20000);
  const err1 = await t.errorText().catch(() => '');
  t.note(`format output snippet: ${out.slice(0, 500)} err=${err1}`);
  t.assert(out.includes(unique), 'format output contains custom customer value');
  t.assert(out.includes('"city": "Lisbon"') || out.includes('"city":"Lisbon"'), 'format output contains Lisbon city');
  // Formatted JSON should be pretty-printed with 2-space indent / newline
  t.assert(/"customer":\s+"Zara-Quant-9182"/.test(out), 'formatted JSON has pretty key spacing for customer');
  t.assert(out.includes('"score": 87') || out.includes('"score":87'), 'format output contains score 87');
  t.assert(!err1 || !/invalid json/i.test(err1), `no invalid-json error (err=${err1})`);

  // --- Phase 2: path extraction — $.city should give only "Lisbon" ---
  await setMode('path');
  await setPath('$.city');
  await clickPrimary();
  out = await pollFor((s) => s.includes('Lisbon') && !s.includes(unique), 20000);
  t.note(`path output snippet: ${out.slice(0, 500)}`);
  t.assert(out.includes('Lisbon'), 'path $.city output contains Lisbon');
  t.assert(!out.includes(unique), 'path $.city output does NOT contain whole-object customer (pure extraction)');
  t.assert(out.trim() === '"Lisbon"' || out.includes('"Lisbon"'), 'path output is exactly quoted Lisbon value or contains it');

  // --- Phase 3: minify ---
  await setMode('minify');
  await clickPrimary();
  out = await pollFor((s) => s.includes(unique) && s.includes('Lisbon'), 20000);
  t.note(`minify output snippet: ${out.slice(0, 500)}`);
  t.assert(out.includes(unique), 'minify output contains custom value again');
  t.assert(out.includes(`"customer":"${unique}"`), 'minify output is compact (no space after colon)');
  t.assert(!/\n\s+/.test(out.trim().slice(0, 200)) || out.includes(`"customer":"${unique}"`), 'minify output compact check');
}
