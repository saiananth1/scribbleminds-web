export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.assert(/unicode inspector/i.test(h || ''), `heading is Unicode Inspector: ${(h || '').trim()}`);

  const taCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(taCount > 0, 'textarea[name=input] present');

  const btnCount = await t.page.getByRole('button', { name: /Unicode Inspector/i }).count();
  t.assert(btnCount > 0, 'primary Unicode Inspector button present');

  // Custom realistic input: accented letter, euro sign, digit, emoji, punctuation, spaces
  const custom = 'Café €9 😀!';
  t.note(`custom input: ${JSON.stringify(custom)} chars=${[...custom].length}`);

  await t.fill('input', custom);

  // Run the way a customer would: click primary action (liveRun may also auto-run)
  try {
    await t.clickButton(/Unicode Inspector/i);
    t.note('clicked primary Unicode Inspector button');
  } catch (e) {
    t.note(`primary click failed, relying on liveRun: ${String(e).slice(0, 200)}`);
  }

  // Poll until output reflects OUR custom input (avoid placeholder false-positive)
  let rows = [];
  let meta = '';
  let out = '';
  for (let i = 0; i < 40; i++) {
    out = await t.page.evaluate(() => (document.querySelector('[data-wb-output]')?.textContent || '').trim()).catch(() => '');
    meta = await t.page.evaluate(() => (document.querySelector('[data-wb-meta]')?.textContent || '').trim()).catch(() => '');
    rows = await t.page.evaluate(() =>
      [...document.querySelectorAll('[data-wb-output] table tr')].map((tr) =>
        [...tr.querySelectorAll('th,td')].map((c) => (c.textContent || '').trim())
      )
    ).catch(() => []);
    if (out.includes('U+1F600') && out.includes('U+20AC') && out.includes('U+00E9')) break;
    await t.page.waitForTimeout(500);
  }

  t.note(`meta=${JSON.stringify(meta)}`);
  t.note(`rows=${JSON.stringify(rows)}`);
  t.note(`outputSnippet=${out.slice(0, 400)}`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error displayed${err ? ': ' + err : ''}`);

  t.assert(meta.includes('10 character'), `meta reports 10 characters inspected: ${meta}`);
  t.assert(rows.length === 11, `table has header + 10 rows (got ${rows.length})`);
  t.assert(rows[0] && rows[0].join('|') === 'Char|Code point|UTF-8 bytes|UTF-16 units|Class', `header row correct: ${(rows[0] || []).join('|')}`);

  const findRow = (cp) => rows.find((r) => r[1] === cp);
  const eAcute = findRow('U+00E9');
  t.assert(!!eAcute, 'row for é U+00E9 present');
  t.assert(eAcute && eAcute[0] === 'é' && eAcute[2] === '2' && eAcute[3] === '1' && eAcute[4] === 'letter',
    `é row correct (utf8=2 utf16=1 letter): ${JSON.stringify(eAcute)}`);

  const euro = findRow('U+20AC');
  t.assert(!!euro, 'row for € U+20AC present');
  t.assert(euro && euro[0] === '€' && euro[2] === '3' && euro[3] === '1' && euro[4] === 'symbol',
    `€ row correct (utf8=3 utf16=1 symbol): ${JSON.stringify(euro)}`);

  const emoji = findRow('U+1F600');
  t.assert(!!emoji, 'row for 😀 U+1F600 present');
  t.assert(emoji && emoji[0] === '😀' && emoji[2] === '4' && emoji[3] === '2' && emoji[4] === 'symbol',
    `😀 row correct (utf8=4 utf16=2 symbol): ${JSON.stringify(emoji)}`);

  const digit = findRow('U+0039');
  t.assert(digit && digit[0] === '9' && digit[4] === 'number', `9 row correct (number): ${JSON.stringify(digit)}`);

  const bang = findRow('U+0021');
  t.assert(bang && bang[0] === '!' && bang[4] === 'punctuation', `! row correct (punctuation): ${JSON.stringify(bang)}`);

  const spaceRows = rows.filter((r) => r[1] === 'U+0020');
  t.assert(spaceRows.length === 2 && spaceRows.every((r) => r[0] === '␣' && r[4] === 'whitespace'),
    `space rows shown as ␣ whitespace x2: ${JSON.stringify(spaceRows)}`);

  t.assert(out.includes('U+00E9') && out.includes('U+20AC') && out.includes('U+1F600'),
    'output text contains expected code points for custom input');
}
