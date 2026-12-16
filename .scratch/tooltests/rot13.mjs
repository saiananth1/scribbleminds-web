export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading=${h}`);
  t.assert(/ROT13/i.test(h), `heading mentions ROT13: "${h.trim()}"`);

  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount > 0, `textarea control present (count=${textareaCount})`);
  const applyCount = await t.page.getByRole('button', { name: /Apply ROT13/i }).count();
  t.assert(applyCount > 0, `Apply ROT13 button present (count=${applyCount})`);

  async function pollFor(needle, timeoutMs = 12000) {
    const start = Date.now();
    let last = '';
    while (Date.now() - start < timeoutMs) {
      const out = await t.outputText().catch(() => '');
      const body = await t.page.evaluate(() => document.body?.innerText || '').catch(() => '');
      last = out || body;
      if ((out && out.includes(needle)) || body.includes(needle)) {
        // Prefer the wb-output content if it has the needle
        return out && out.includes(needle) ? out : body;
      }
      await t.page.waitForTimeout(300);
    }
    return last;
  }

  const plain = 'Hello, World! Meet at 9pm.';
  const expected = 'Uryyb, Jbeyq! Zrrg ng 9cz.';
  try {
    await t.fill('input', plain);
  } catch (e) {
    t.note(`fill(input) failed (${String(e).slice(0, 120)}), trying fillFirstTextarea`);
    await t.fillFirstTextarea(plain);
  }

  const fieldVal = await t.page.evaluate(() => {
    const el = document.querySelector('textarea[name="input"], textarea');
    return el ? el.value : '';
  }).catch(() => '');
  t.assert(fieldVal.includes('Hello'), `input field holds custom text: "${fieldVal.slice(0, 60)}"`);

  await t.clickButton(/Apply ROT13/i);
  const out = await pollFor(expected);
  t.note(`first output=${out.slice(0, 200)}`);
  t.assert(!!out && out.trim().length > 0, 'output non-empty after Apply ROT13');
  t.assert(out.includes(expected), `output contains expected ROT13 "${expected}" (got: "${out.slice(0, 200)}")`);

  // Round-trip: ROT13 is symmetric
  try { await t.fill('input', expected); } catch { await t.fillFirstTextarea(expected); }
  await t.clickButton(/Apply ROT13/i);
  const out2 = await pollFor(plain);
  t.note(`roundtrip output=${out2.slice(0, 200)}`);
  t.assert(out2.includes(plain), `round-trip ROT13 returns original "${plain}" (got: "${out2.slice(0, 200)}")`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? ': ' + err : ''}`);
}
