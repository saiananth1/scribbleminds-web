export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading=${h}`);
  t.assert(h && /Fancy/i.test(h), `heading mentions Fancy: ${h}`);

  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount > 0, `input textarea present count=${textareaCount}`);

  const styleCount = await t.page.locator('select[name="style"], select').count();
  t.assert(styleCount > 0, `style select present count=${styleCount}`);

  const styleBtn = await t.page.getByRole('button', { name: /Style Text/i }).count();
  t.assert(styleBtn > 0, `Style Text button present count=${styleBtn}`);

  const transform = (str, upperStart, lowerStart) => [...str].map((ch) => {
    const code = ch.charCodeAt(0);
    if (code >= 65 && code <= 90) return String.fromCodePoint(upperStart + (code - 65));
    if (code >= 97 && code <= 122) return String.fromCodePoint(lowerStart + (code - 97));
    return ch;
  }).join('');

  const getOutput = async () => {
    if (typeof t.outputText === 'function') {
      const o = await t.outputText();
      if (o) return o;
    }
    return t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim() : (document.body.innerText || '');
    }).catch(() => '');
  };

  const pollFor = async (expected, ms = 20000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getOutput();
      if (out && out.includes(expected)) return out;
      await t.page.waitForTimeout(500);
    }
    return out;
  };

  // Primary use case: bold style (the default) with realistic custom text
  const custom1 = 'Creator Sale 50';
  const expectedBold = transform(custom1, 0x1d400, 0x1d41a);
  t.note(`expectedBold=${expectedBold}`);

  await t.fillFirstTextarea(custom1);
  const inputVal1 = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(inputVal1 === custom1, `textarea filled with custom text: ${inputVal1}`);

  // Ensure bold is selected if the select is present
  try {
    await t.fill('style', 'bold');
    t.note('selected style=bold');
  } catch (e) {
    t.note(`setting style bold failed (may be default): ${String(e).slice(0, 200)}`);
  }

  await t.clickButton(/Style Text/i);
  let out1 = await pollFor(expectedBold, 20000);
  t.note(`output1=${out1}`);
  t.assert(!!out1, 'output non-empty after Style Text (bold)');
  t.assert(out1.includes(expectedBold), `bold output contains transformed "${expectedBold}"`);
  t.assert(out1.includes('50'), 'bold output preserves digits/spaces from custom input');

  // Secondary real use: switch style to monospace with different custom text
  const custom2 = 'Live Drops 9';
  const expectedMono = transform(custom2, 0x1d670, 0x1d68a);
  t.note(`expectedMono=${expectedMono}`);

  await t.fillFirstTextarea(custom2);
  const inputVal2 = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(inputVal2 === custom2, `textarea refilled with custom2: ${inputVal2}`);

  let styleSet = false;
  try {
    await t.fill('style', 'mono');
    styleSet = true;
    const selVal = await t.page.locator('select[name="style"], select').first().inputValue().catch(() => '');
    t.note(`style select value after fill mono=${selVal}`);
  } catch (e) {
    t.note(`setting style mono failed: ${String(e).slice(0, 200)}`);
  }
  t.assert(styleSet, 'style select set to mono');

  await t.clickButton(/Style Text/i);
  let out2 = await pollFor(expectedMono, 20000);
  t.note(`output2=${out2}`);
  t.assert(out2.includes(expectedMono), `mono output contains transformed "${expectedMono}"`);
  t.assert(!out2.includes(expectedBold), 'mono output is not stale bold output');

  const err = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
  t.note(`finalError=${err || ''}`);
  t.assert(!err, `no tool error shown${err ? ': ' + err : ''}`);
}
