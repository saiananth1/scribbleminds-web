export default async function run(t) {
  await t.goto();

  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/Unicode/i.test(heading), `page heading mentions Unicode (got: "${heading}")`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, `textarea[name=input] present (count=${textareaCount})`);

  const selectCount = await t.page.locator('select[name="action"]').count();
  t.assert(selectCount > 0, `select[name=action] present (count=${selectCount})`);

  const options = await t.page.locator('select[name="action"] option').evaluateAll((els) => els.map((el) => el.value)).catch(() => []);
  t.note(`action options: ${options.join(',')}`);
  t.assert(options.includes('encode') && options.includes('decode'), 'action select offers encode and decode options');

  const btnCount = await t.page.getByRole('button', { name: /Convert Unicode/i }).count();
  t.assert(btnCount > 0, `"Convert Unicode" primary button present (count=${btnCount})`);

  const getOutput = async () => {
    const pre = t.page.locator('[data-wb-output] pre').first();
    if (await pre.count()) {
      const txt = await pre.innerText().catch(() => '');
      if (txt && txt.trim()) return txt;
    }
    return (await t.page.locator('[data-wb-output]').first().innerText().catch(() => '')) || (await t.outputText().catch(() => '')) || '';
  };

  const waitForIncludes = async (needle, ms = 20000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      const err = await t.errorText().catch(() => '');
      if (err) return out;
      out = await getOutput();
      if (out.includes(needle)) return out;
      await t.page.waitForTimeout(400);
    }
    return out;
  };

  // 1) PRIMARY custom use case: ENCODE realistic text with accents, symbols and emoji
  // Use explicit escapes so é is precomposed U+00E9 regardless of editor normalisation.
  const customEncode = 'Caf\u00e9 \u2615 Launch! \u{1F680}';
  const expectedEncoded = Array.from(customEncode, (ch) => `\\u{${ch.codePointAt(0).toString(16).toUpperCase()}}`).join('');
  t.note(`encode input: ${customEncode}`);
  t.note(`expected encoded: ${expectedEncoded}`);

  await t.fill('input', customEncode);
  await t.page.waitForTimeout(300);
  try { await t.fill('action', 'encode'); } catch (e) { t.note(`select encode failed: ${e.message}`); }

  const filled1 = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filled1 === customEncode, 'custom encode input entered into textarea verbatim');

  await t.clickButton(/Convert Unicode/i);

  let out1 = await waitForIncludes('\\u{1F680}', 20000);
  t.note(`encode output: ${(out1 || '').slice(0, 800)}`);
  t.assert(out1.length > 0, 'encode output non-empty');
  t.assert(out1.includes('\\u{43}\\u{61}\\u{66}\\u{E9}'), 'encoded: Café starts \\u{43}\\u{61}\\u{66}\\u{E9}');
  t.assert(out1.includes('\\u{2615}'), 'encoded: coffee ☕ -> \\u{2615}');
  t.assert(out1.includes('\\u{4C}\\u{61}\\u{75}\\u{6E}\\u{63}\\u{68}\\u{21}'), 'encoded: Launch! -> correct codepoints ending \\u{21}');
  t.assert(out1.includes('\\u{1F680}'), 'encoded: rocket 🚀 -> \\u{1F680}');
  t.assert(out1.includes(expectedEncoded), 'encode output equals fully expected escaped string');
  t.assert(!out1.includes(customEncode), 'encode output does not contain raw unescaped input');

  // Optional download capture (bonus evidence if workbench offers it)
  const clicked1 = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked after encode: ${clicked1}`);
  if (clicked1) {
    const saved1 = await t.saveDownloads().catch(() => []);
    t.note(`saved downloads after encode: ${JSON.stringify(saved1)}`);
    if (saved1.length > 0) t.assert(saved1.every((d) => d.bytes > 0), 'encode download(s) non-empty');
  }

  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error after encode${err1 ? ': ' + err1 : ''}`);

  // 2) DECODE custom realistic escapes, mixing \\u{...} and \\uXXXX forms
  const customDecode = '\\u{43}\\u{61}\\u{66}\\u{E9} \\u2615 Launch\\u{21} \\u{1F680}';
  const expectedDecoded = 'Caf\u00e9 \u2615 Launch! \u{1F680}';
  t.note(`decode input: ${customDecode}`);
  t.note(`expected decoded: ${expectedDecoded}`);

  await t.fill('input', customDecode);
  await t.page.waitForTimeout(300);
  try { await t.fill('action', 'decode'); } catch (e) { t.note(`select decode failed: ${e.message}`); }

  const filled2 = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filled2 === customDecode, 'custom decode input entered into textarea verbatim');

  await t.clickButton(/Convert Unicode/i);

  let out2 = await waitForIncludes('Launch!', 20000);
  t.note(`decode output: ${(out2 || '').slice(0, 800)}`);
  t.assert(out2.length > 0, 'decode output non-empty');
  t.assert(out2.includes('Caf\u00e9'), 'decoded: \\u{E9} -> é (Café)');
  t.assert(out2.includes('\u2615'), 'decoded: \\u2615 -> ☕');
  t.assert(out2.includes('Launch!'), 'decoded: \\u{21} -> !');
  t.assert(out2.includes('\u{1F680}'), 'decoded: \\u{1F680} -> 🚀');
  t.assert(out2.includes(expectedDecoded), 'decode output equals fully expected decoded string');
  t.assert(!out2.includes('\\u{43}') && !out2.includes('\\u2615'), 'decode output no longer contains escape sequences');

  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error after decode${err2 ? ': ' + err2 : ''}`);
}
