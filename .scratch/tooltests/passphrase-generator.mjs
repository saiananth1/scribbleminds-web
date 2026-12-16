export default async function run(t) {
  const WORDS = new Set([
    'amber','anchor','apple','atlas','aurora','badge','bamboo','beacon','birch','blossom',
    'breeze','bridge','canyon','cedar','cinder','cloud','cobalt','comet','copper','coral',
    'crisp','crown','crystal','dawn','delta','drift','echo','ember','emerald','falcon',
    'fern','flint','forest','frost','galaxy','garden','glacier','granite','harbor','hazel',
    'horizon','indigo','island','ivory','jasper','juniper','kelp','kestrel','lagoon','lantern',
    'larch','laurel','linen','lotus','lunar','maple','marble','meadow','mercury','mist',
    'mosaic','nectar','north','oak','oasis','obsidian','ocean','olive','onyx','opal',
    'orbit','orchid','osprey','pebble','pepper','petal','pine','planet','plume','polar',
    'prism','quartz','quill','raven','redwood','reef','ridge','ripple','river','robin',
    'saffron','sage','sand','sapphire','sequoia','shadow','shell','sierra','silver','slate',
    'solar','spark','spruce','star','stone','storm','stream','summit','sun','terra',
    'thistle','thunder','tide','timber','topaz','trail','tulip','valley','velvet','verge',
    'violet','voyage','walnut','wave','willow','wind','winter','wren','zenith','zephyr',
  ]);

  async function waitForShape(count, words, sep) {
    await t.page.waitForFunction(
      ({ count, words, sep }) => {
        const pre = document.querySelector('[data-wb-output] pre');
        if (!pre) return false;
        const lines = (pre.textContent || '').trim().split('\n').filter(Boolean);
        if (lines.length !== count) return false;
        return lines.every((l) => l.split(sep).length === words && l.split(sep).every((w) => /^[a-z]+$/.test(w)));
      },
      { count, words, sep },
      { timeout: 20000 },
    );
  }

  // (1) Page loads with right heading / controls
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading=${h.trim()}`);
  t.assert(/passphrase generator/i.test(h), `heading is Passphrase Generator: ${h.trim()}`);

  const wordsInput = t.page.locator('input[name="words"]');
  const countInput = t.page.locator('input[name="count"]');
  const sepSelect = t.page.locator('select[name="separator"]');
  t.assert(await wordsInput.count() > 0, 'words-per-passphrase number field present');
  t.assert(await countInput.count() > 0, 'how-many number field present');
  t.assert(await sepSelect.count() > 0, 'word separator select present');
  const primaryBtn = t.page.getByRole('button', { name: /generate passphrases/i });
  t.assert(await primaryBtn.count() > 0, 'primary Generate Passphrases button present');
  const pageText = await t.page.locator('body').innerText();
  t.assert(/words per passphrase/i.test(pageText), 'Words per passphrase label visible');
  t.assert(/word separator/i.test(pageText), 'Word separator label visible');

  // Let any auto-run on mount settle so explicit click below is clean
  await t.page.waitForTimeout(800);

  // (2) PRIMARY real use case with OWN realistic custom input (non-defaults):
  // 8 words (default 6), 3 passphrases (default 5), underscore separator (default hyphen)
  await t.fill('words', '8');
  await t.fill('count', '3');
  await t.fill('separator', '_');
  const vWords = await wordsInput.inputValue();
  const vCount = await countInput.inputValue();
  const vSep = await sepSelect.inputValue();
  t.note(`custom values words=${vWords} count=${vCount} separator=${vSep}`);
  t.assert(vWords === '8', `custom words value applied (8): ${vWords}`);
  t.assert(vCount === '3', `custom count value applied (3): ${vCount}`);
  t.assert(vSep === '_', `custom separator value applied (_): ${vSep}`);

  // (3) Run the way a customer would: click primary action
  await waitForShape(3, 8, '_').catch(() => t.note('auto-run shape not yet ready before click'));
  await t.clickButton(/generate passphrases/i);
  await t.page.waitForTimeout(500);
  await waitForShape(3, 8, '_');

  // (4) Semantic verification of result
  const out = (await t.outputText()) || await t.page.locator('[data-wb-output] pre').textContent().catch(() => '');
  const lines = out.trim().split('\n').filter(Boolean);
  t.note(`output lines=${JSON.stringify(lines)}`);
  t.assert(lines.length === 3, `exactly 3 passphrases generated (custom count): got ${lines.length}`);
  t.assert(lines.every((l) => l.split('_').length === 8), 'each passphrase has exactly 8 underscore-joined words (custom words)');
  t.assert(lines.every((l) => !l.includes('-')), 'custom underscore separator honored (no hyphens)');
  t.assert(
    lines.every((l) => l.split('_').every((w) => /^[a-z]+$/.test(w))),
    'every word token is lowercase alphabetic',
  );
  t.assert(
    lines.every((l) => l.split('_').every((w) => WORDS.has(w))),
    'every word token is from the Diceware word list',
  );
  const meta = (await t.page.locator('[data-wb-meta]').textContent().catch(() => '')) || '';
  t.note(`meta=${meta.trim()}`);
  t.assert(/generated 3 diceware-style passphrase\(s\) \(8 words each\)/i.test(meta), `meta confirms 3 x 8 words: ${meta.trim()}`);
  const err = await t.errorText();
  t.assert(!err, `no tool error displayed${err ? ': ' + err : ''}`);

  // Second custom run: different shape proves configurability is honored, not defaults
  await t.fill('words', '4');
  await t.fill('count', '2');
  await t.fill('separator', '.');
  await t.page.waitForTimeout(600); // allow live-run debounce / button re-enable
  await t.clickButton(/generate passphrases/i);
  await t.page.waitForTimeout(500);
  await waitForShape(2, 4, '.');
  const out2 = (await t.page.locator('[data-wb-output] pre').textContent().catch(() => '')) || '';
  const lines2 = out2.trim().split('\n').filter(Boolean);
  t.note(`output2 lines=${JSON.stringify(lines2)}`);
  t.assert(lines2.length === 2, `second run: exactly 2 passphrases: got ${lines2.length}`);
  t.assert(lines2.every((l) => l.split('.').length === 4), 'second run: each passphrase has exactly 4 dot-joined words');
  t.assert(
    lines2.every((l) => l.split('.').every((w) => WORDS.has(w))),
    'second run: every token from Diceware word list',
  );
  const meta2 = (await t.page.locator('[data-wb-meta]').textContent().catch(() => '')) || '';
  t.assert(/generated 2 diceware-style passphrase\(s\) \(4 words each\)/i.test(meta2), `second meta confirms 2 x 4 words: ${meta2.trim()}`);
  const err2 = await t.errorText();
  t.assert(!err2, `no tool error after second run${err2 ? ': ' + err2 : ''}`);

  await t.screenshot().catch(() => {});
}
