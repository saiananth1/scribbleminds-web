export default async function run(t) {
  const plain = 'Hello, Scribble!';
  const expected = 'JBSWY3DPFQQFGY3SNFRGE3DFEE======';

  await t.goto();
  await t.waitSettled(2000).catch(() => {});
  const heading = await t.heading();
  t.note(`heading=${heading}`);
  t.assert(/Base32/i.test(heading || ''), `heading mentions Base32: ${heading}`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  const selectCount = await t.page.locator('select[name="action"]').count();
  const runBtnCount = await t.page.getByRole('button', { name: /Convert Base32/i }).count();
  t.assert(textareaCount >= 1, 'input textarea (name=input) present');
  t.assert(selectCount >= 1, 'mode select (name=action) present');
  t.assert(runBtnCount >= 1, 'Convert Base32 primary button present');

  async function waitForOutputContains(needle, ms = 12000) {
    const start = Date.now();
    let last = '';
    while (Date.now() - start < ms) {
      last = await t.outputText();
      if (last.includes(needle)) return last;
      const err = await t.errorText();
      if (err) return last;
      await t.page.waitForTimeout(400);
    }
    return last;
  }

  // PRIMARY real use case: custom realistic text, encode mode
  await t.fill('input', plain);
  await t.fill('action', 'encode');
  const inputVal = await t.page.locator('textarea[name="input"]').first().inputValue();
  t.assert(inputVal === plain, `custom input filled: ${inputVal}`);
  const modeVal = await t.page.locator('select[name="action"]').first().inputValue();
  t.assert(modeVal === 'encode', `mode is encode: ${modeVal}`);

  await t.clickButton(/Convert Base32/i);
  await t.waitSettled(8000);
  const out1 = await waitForOutputContains(expected);
  t.note(`encode output=${JSON.stringify(out1.slice(0, 300))}`);
  t.assert(out1.includes(expected), `encode output contains RFC4648 expected ${expected}`);
  const err1 = await t.errorText();
  t.assert(!err1, `no error after encode${err1 ? ': ' + err1 : ''}`);

  // Round-trip decode: feed the encoded value back in decode mode
  await t.fill('input', expected);
  await t.fill('action', 'decode');
  await t.clickButton(/Convert Base32/i);
  await t.waitSettled(8000);
  const out2 = await waitForOutputContains(plain);
  t.note(`decode output=${JSON.stringify(out2.slice(0, 300))}`);
  t.assert(out2.includes(plain), `decode output round-trips to original ${plain}`);
  const err2 = await t.errorText();
  t.assert(!err2, `no error after decode${err2 ? ': ' + err2 : ''}`);
}
