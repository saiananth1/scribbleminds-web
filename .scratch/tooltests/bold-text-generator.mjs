export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading=${h}`);
  t.assert(h && /Bold Text Generator/i.test(h), `heading mentions Bold Text Generator: ${h}`);

  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount > 0, `input textarea present count=${textareaCount}`);

  const namedInput = await t.page.locator('textarea[name="input"]').count().catch(() => 0);
  t.note(`textarea[name=input] count=${namedInput}`);

  const actionBtnCount = await t.page.getByRole('button', { name: /Bold Text Generator/i }).count().catch(() => 0);
  t.assert(actionBtnCount > 0, `primary Bold Text Generator button present count=${actionBtnCount}`);

  // Expected bold Unicode transform (verified from domain semantics):
  // A-Z -> U+1D400..., a-z -> U+1D41A..., 0-9 -> U+1D7CE..., others unchanged
  const toBold = (s) => [...s].map((c) => {
    const code = c.charCodeAt(0);
    if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d400 + code - 65);
    if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d41a + code - 97);
    if (code >= 48 && code <= 57) return String.fromCodePoint(0x1d7ce + code - 48);
    return c;
  }).join('');

  const custom = 'Hello Creator 2026 Sale!';
  const expected = toBold(custom);
  const expectedHello = toBold('Hello');
  const expectedCreator = toBold('Creator');
  const expectedDigits = toBold('2026');
  t.note(`custom=${custom}`);
  t.note(`expected=${expected} hello=${expectedHello} digits=${expectedDigits}`);

  // Fill by field name first (harness helper), fallback to first textarea
  try {
    await t.fill('input', custom);
  } catch (e) {
    t.note(`fill('input') failed, falling back: ${String(e).slice(0, 200)}`);
    await t.fillFirstTextarea(custom);
  }
  let inputVal = await t.page.locator('textarea').first().inputValue().catch(() => '');
  if (inputVal !== custom) {
    t.note(`textarea value after fill('input')='${inputVal}', retrying fillFirstTextarea`);
    await t.fillFirstTextarea(custom);
    inputVal = await t.page.locator('textarea').first().inputValue().catch(() => '');
  }
  t.assert(inputVal === custom, `textarea filled with custom realistic text: ${inputVal}`);

  const getOutput = async () => {
    if (typeof t.outputText === 'function') {
      const o = await t.outputText();
      if (o) return o;
    }
    return t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      if (out) return (out.textContent || '').trim();
      // Fallbacks: any textarea beyond input, pre, or body text
      const tas = [...document.querySelectorAll('textarea')];
      for (const ta of tas) {
        const v = ta.value || '';
        if (v && v !== custom) return v.trim();
      }
      return (document.body.innerText || '').trim();
    }).catch(() => '');
  };

  const pollFor = async (needle, ms = 20000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getOutput();
      if (out && out.includes(needle)) return out;
      await t.page.waitForTimeout(400);
    }
    return out;
  };

  // Run the tool the way a customer would
  await t.clickButton(/Bold Text Generator/i);

  // Poll until output reflects OUR custom input (avoid placeholder false positives)
  let out = await pollFor(expected, 20000);
  t.note(`output=${out}`);
  t.assert(!!out, 'output non-empty after clicking Bold Text Generator');
  t.assert(out.includes(expected), `output contains correctly bold-transformed custom text: ${expected}`);
  t.assert(out.includes(expectedHello), `output contains bold Hello: ${expectedHello}`);
  t.assert(out.includes(expectedCreator), `output contains bold Creator: ${expectedCreator}`);
  t.assert(out.includes(expectedDigits), `output contains bold digits 2026: ${expectedDigits}`);
  t.assert(out.includes('!'), 'output preserves punctuation ! from custom input');
  t.assert(out.includes(custom) === false, 'output is transformed, not plain input (plain custom text absent)');
  t.assert(out !== custom, 'output differs from plain input');

  // Secondary check: different custom input, re-run, ensure not stale
  const custom2 = 'Zebra Quiz 99';
  const expected2 = toBold(custom2);
  await t.fillFirstTextarea(custom2);
  const inputVal2 = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(inputVal2 === custom2, `textarea refilled with second custom text: ${inputVal2}`);
  await t.clickButton(/Bold Text Generator/i);
  let out2 = await pollFor(expected2, 20000);
  t.note(`output2=${out2}`);
  t.assert(out2.includes(expected2), `second run output contains bold-transformed "${expected2}"`);
  t.assert(!out2.includes(expected), 'second run output is not stale first output');

  // Optional download capture if a download link appears (evidence only if present)
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  t.note(`clickDownloadLink=${dlClicked}`);
  if (dlClicked) {
    const saved = await t.saveDownloads().catch(() => []);
    t.note(`downloads=${JSON.stringify(saved)}`);
    if (saved.length > 0) {
      t.assert(saved.every((d) => d.bytes > 0), `download(s) non-empty: ${JSON.stringify(saved)}`);
    } else {
      t.note('download link clicked but no file captured by harness; relying on text output assertion');
    }
  } else {
    t.note('no download link present; text output is the primary result');
  }

  const err = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
  t.note(`finalError=${err || ''}`);
  t.assert(!err, `no tool error shown${err ? ': ' + err : ''}`);
}
