export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/hex/i.test(h), `heading mentions Hex: "${h}"`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, `textarea[name=input] present (count=${textareaCount})`);

  const btnCount = await t.page.getByRole('button', { name: /Decode Hex/i }).count();
  t.assert(btnCount > 0, `primary "Decode Hex" button present (count=${btnCount})`);

  const getOutput = async () => {
    const pre = t.page.locator('[data-wb-output] pre').first();
    if (await pre.count()) {
      const txt = await pre.innerText().catch(() => '');
      if (txt && txt.trim()) return txt;
    }
    return (await t.page.locator('[data-wb-output]').first().innerText().catch(() => '')) || '';
  };

  const waitForIncludes = async (needle, ms = 15000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getOutput();
      if (out.includes(needle)) return out;
      await t.page.waitForTimeout(400);
    }
    return out;
  };

  const waitForError = async (pattern, ms = 10000) => {
    const start = Date.now();
    let err = '';
    while (Date.now() - start < ms) {
      err = await t.errorText().catch(() => '');
      if (err && pattern.test(err)) return err;
      await t.page.waitForTimeout(400);
    }
    return err;
  };

  // 1) PRIMARY custom use case: spaced hex bytes (documented format) -> readable text
  const custom1 = 'Hello, Scribble!';
  const hex1 = Array.from(Buffer.from(custom1, 'utf8'), (b) => b.toString(16).padStart(2, '0')).join(' ');
  t.note(`custom1 hex spaced: ${hex1} expected text: ${custom1}`);
  await t.fill('input', hex1);
  await t.page.waitForTimeout(300);
  await t.clickButton(/Decode Hex/i);
  let out1 = await waitForIncludes(custom1, 15000);
  t.note(`output1: ${out1.replace(/\n/g, ' | ').slice(0, 300)}`);
  t.assert(out1.length > 0, 'output non-empty after spaced-hex decode');
  t.assert(out1.includes(custom1), `spaced-hex decode output contains "${custom1}"`);

  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error after spaced-hex decode${err1 ? ': ' + err1 : ''}`);

  // 2) Second realistic format: 0x-prefixed continuous hex, UTF-8 multi-byte
  const custom2 = 'Café offline ✓';
  const hex2 = '0x' + Buffer.from(custom2, 'utf8').toString('hex');
  t.note(`custom2 hex 0x: ${hex2} expected text: ${custom2}`);
  await t.fill('input', hex2);
  await t.page.waitForTimeout(300);
  await t.clickButton(/Decode Hex/i);
  let out2 = await waitForIncludes(custom2, 15000);
  t.note(`output2: ${out2.replace(/\n/g, ' | ').slice(0, 300)}`);
  t.assert(out2.includes(custom2), `0x-prefixed UTF-8 decode output contains "${custom2}"`);

  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error after 0x-prefixed decode${err2 ? ': ' + err2 : ''}`);

  // 3) Error handling: odd number of hex digits should be rejected clearly
  await t.fill('input', '486');
  await t.page.waitForTimeout(300);
  await t.clickButton(/Decode Hex/i);
  const err3 = await waitForError(/even/i, 10000);
  t.note(`error for odd hex: ${err3}`);
  t.assert(/even/i.test(err3), `odd-length hex shows even-digit error: "${err3}"`);

  // 4) Recovery: valid decode after error works again (also confirms Try-sample style simple hex)
  const custom3 = 'Scribbleminds';
  const hex3 = '53 63 72 69 62 62 6c 65 6d 69 6e 64 73';
  await t.fill('input', hex3);
  await t.page.waitForTimeout(300);
  await t.clickButton(/Decode Hex/i);
  let out3 = await waitForIncludes(custom3, 15000);
  t.note(`output3 (recovery): ${out3.replace(/\n/g, ' | ').slice(0, 300)}`);
  t.assert(out3.includes(custom3), `recovery decode output contains "${custom3}"`);

  const err4 = await t.errorText().catch(() => '');
  t.assert(!err4, `no final error after recovery decode${err4 ? ': ' + err4 : ''}`);
}
