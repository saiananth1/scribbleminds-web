export default async function run(t) {
  await t.goto();

  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/Code Point/i.test(heading), `page heading mentions Code Point (got: "${heading}")`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, `textarea[name=input] present (count=${textareaCount})`);

  // mode select: registry id is "mode", verify options encode/decode if present
  const modeCount = await t.page.locator('select[name="mode"]').count();
  t.note(`select[name=mode] count=${modeCount}`);
  let options = [];
  if (modeCount > 0) {
    options = await t.page.locator('select[name="mode"] option').evaluateAll((els) => els.map((el) => el.value)).catch(() => []);
  } else {
    // fallback: any select whose options include encode
    options = await t.page.locator('select').first().locator('option').evaluateAll((els) => els.map((el) => el.value)).catch(() => []);
    t.note(`fallback first select options: ${options.join(',')}`);
  }
  t.note(`mode options: ${options.join(',')}`);
  if (options.length) {
    t.assert(options.includes('encode') && options.includes('decode'), 'mode select offers encode and decode options');
  } else {
    t.assert(false, 'mode select offers encode and decode options (no options found)');
  }

  const btnCount = await t.page.getByRole('button', { name: /Code Point Converter/i }).count();
  t.assert(btnCount > 0, `"Code Point Converter" primary button present (count=${btnCount})`);

  const getOutput = async () => {
    const pre = t.page.locator('[data-wb-output] pre').first();
    if (await pre.count()) {
      const txt = await pre.innerText().catch(() => '');
      if (txt && txt.trim()) return txt;
    }
    return (await t.page.locator('[data-wb-output]').first().innerText().catch(() => '')) || (await t.outputText().catch(() => '')) || '';
  };

  const normalize = (s) => (s || '').replace(/\s+/g, ' ').trim();

  const waitForIncludes = async (needle, ms = 20000) => {
    const start = Date.now();
    let out = '';
    const normNeedle = normalize(needle);
    while (Date.now() - start < ms) {
      const err = await t.errorText().catch(() => '');
      if (err) return out;
      out = await getOutput();
      if (normalize(out).includes(normNeedle)) return out;
      await t.page.waitForTimeout(400);
    }
    return out;
  };

  const setMode = async (mode) => {
    try {
      await t.fill('mode', mode);
      const val = await t.page.locator('select[name="mode"]').first().inputValue().catch(() => '');
      if (val === mode) return true;
      t.note(`select[name=mode] value after fill="${val}", expected ${mode}`);
    } catch (e) {
      t.note(`fill mode ${mode} failed: ${e.message}`);
    }
    // fallback to first select
    try {
      await t.page.locator('select').first().selectOption(mode);
      return true;
    } catch (e) {
      t.note(`fallback select ${mode} failed: ${e.message}`);
      return false;
    }
  };

  const clickPrimary = async () => {
    const c = await t.page.getByRole('button', { name: /Code Point Converter/i }).count();
    if (c > 0) {
      await t.clickButton(/Code Point Converter/i);
      return true;
    }
    t.note('no primary button to click (live tool?)');
    return false;
  };

  // 1) PRIMARY custom ENCODE: realistic text with accent, symbol, emoji, punctuation
  const customEncode = 'Caf\u00e9 \u2615 Launch! \u{1F680}';
  const expectedEncoded = Array.from(customEncode, (ch) => `U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`).join(' ');
  t.note(`encode input: ${customEncode}`);
  t.note(`expected encoded: ${expectedEncoded}`);

  try { await t.fill('input', customEncode); } catch (e) { t.note(`fill input failed ${e.message}, fallback textarea`); await t.fillFirstTextarea(customEncode); }
  await t.page.waitForTimeout(300);
  await setMode('encode');
  await t.page.waitForTimeout(300);

  const filled1 = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filled1 === customEncode, 'custom encode input entered into textarea verbatim');

  await clickPrimary();

  let out1raw = await waitForIncludes(expectedEncoded, 20000);
  const out1 = normalize(out1raw);
  t.note(`encode output: ${out1.slice(0, 1000)}`);
  t.assert(out1.length > 0, 'encode output non-empty');
  t.assert(out1.includes('U+0043 U+0061 U+0066 U+00E9'), 'encoded: Café -> U+0043 U+0061 U+0066 U+00E9');
  t.assert(out1.includes('U+2615'), 'encoded: coffee -> U+2615');
  t.assert(out1.includes('U+004C U+0061 U+0075 U+006E U+0063 U+0068 U+0021'), 'encoded: Launch! -> correct code points ending U+0021');
  t.assert(out1.includes('U+1F680'), 'encoded: rocket -> U+1F680');
  t.assert(out1 === expectedEncoded || out1.includes(expectedEncoded), 'encode output equals fully expected U+ sequence');
  t.assert(!out1.includes(customEncode), 'encode output does not contain raw Café input verbatim');

  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error after encode${err1 ? ': ' + err1 : ''}`);

  // Optional download capture (bonus)
  const clicked1 = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked after encode: ${clicked1}`);
  if (clicked1) {
    const saved1 = await t.saveDownloads().catch(() => []);
    t.note(`saved downloads after encode: ${JSON.stringify(saved1)}`);
    if (saved1.length > 0) t.assert(saved1.every((d) => d.bytes > 0), 'encode download(s) non-empty');
  }

  // 2) DECODE custom U+ sequence back to text (round-trip proof)
  const customDecode = expectedEncoded;
  const expectedDecoded = customEncode;
  t.note(`decode input: ${customDecode}`);
  t.note(`expected decoded: ${expectedDecoded}`);

  try { await t.fill('input', customDecode); } catch (e) { await t.fillFirstTextarea(customDecode); }
  await t.page.waitForTimeout(300);
  await setMode('decode');
  await t.page.waitForTimeout(300);

  const filled2 = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filled2 === customDecode, 'custom decode input entered into textarea verbatim');

  await clickPrimary();

  // Poll until output reflects decoded custom input; guard against stale encode output:
  // wait for a needle that only decode output contains (the literal Café text)
  let out2raw = await waitForIncludes('Caf\u00e9', 20000);
  // give a tick then re-read for full string
  await t.page.waitForTimeout(500);
  out2raw = (await getOutput()) || out2raw;
  const out2 = normalize(out2raw);
  t.note(`decode output: ${out2.slice(0, 1000)}`);
  t.assert(out2.length > 0, 'decode output non-empty');
  t.assert(out2.includes('Caf\u00e9'), 'decoded: U+00E9 -> é (Café)');
  t.assert(out2.includes('\u2615'), 'decoded: U+2615 -> coffee symbol');
  t.assert(out2.includes('Launch!'), 'decoded: ...U+0021 -> Launch!');
  t.assert(out2.includes('\u{1F680}'), 'decoded: U+1F680 -> rocket emoji');
  t.assert(out2.includes(normalize(expectedDecoded)), 'decode output equals fully expected decoded string');
  t.assert(!out2.includes('U+0043') && !out2.includes('U+1F680'), 'decode output no longer contains U+ tokens');

  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error after decode${err2 ? ': ' + err2 : ''}`);
}
