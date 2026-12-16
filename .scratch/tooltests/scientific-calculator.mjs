export default async function run(t) {
  await t.goto();
  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/Scientific Calculator/i.test(heading || ''), `heading is Scientific Calculator: ${heading}`);

  const info = await t.page.evaluate(() => {
    const buttons = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean);
    const textareas = [...document.querySelectorAll('textarea')].map((el) => el.name || el.id || el.placeholder || '');
    const inputs = [...document.querySelectorAll('input')].map((el) => el.name || el.id || '');
    return { buttons, textareas, inputs, title: document.title };
  });
  t.note(`buttons: ${JSON.stringify(info.buttons)} textareas: ${JSON.stringify(info.textareas)} inputs: ${JSON.stringify(info.inputs)} title: ${info.title}`);
  t.assert(info.textareas.length >= 1, 'expression textarea present');
  t.assert(info.buttons.some((b) => /Scientific Calculator/i.test(b)), 'primary Scientific Calculator button present');

  async function pollFor(needleList, timeoutMs = 15000) {
    const start = Date.now();
    let last = '';
    while (Date.now() - start < timeoutMs) {
      const snap = await t.page.evaluate(() => {
        const out = document.querySelector('[data-wb-output]');
        const body = document.body ? document.body.innerText : '';
        return { out: out ? (out.textContent || '').trim() : '', body };
      });
      last = snap.out + '\n---BODY---\n' + snap.body;
      if (needleList.every((n) => last.includes(n))) return { ok: true, text: last, out: snap.out };
      // error check
      const err = await t.errorText();
      if (err) return { ok: false, text: last, out: snap.out, error: err };
      await t.page.waitForTimeout(400);
    }
    return { ok: false, text: last };
  }

  // Primary custom use case #1: 3*(4+5)^2 + sqrt(225) + sin(pi/2)*10 = 243+15+10=268
  const expr1 = '3*(4+5)^2 + sqrt(225) + sin(pi/2)*10';
  await t.fill('input', expr1);
  // verify field actually holds our input (not sample/default)
  const val1 = await t.page.evaluate(() => {
    const el = document.querySelector('textarea[name="input"]') || document.querySelector('textarea');
    return el ? el.value : '';
  });
  t.note(`field value after fill1: ${val1}`);
  t.assert(val1.includes('sqrt(225)'), 'textarea holds custom expr1 with sqrt(225)');

  await t.clickButton(/Scientific Calculator/i);
  let r1 = await pollFor([expr1, '268'], 15000);
  t.note(`poll1 ok=${r1.ok} error=${r1.error || ''} out=${(r1.out || '').slice(0, 500)}`);
  t.assert(r1.ok, `custom expr1 ${expr1} shows result 268 in output (out snippet: ${(r1.out || r1.text || '').slice(0, 300).replace(/\s+/g, ' ')})`);

  // Second distinct custom expression to prove output tracks input, not stale placeholder
  // (12^2+9^2)/5 + log(100000)*2 = 225/5 + 5*2 = 45+10=55
  const expr2 = '(12^2 + 9^2) / 5 + log(100000)*2';
  await t.fill('input', expr2);
  const val2 = await t.page.evaluate(() => {
    const el = document.querySelector('textarea[name="input"]') || document.querySelector('textarea');
    return el ? el.value : '';
  });
  t.assert(val2.includes('log(100000)'), 'textarea holds custom expr2 with log(100000)');
  await t.clickButton(/Scientific Calculator/i);
  let r2 = await pollFor([expr2, '55'], 15000);
  t.note(`poll2 ok=${r2.ok} error=${r2.error || ''} out=${(r2.out || '').slice(0, 500)}`);
  t.assert(r2.ok, `custom expr2 ${expr2} shows result 55 in output (snippet: ${(r2.out || r2.text || '').slice(0, 300).replace(/\s+/g, ' ')})`);

  const errFinal = await t.errorText();
  t.assert(!errFinal, `no form error after custom calculations (err=${errFinal})`);
  t.note(`final output: ${(r2.out || '').slice(0, 800)}`);
}
