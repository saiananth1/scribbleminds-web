export default async function run(t) {
  await t.goto();

  const headingText = (await t.heading()) || '';
  t.assert(/octal\s+converter/i.test(headingText), `heading is Octal Converter (got: ${headingText.trim()})`);

  // Verify primary controls exist as a customer would see them
  const controlInfo = await t.page.evaluate(() => {
    const ta = document.querySelector('textarea[name="input"]');
    const sel = document.querySelector('select[name="mode"]');
    const opts = sel ? [...sel.options].map((o) => o.value) : [];
    const runBtns = [...document.querySelectorAll('button[type="submit"], button')].map((b) => (b.textContent || '').trim());
    return { hasTextarea: !!ta, hasMode: !!sel, opts, runBtns, modeValue: sel ? sel.value : '' };
  });
  t.note(`controls: ${JSON.stringify(controlInfo)}`);
  t.assert(controlInfo.hasTextarea, 'input textarea (name=input) present');
  t.assert(controlInfo.hasMode && controlInfo.opts.includes('encode') && controlInfo.opts.includes('decode'),
    `mode select has encode/decode options (got: ${controlInfo.opts.join(',')})`);
  t.assert(controlInfo.runBtns.some((s) => /octal converter/i.test(s)), `primary Octal Converter button present (buttons: ${controlInfo.runBtns.join(' | ')})`);

  // PRIMARY real use case: custom realistic text -> octal byte values (encode)
  const custom = 'Hi, Octal 42!';
  const expected = Array.from(new TextEncoder().encode(custom), (b) => b.toString(8).padStart(3, '0')).join(' ');
  t.note(`custom input=${JSON.stringify(custom)} expected octal=${expected}`);

  await t.fill('input', custom);
  // ensure encode mode (default, but set explicitly like a customer switching/viewing the control)
  try { await t.fill('mode', 'encode'); } catch (e) { t.note(`mode set encode via harness failed (may be default): ${e.message}`); }

  await t.clickButton(/Octal Converter/i);

  async function pollFor(needle, timeoutMs = 15000) {
    const start = Date.now();
    let last = '';
    while (Date.now() - start < timeoutMs) {
      last = await t.outputText();
      const err = await t.errorText().catch(() => '');
      if (err) return { found: false, last, err };
      // must reflect MY input, not the placeholder/sample default
      if (last && last.includes(needle) && !/Enter input or click Try sample/i.test(last)) {
        return { found: true, last, err: '' };
      }
      await t.page.waitForTimeout(400);
    }
    return { found: false, last, err: '' };
  }

  const enc = await pollFor(expected);
  t.note(`encode output: ${enc.last.slice(0, 500)} err=${enc.err}`);
  t.assert(enc.found, `encode output contains expected octal "${expected}"`);
  t.assert(!enc.err, `no tool error on encode ${enc.err ? ': ' + enc.err : ''}`);

  // Second leg: decode round-trip proves the reverse workflow also works semantically
  try { await t.fill('mode', 'decode'); } catch (e) { t.note(`mode set decode failed: ${e.message}`); }
  await t.fill('input', expected);
  await t.clickButton(/Octal Converter/i);
  const dec = await pollFor(custom);
  t.note(`decode output: ${dec.last.slice(0, 500)} err=${dec.err}`);
  t.assert(dec.found, `decode output round-trips to original "${custom}"`);
  t.assert(!dec.err, `no tool error on decode ${dec.err ? ': ' + dec.err : ''}`);
}
