export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/duplicate word/i.test(h), `heading mentions Duplicate Word: ${h.trim()}`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Draft text/i.test(body0), 'label "Draft text" present for input field');
  t.assert((await t.page.locator('textarea').count()) > 0, 'textarea input present');
  t.assert((await t.page.getByRole('button', { name: 'Find Repeats' }).count()) > 0, 'primary "Find Repeats" button present');

  // Realistic custom draft (NOT the built-in sample "Local tools run fast...").
  // Independently computed (lower-cased [\p{L}\p{N}]+ tokens, count>1, sort by count desc):
  //   strong=3, quokka=2, headlines=2, readers=2, the=2, edits=2, draft=2  => 7 repeated words
  //   singletons (scribble, editors, love, help, and, remember, stories, team, every,
  //               then, again, for, clarity) must NOT appear as rows.
  const custom =
    'Scribble quokka editors love strong headlines. Strong headlines help readers, and readers remember strong stories. The quokka team edits every draft, then edits the draft again for clarity.';

  try {
    await t.fill('input', custom);
  } catch (e) {
    t.note(`fill by name failed (${e.message}); falling back to first textarea`);
    await t.fillFirstTextarea(custom);
  }
  await t.page.waitForTimeout(300);
  const taVal = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(taVal.includes('quokka') && taVal.includes('Strong headlines'), 'textarea holds our custom quokka draft before submit');

  await t.clickButton('Find Repeats');

  // Poll until output reflects OUR custom input (quokka/strong), not placeholder/sample.
  let reflected = false;
  try {
    await t.page.waitForFunction(() => {
      const out = document.querySelector('[data-wb-output]');
      const txt = (out && out.innerText) || (out && out.textContent) || '';
      return /quokka/i.test(txt) && /strong/i.test(txt);
    }, null, { timeout: 15000 });
    reflected = true;
  } catch {}
  t.assert(reflected, 'output reflects custom input (contains quokka and strong) after Find Repeats');

  const err = await t.errorText();
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);

  let out = '';
  try { out = await t.outputText(); } catch {}
  if (!out) out = await t.page.locator('[data-wb-output]').textContent().catch(() => '');
  out = (out || '').trim();
  t.note(`output[0:800]: ${out.slice(0, 800)}`);
  t.assert(out.length > 0, 'output panel is non-empty');

  const rows = await t.page.evaluate(() => {
    const trs = [...document.querySelectorAll('[data-wb-output] table tr')];
    return trs.map((tr) => [...tr.querySelectorAll('th,td')].map((c) => (c.textContent || '').trim()));
  }).catch(() => []);
  t.note(`rows: ${JSON.stringify(rows)}`);
  t.assert(rows.length > 0, 'output table has rows');
  if (rows.length) {
    t.assert(/word/i.test(rows[0][0] || '') && /occurrences/i.test(rows[0][1] || ''), `table header is Word/Occurrences (got ${JSON.stringify(rows[0])})`);
  }

  const map = {};
  for (const r of rows.slice(1)) {
    if (r[0]) map[r[0].toLowerCase()] = r[1];
  }
  t.assert(map['strong'] === '3', `strong = 3 (highest repeat, got ${map['strong']})`);
  t.assert(map['quokka'] === '2', `quokka = 2 (got ${map['quokka']})`);
  t.assert(map['headlines'] === '2', `headlines = 2 (got ${map['headlines']})`);
  t.assert(map['readers'] === '2', `readers = 2 (got ${map['readers']})`);
  t.assert(map['the'] === '2', `the = 2 (got ${map['the']})`);
  t.assert(map['edits'] === '2', `edits = 2 (got ${map['edits']})`);
  t.assert(map['draft'] === '2', `draft = 2 (got ${map['draft']})`);
  t.assert(Object.keys(map).length === 7, `exactly 7 repeated words shown (got keys=${Object.keys(map).join(',')})`);
  t.assert(rows[1] && rows[1][0].toLowerCase() === 'strong' && rows[1][1] === '3', `first data row is strong/3 sorted by frequency desc (got ${JSON.stringify(rows[1])})`);
  // Singletons must be excluded
  for (const w of ['scribble', 'editors', 'clarity', 'banana']) {
    t.assert(!(w in map), `singleton "${w}" is not listed as repeated`);
  }

  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  const bodyNorm = (bodyAfter || '').replace(/\s+/g, ' ');
  t.note(`body has meta 7 repeated=${bodyNorm.includes('7 repeated word')}`);
  t.assert(bodyNorm.includes('7 repeated word'), 'meta/body contains "7 repeated word(s)" for custom draft');

  // Second custom pass: proves results update dynamically, not static/sample residue.
  const custom2 = 'zebra zebra zebra apple banana apple';
  // expected: zebra=3, apple=2, banana=1 (excluded), meta 2 repeated
  try {
    await t.fill('input', custom2);
  } catch {
    await t.fillFirstTextarea(custom2);
  }
  await t.clickButton('Find Repeats');
  let updated = false;
  try {
    await t.page.waitForFunction(() => {
      const trs = [...document.querySelectorAll('[data-wb-output] table tr')];
      const rows = trs.map((tr) => [...tr.querySelectorAll('th,td')].map((c) => (c.textContent || '').trim()));
      const z = rows.find((r) => (r[0] || '').toLowerCase() === 'zebra');
      return z && z[1] === '3';
    }, null, { timeout: 10000 });
    updated = true;
  } catch {}
  t.assert(updated, 'second pass updates output to zebra=3 for custom2 input');
  if (updated) {
    const rows2 = await t.page.evaluate(() => {
      const trs = [...document.querySelectorAll('[data-wb-output] table tr')];
      return trs.map((tr) => [...tr.querySelectorAll('th,td')].map((c) => (c.textContent || '').trim()));
    }).catch(() => []);
    t.note(`rows2: ${JSON.stringify(rows2)}`);
    const map2 = {};
    for (const r of rows2.slice(1)) if (r[0]) map2[r[0].toLowerCase()] = r[1];
    t.assert(map2['apple'] === '2', `custom2 apple = 2 (got ${map2['apple']})`);
    t.assert(!('banana' in map2), 'custom2 singleton banana excluded');
    t.assert(!('quokka' in map2), 'custom2 output no longer contains previous quokka row');
    const body2 = (await t.page.locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ');
    t.assert(body2.includes('2 repeated word'), 'custom2 meta/body contains "2 repeated word(s)"');
  }
}
