export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading() || '').trim();
  t.assert(/Password Generator/i.test(heading), `heading is Password Generator: "${heading}"`);

  const bodyText = await t.page.locator('body').innerText();
  t.assert(/Password length \(8–128\)|Password length/.test(bodyText), 'shows Password length control label');
  t.assert(/Number of passwords/.test(bodyText), 'shows Number of passwords control label');
  t.assert(/Include symbols/.test(bodyText), 'shows Include symbols control label');
  t.assert(/Generate Passwords/.test(bodyText), 'shows Generate Passwords action button');

  const controls = await t.page.evaluate(() =>
    [...document.querySelectorAll('[data-wb-field]')].map((el) => `${el.name}:${el.type || el.tagName} val=${el.value}`),
  );
  t.note(`controls: ${controls.join(' | ')}`);
  t.assert(controls.some((c) => c.startsWith('length:')), 'length field present');
  t.assert(controls.some((c) => c.startsWith('count:')), 'count field present');
  t.assert(controls.some((c) => c.startsWith('symbols:')), 'symbols field present');

  const allowedSymbolsOn = new Set(('abcdefghijkmnopqrstuvwxyz' + 'ABCDEFGHJKLMNPQRSTUVWXYZ' + '23456789' + '!@#$%^&*()-_=+[]{}:;,.?').split(''));
  const allowedSymbolsOff = new Set(('abcdefghijkmnopqrstuvwxyz' + 'ABCDEFGHJKLMNPQRSTUVWXYZ' + '23456789').split(''));
  const symbolSet = new Set('!@#$%^&*()-_=+[]{}:;,.?'.split(''));

  async function outputLines() {
    const out = await t.outputText();
    return out.split('\n').map((s) => s.trim()).filter(Boolean);
  }
  async function metaText() {
    return t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-meta]');
      return el ? (el.textContent || '').trim() : '';
    }).catch(() => '');
  }
  async function waitForShape(expectedCount, expectedLen, label) {
    // The workbench auto-runs on mount with defaults (20x5), so wait until
    // the output actually matches the custom request, not just any output.
    const started = Date.now();
    let lines = await outputLines();
    while (Date.now() - started < 12000) {
      lines = await outputLines();
      if (lines.length === expectedCount && lines.every((l) => l.length === expectedLen)) break;
      await t.page.waitForTimeout(250);
    }
    t.note(`${label}: lines=${lines.length} lens=${lines.map((l) => l.length).join(',')} meta="${await metaText()}" first="${lines[0] || ''}"`);
    return lines;
  }
  async function generateAndWait(count, len, label) {
    await t.clickButton(/Generate Passwords/i);
    await t.page.waitForTimeout(400);
    const settled = await t.waitSettled(15000).catch(() => ({ kind: 'timeout' }));
    t.note(`${label} settled=${settled.kind}${settled.error ? ` error=${settled.error}` : ''}`);
    return waitForShape(count, len, label);
  }
  function checkPasswords(lines, { count, len, symbolsOn, label }) {
    t.assert(lines.length === count, `${label}: exactly ${count} passwords (got ${lines.length})`);
    t.assert(lines.every((l) => l.length === len), `${label}: every password is ${len} chars (got ${lines.map((l) => l.length).join(',')})`);
    const allowed = symbolsOn ? allowedSymbolsOn : allowedSymbolsOff;
    t.assert(lines.every((l) => [...l].every((ch) => allowed.has(ch))), `${label}: all chars from the expected crypto pools${symbolsOn ? ' incl. symbols' : ' (no symbols)'}`);
    t.assert(new Set(lines).size === lines.length, `${label}: all passwords are distinct`);
    const hasLower = (s) => /[a-z]/.test(s);
    const hasUpper = (s) => /[A-Z]/.test(s);
    const hasDigit = (s) => /[2-9]/.test(s);
    const hasSymbol = (s) => [...s].some((ch) => symbolSet.has(ch));
    t.assert(lines.every(hasLower), `${label}: every password contains a lowercase letter`);
    t.assert(lines.every(hasUpper), `${label}: every password contains an uppercase letter`);
    t.assert(lines.every(hasDigit), `${label}: every password contains a digit`);
    if (symbolsOn) {
      t.assert(lines.every(hasSymbol), `${label}: every password contains a symbol (symbols on)`);
    } else {
      t.assert(lines.every((s) => !hasSymbol(s)), `${label}: no password contains a symbol (symbols off)`);
    }
  }

  // --- Primary real customer use: custom strong passwords for account signup ---
  // Realistic request: 24-char passwords, 4 at a time, symbols included.
  await t.fill('length', '24');
  await t.fill('count', '4');
  const symbolsLoc = t.page.locator('input[name="symbols"]').first();
  if (!(await symbolsLoc.isChecked().catch(() => false))) {
    await symbolsLoc.check();
  }
  const lenVal = await t.page.locator('input[name="length"]').first().inputValue().catch(() => '');
  const countVal = await t.page.locator('input[name="count"]').first().inputValue().catch(() => '');
  t.assert(lenVal === '24', `length field holds custom value 24 (got "${lenVal}")`);
  t.assert(countVal === '4', `count field holds custom value 4 (got "${countVal}")`);
  t.assert(await symbolsLoc.isChecked().catch(() => false), 'symbols checkbox is checked for primary run');

  const lines1 = await generateAndWait(4, 24, 'run1 24x4 symbols-on');
  checkPasswords(lines1, { count: 4, len: 24, symbolsOn: true, label: 'run1' });
  const meta1 = await metaText();
  t.assert(/Generated 4 cryptographic password\(s\) \(24 chars each\)/.test(meta1), `meta confirms 4 x 24 chars: "${meta1}"`);
  const err1 = await t.errorText();
  t.assert(!err1, `no tool error after run1${err1 ? `: ${err1}` : ''}`);

  // --- Second run with different realistic params proves params drive output ---
  await t.fill('length', '16');
  await t.fill('count', '2');
  const lines2 = await generateAndWait(2, 16, 'run2 16x2 symbols-on');
  checkPasswords(lines2, { count: 2, len: 16, symbolsOn: true, label: 'run2' });
  const meta2 = await metaText();
  t.assert(/Generated 2 cryptographic password\(s\) \(16 chars each\)/.test(meta2), `meta confirms 2 x 16 chars: "${meta2}"`);
  t.assert(lines2.every((l) => !lines1.includes(l)), 'run2 passwords are freshly generated (not reused from run1)');

  // --- Third run: symbols off (e.g. for a form rejecting special chars) ---
  await t.fill('length', '12');
  await t.fill('count', '3');
  await symbolsLoc.uncheck();
  t.assert(!(await symbolsLoc.isChecked().catch(() => true)), 'symbols checkbox unchecked for run3');
  const lines3 = await generateAndWait(3, 12, 'run3 12x3 symbols-off');
  checkPasswords(lines3, { count: 3, len: 12, symbolsOn: false, label: 'run3' });
  const meta3 = await metaText();
  t.assert(/Generated 3 cryptographic password\(s\) \(12 chars each\)/.test(meta3), `meta confirms 3 x 12 chars: "${meta3}"`);

  t.note(`sample run1[0]=${lines1[0] || ''} run2[0]=${lines2[0] || ''} run3[0]=${lines3[0] || ''}`);
}
