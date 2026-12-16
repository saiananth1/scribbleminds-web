export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/hex/i.test(h), `heading mentions Hex: "${h}"`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, `textarea[name=input] present (count=${textareaCount})`);

  // Label check if visible
  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Plain text/i.test(bodyText), 'page shows "Plain text" label for input');

  const btnCount = await t.page.getByRole('button', { name: /Encode Hex/i }).count();
  t.assert(btnCount > 0, `primary "Encode Hex" button present (count=${btnCount})`);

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

  const waitForNotIncludes = async (needle, ms = 5000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getOutput();
      if (!out.includes(needle)) return out;
      await t.page.waitForTimeout(400);
    }
    return out;
  };

  // 1) PRIMARY custom use case: encode realistic UTF-8 text incl. punctuation and non-ASCII
  const custom = 'Hello, Scribbleminds! Offline tools — 2026 ✓';
  const expectedHex = Array.from(Buffer.from(custom, 'utf8'), (b) => b.toString(16).padStart(2, '0')).join(' ');
  t.note(`custom: ${custom}`);
  t.note(`expectedHex: ${expectedHex}`);

  // sanity: known simple mapping embedded
  // 'H' = 48, 'e'=65 etc. ensures expected calculation is intentional
  t.assert(expectedHex.startsWith('48 65 6c 6c 6f'), 'expected hex sanity starts with 48 65 6c 6c 6f for Hello');

  try {
    await t.fill('input', custom);
  } catch (e) {
    t.note(`fill by name failed (${e.message}), falling back to first textarea`);
    await t.fillFirstTextarea(custom);
  }
  await t.page.waitForTimeout(300);

  await t.clickButton(/Encode Hex/);
  await t.page.waitForTimeout(500);

  let out1 = await waitForIncludes(expectedHex, 15000);
  t.note(`output1: ${out1.replace(/\n/g, ' | ')}`);
  t.assert(out1.length > 0, 'output non-empty after Encode Hex (custom)');
  t.assert(out1.includes(expectedHex), 'output contains correct space-separated hex for custom realistic text');

  // also verify output normalized (collapse whitespace) equals expected exactly-ish
  const normalized = out1.trim().replace(/\s+/g, ' ');
  t.assert(normalized === expectedHex || normalized.includes(expectedHex), `normalized output matches expected hex exactly (got: ${normalized.slice(0, 200)})`);

  const err1 = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
  t.assert(!err1, `no tool error after custom encode${err1 ? ': ' + err1 : ''}`);

  // 2) Second distinct realistic input to prove not stale / sample-only
  const custom2 = 'Invoice #1042: $290.00 paid';
  const expected2 = Array.from(Buffer.from(custom2, 'utf8'), (b) => b.toString(16).padStart(2, '0')).join(' ');
  t.note(`custom2 expected: ${expected2}`);
  try {
    await t.fill('input', custom2);
  } catch (e) {
    await t.fillFirstTextarea(custom2);
  }
  await t.page.waitForTimeout(300);
  await t.clickButton(/Encode Hex/);
  let out2 = await waitForIncludes(expected2, 15000);
  t.note(`output2: ${out2.replace(/\n/g, ' | ')}`);
  t.assert(out2.includes(expected2), 'second custom input encodes to its correct hex (not stale output)');

  const err2 = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
  t.assert(!err2, `no tool error after second encode${err2 ? ': ' + err2 : ''}`);
}
