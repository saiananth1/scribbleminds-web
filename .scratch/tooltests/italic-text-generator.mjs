export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading=${h}`);
  t.assert(h && /Italic/i.test(h), `heading mentions Italic: ${h}`);

  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount > 0, `input textarea present count=${textareaCount}`);

  const namedTextarea = await t.page.locator('textarea[name="input"]').count();
  t.assert(namedTextarea > 0, `textarea[name=input] present count=${namedTextarea}`);

  const btnCount = await t.page.getByRole('button', { name: /Italic Text Generator/i }).count();
  t.assert(btnCount > 0, `primary Italic Text Generator button present count=${btnCount}`);

  // Italic transform from source: A-Z -> U+1D434.., a-z -> U+1D44E.., others unchanged.
  // Avoid lowercase 'h' (its mathematical italic codepoint is reserved/Planck constant in Unicode).
  const toItalic = (s) => [...s].map((c) => {
    const code = c.charCodeAt(0);
    if (code >= 65 && code <= 90) return String.fromCodePoint(0x1d434 + (code - 65));
    if (code >= 97 && code <= 122) return String.fromCodePoint(0x1d44e + (code - 97));
    return c;
  }).join('');

  const getOutput = async () => {
    if (typeof t.outputText === 'function') {
      const o = await t.outputText();
      if (o) return o;
    }
    return t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim() : '';
    }).catch(() => '');
  };

  const pollFor = async (expected, ms = 20000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      const err = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
      if (err) { t.note(`error during poll: ${err}`); break; }
      out = await getOutput();
      if (out && out.includes(expected)) return out;
      await t.page.waitForTimeout(400);
    }
    return out;
  };

  // Primary real use case: realistic custom travel phrase with caps, lower, digits
  const custom1 = 'Visit Paris in June 2026';
  const expected1 = toItalic(custom1);
  // Cross-check against literal expected unicode (𝑉𝑖𝑠𝑖𝑡 𝑃𝑎𝑟𝑖𝑠 𝑖𝑛 𝐽𝑢𝑛𝑒 2026)
  t.note(`expected1=${expected1}`);
  t.assert(expected1 === '𝑉𝑖𝑠𝑖𝑡 𝑃𝑎𝑟𝑖𝑠 𝑖𝑛 𝐽𝑢𝑛𝑒 2026', `computed expected matches literal italic string: ${expected1}`);
  t.assert(expected1.codePointAt(0) === 0x1d449, `first char V maps to U+1D449 (got U+${expected1.codePointAt(0).toString(16).toUpperCase()})`);

  try {
    await t.fill('input', custom1);
  } catch (e) {
    t.note(`t.fill(input) failed, falling back to first textarea: ${String(e).slice(0, 200)}`);
    await t.fillFirstTextarea(custom1);
  }
  const inputVal1 = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(inputVal1 === custom1, `textarea filled with custom text: ${inputVal1}`);

  // Run the way a customer would: click primary action button
  await t.clickButton(/Italic Text Generator/i);
  let out1 = await pollFor(expected1, 20000);
  t.note(`output1=${out1}`);
  t.assert(!!out1, 'output non-empty after clicking Italic Text Generator');
  t.assert(out1.includes(expected1), `output contains correctly transformed "${expected1}"`);
  t.assert(out1.includes('2026'), 'output preserves digits and spaces from custom input');
  t.assert(!out1.includes(custom1), 'output is not the plain untransformed input');
  // No stale placeholder/sample bleed: sample text must not be our expected source
  t.assert(!out1.includes('Scribbleminds'), 'output does not contain sample placeholder text');

  // Secondary real use: different custom text must replace stale output
  const custom2 = 'Golden Silver Comet';
  const expected2 = toItalic(custom2);
  t.note(`expected2=${expected2}`);
  await t.fillFirstTextarea(custom2);
  const inputVal2 = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(inputVal2 === custom2, `textarea refilled with custom2: ${inputVal2}`);

  await t.clickButton(/Italic Text Generator/i);
  let out2 = await pollFor(expected2, 20000);
  t.note(`output2=${out2}`);
  t.assert(out2.includes(expected2), `second output contains transformed "${expected2}"`);
  t.assert(!out2.includes(expected1), 'second output is not stale first output');

  const err = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
  t.note(`finalError=${err || ''}`);
  t.assert(!err, `no tool error shown${err ? ': ' + err : ''}`);
}
