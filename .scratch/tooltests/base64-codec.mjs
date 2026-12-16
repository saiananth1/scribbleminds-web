export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/base64/i.test(h), `heading mentions Base64: "${h}"`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, `textarea[name=input] present (count=${textareaCount})`);

  const actionCount = await t.page.locator('select[name="action"]').count();
  t.assert(actionCount > 0, `select[name=action] present (count=${actionCount})`);

  const variantCount = await t.page.locator('select[name="urlSafe"]').count();
  t.assert(variantCount > 0, `select[name=urlSafe] present (count=${variantCount})`);

  const actionOptions = await t.page.locator('select[name="action"] option').evaluateAll((els) => els.map((el) => el.value)).catch(() => []);
  t.note(`action options: ${actionOptions.join(',')}`);
  t.assert(actionOptions.includes('encode') && actionOptions.includes('decode'), 'action select offers encode/decode');

  const btnCount = await t.page.getByRole('button', { name: /Convert Base64/i }).count();
  t.assert(btnCount > 0, `primary "Convert Base64" button present (count=${btnCount})`);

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

  // 1) PRIMARY custom use case: encode realistic UTF-8 text (incl. punctuation + non-ASCII)
  const custom = 'Meeting notes: Q4 launch checklist \u2014 deploy, notify customers & attach the report \u2713';
  const expectedB64 = Buffer.from(custom, 'utf8').toString('base64');
  t.note(`expectedB64: ${expectedB64}`);
  await t.fill('input', custom);
  await t.page.waitForTimeout(300);
  try { await t.fill('action', 'encode'); } catch (e) { t.note(`select encode failed: ${e.message}`); }
  try { await t.fill('urlSafe', 'standard'); } catch (e) { t.note(`select standard failed: ${e.message}`); }
  await t.clickButton(/Convert Base64/);
  let out1 = await waitForIncludes(expectedB64, 15000);
  t.note(`output1: ${out1.replace(/\n/g, ' | ')}`);
  t.assert(out1.length > 0, 'output non-empty after encode');
  t.assert(out1.includes(expectedB64), `encode: output contains correct standard Base64 for custom text`);

  const err1 = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
  t.assert(!err1, `no tool error after encode${err1 ? ': ' + err1 : ''}`);

  // 2) Round-trip decode: feed the encoded value back with Decode action
  await t.fill('input', expectedB64);
  await t.page.waitForTimeout(300);
  await t.fill('action', 'decode');
  await t.clickButton(/Convert Base64/);
  let out2 = await waitForIncludes(custom, 15000);
  t.note(`output2: ${out2.replace(/\n/g, ' | ')}`);
  t.assert(out2.includes(custom), 'decode: round-trip restores original custom text exactly');

  const err2 = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
  t.assert(!err2, `no tool error after decode${err2 ? ': ' + err2 : ''}`);
}
