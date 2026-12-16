export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/ascii/i.test(h), `heading mentions ASCII: ${h}`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  const selectCount = await t.page.locator('select[name="action"]').count();
  const buttonCount = await t.page.getByRole('button', { name: /convert ascii/i }).count();
  t.assert(textareaCount > 0, `input textarea present (count=${textareaCount})`);
  t.assert(selectCount > 0, `mode select present (count=${selectCount})`);
  t.assert(buttonCount > 0, `Convert ASCII button present (count=${buttonCount})`);

  // Primary real use case: custom encode (not Try sample "Hello")
  const custom = 'Dev-42!';
  const expected = Array.from(custom, (ch) => ch.charCodeAt(0)).join(' ');
  t.note(`custom encode input=${JSON.stringify(custom)} expected=${expected}`);
  await t.fill('input', custom);
  try { await t.fill('action', 'encode'); } catch (e) { t.note(`select encode failed: ${e.message}`); }
  await t.clickButton(/convert ascii/i);
  // waitSettled can return instantly on placeholder text, so poll for expected value
  let output = '';
  for (let i = 0; i < 40; i++) {
    await t.page.waitForTimeout(300);
    try { output = (await t.outputText()) || ''; } catch {}
    if (!output) {
      output = ((await t.page.locator('[data-wb-output]').textContent().catch(() => '')) || '').trim();
    }
    if (output.includes(expected)) break;
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { t.note(`encode error during poll: ${errNow}`); break; }
  }
  t.assert(!(await t.errorText().catch(() => '')), 'encode no error');
  t.note(`encode output: ${output.slice(0, 200)}`);
  t.assert(output.includes(expected), `encode output contains "${expected}"`);

  // Round-trip decode: feed the codes back in decode mode, expect original text
  await t.fill('input', expected);
  try { await t.fill('action', 'decode'); } catch (e) { t.note(`select decode failed: ${e.message}`); }
  await t.clickButton(/convert ascii/i);

  let decodeOutput = '';
  for (let i = 0; i < 30; i++) {
    await t.page.waitForTimeout(300);
    try { decodeOutput = (await t.outputText()) || ''; } catch {}
    if (!decodeOutput) {
      decodeOutput = ((await t.page.locator('[data-wb-output]').textContent().catch(() => '')) || '').trim();
    }
    if (decodeOutput.includes(custom)) break;
  }
  t.note(`decode output: ${decodeOutput.slice(0, 200)}`);
  t.assert(decodeOutput.includes(custom), `decode output contains original "${custom}"`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no final error shown${err ? ': ' + err : ''}`);
}
