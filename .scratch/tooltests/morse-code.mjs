export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading.trim()}`);
  t.assert(/morse code translator/i.test(heading), `heading is Morse Code Translator: "${heading.trim()}"`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  const selectCount = await t.page.locator('select[name="action"]').count();
  const buttonCount = await t.page.getByRole('button', { name: /translate morse/i }).count();
  t.assert(textareaCount > 0, `input textarea present (count=${textareaCount})`);
  t.assert(selectCount > 0, `mode select present (count=${selectCount})`);
  t.assert(buttonCount > 0, `Translate Morse button present (count=${buttonCount})`);

  async function pollOutput(needle, ms = 10000) {
    let output = '';
    const start = Date.now();
    while (Date.now() - start < ms) {
      try { output = (await t.outputText()) || ''; } catch {}
      if (!output) {
        output = ((await t.page.locator('[data-wb-output]').textContent().catch(() => '')) || '').trim();
      }
      if (output.includes(needle)) break;
      const errNow = await t.errorText().catch(() => '');
      if (errNow) { t.note(`error during poll: ${errNow}`); break; }
      await t.page.waitForTimeout(300);
    }
    return output;
  }

  // PRIMARY real use case with OWN realistic input (not Try sample "SOS OFFLINE"):
  // "HELLO WORLD" -> .... . .-.. .-.. --- / .-- --- .-. .-.. -..
  const custom = 'HELLO WORLD';
  const expected = '.... . .-.. .-.. --- / .-- --- .-. .-.. -..';
  t.note(`custom encode input=${JSON.stringify(custom)} expected=${JSON.stringify(expected)}`);
  await t.fill('input', custom);
  const inputVal = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(inputVal === custom, `input field set to "${custom}" (got "${inputVal}")`);
  try { await t.fill('action', 'encode'); } catch (e) { t.note(`select encode failed: ${e.message}`); }

  await t.clickButton(/translate morse/i);
  const output = await pollOutput(expected, 12000);
  t.note(`encode output: ${output.slice(0, 300)}`);
  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no error after encode${err1 ? ': ' + err1 : ''}`);
  t.assert(output.trim() === expected || output.includes(expected),
    `encode output equals/contains expected Morse "${expected}" (got "${output.trim()}")`);

  // Round-trip decode: feed Morse back, mode decode, expect original text
  await t.fill('input', expected);
  const inputVal2 = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(inputVal2 === expected, `decode input set (got "${inputVal2}")`);
  try { await t.fill('action', 'decode'); } catch (e) { t.note(`select decode failed: ${e.message}`); }

  await t.clickButton(/translate morse/i);
  const decodeOutput = await pollOutput(custom, 12000);
  t.note(`decode output: ${decodeOutput.slice(0, 300)}`);
  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no error after decode${err2 ? ': ' + err2 : ''}`);
  t.assert(decodeOutput.trim() === custom || decodeOutput.includes(custom),
    `decode output equals/contains "${custom}" (got "${decodeOutput.trim()}")`);

  // Optional download check: if a download link exists, try it; not required for text tool
  const dlCount = await t.page.getByRole('link', { name: /download/i }).count();
  t.note(`download links present: ${dlCount}`);
  if (dlCount > 0) {
    await t.clickDownloadLink();
    const saved = await t.saveDownloads();
    t.note(`saved downloads: ${JSON.stringify(saved)}`);
    if (saved.length) t.assert(saved.every(d => d.bytes > 0), 'download(s) non-empty');
  }

  const settled = await t.waitSettled(5000).catch(() => ({ kind: 'unknown' }));
  t.note(`settled kind: ${settled.kind}`);
  t.assert(settled.kind === 'output', 'tool settled with output');
}
