export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/repeated phrase finder/i.test(h), `heading is Repeated Phrase Finder: ${h.trim()}`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/phrases you used more than once/i.test(body0), 'page description "Phrases you used more than once" present');
  t.assert((await t.page.locator('textarea').count()) > 0, 'textarea input present');
  t.assert((await t.page.locator('input[name="phraseSize"]').count()) > 0, 'phraseSize number input present');
  t.assert(/phrase size/i.test(body0), 'label "Phrase Size" present');
  const btnCount = await t.page.getByRole('button', { name: /repeated phrase finder/i }).count();
  t.assert(btnCount > 0, `primary "Repeated Phrase Finder" button present (count=${btnCount})`);

  // Realistic custom draft (NOT the built-in sample). Independently computed
  // with phraseSize=3, lower-cased word tokens, count>1, sort by count desc:
  //   the spring cleanup=4 (unique max)
  //   garden club planned=2, club planned the=2, planned the spring=2, the garden club=2
  //   => exactly 5 repeated 3-word phrases, meta "5 repeated 3-word phrase(s)"
  // Singletons such as "neighbors praised the" / "spring cleanup crew" must be excluded.
  const custom =
    'Our garden club planned the spring cleanup for Saturday morning. ' +
    'The garden club planned the spring cleanup early. ' +
    'Neighbors praised the spring cleanup crew for clearing the park trails quickly. ' +
    'The garden club thanked every volunteer who joined the spring cleanup on Saturday.';

  try {
    await t.fill('input', custom);
  } catch (e) {
    t.note(`fill input by name failed (${e.message}); falling back to first textarea`);
    await t.fillFirstTextarea(custom);
  }
  try {
    await t.fill('phraseSize', '3');
  } catch (e) {
    t.note(`fill phraseSize failed: ${e.message}`);
  }
  await t.page.waitForTimeout(300);

  const taVal = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(taVal.includes('garden club') && taVal.includes('spring cleanup'), 'textarea holds our custom garden-club draft before run');
  const psVal = await t.page.locator('input[name="phraseSize"]').first().inputValue().catch(() => '');
  t.assert(psVal === '3', `phraseSize field is 3 before run (got ${JSON.stringify(psVal)})`);

  await t.clickButton(/repeated phrase finder/i);

  // Poll until output reflects OUR custom input, not placeholder/sample.
  let reflected = false;
  try {
    await t.page.waitForFunction(() => {
      const out = document.querySelector('[data-wb-output]');
      const txt = ((out && out.innerText) || (out && out.textContent) || '').toLowerCase();
      return txt.includes('the spring cleanup') && txt.includes('garden club planned');
    }, null, { timeout: 15000 });
    reflected = true;
  } catch {}
  t.assert(reflected, 'output reflects custom input (the spring cleanup + garden club planned) after run');

  const err = await t.errorText();
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);

  let out = '';
  try { out = await t.outputText(); } catch {}
  if (!out) out = await t.page.locator('[data-wb-output]').textContent().catch(() => '');
  out = (out || '').trim();
  t.note(`output[0:800]: ${out.slice(0, 800)}`);
  t.assert(out.length > 0, 'output panel is non-empty');
  t.assert(/the spring cleanup/i.test(out), 'output text/table contains "the spring cleanup"');
  t.assert(/garden club planned/i.test(out), 'output text/table contains "garden club planned"');

  // Extract phrase->count map from table rows if rendered, else from "N× phrase" text lines.
  async function extractMap() {
    const rows = await t.page.evaluate(() => {
      const trs = [...document.querySelectorAll('[data-wb-output] table tr')];
      return trs.map((tr) => [...tr.querySelectorAll('th,td')].map((c) => (c.textContent || '').trim()));
    }).catch(() => []);
    if (rows && rows.length > 1) return { rows, map: Object.fromEntries(rows.slice(1).filter((r) => r[0]).map((r) => [r[0].toLowerCase(), r[1]])) };
    const txt = (await t.outputText().catch(() => '')) || out;
    const m = {};
    for (const line of txt.split(/\n+/)) {
      const mm = line.trim().match(/^(\d+)\s*[×x]\s+(.+)$/i);
      if (mm) m[mm[2].trim().toLowerCase()] = mm[1];
    }
    return { rows, map: m };
  }

  const { rows, map } = await extractMap();
  t.note(`rows: ${JSON.stringify(rows)} map: ${JSON.stringify(map)}`);
  t.assert(Object.keys(map).length > 0, 'phrase->count map extracted from output (table or text)');
  if (rows && rows.length > 0) {
    t.assert(/phrase/i.test(rows[0][0] || '') && /occurrences/i.test(rows[0][1] || ''), `table header is Phrase/Occurrences (got ${JSON.stringify(rows[0])})`);
    t.assert(rows[1] && rows[1][0].toLowerCase() === 'the spring cleanup' && rows[1][1] === '4', `first data row is the spring cleanup/4 sorted desc (got ${JSON.stringify(rows[1])})`);
  }
  t.assert(map['the spring cleanup'] === '4', `the spring cleanup = 4 (got ${map['the spring cleanup']})`);
  t.assert(map['garden club planned'] === '2', `garden club planned = 2 (got ${map['garden club planned']})`);
  t.assert(map['club planned the'] === '2', `club planned the = 2 (got ${map['club planned the']})`);
  t.assert(map['planned the spring'] === '2', `planned the spring = 2 (got ${map['planned the spring']})`);
  t.assert(map['the garden club'] === '2', `the garden club = 2 (got ${map['the garden club']})`);
  t.assert(Object.keys(map).length === 5, `exactly 5 repeated 3-word phrases (got keys=${Object.keys(map).join(' | ')})`);
  for (const p of ['neighbors praised the', 'spring cleanup crew', 'park trails quickly', 'quickly the garden']) {
    t.assert(!(p in map), `singleton 3-word phrase "${p}" is not listed as repeated`);
  }

  const bodyAfter = (await t.page.locator('body').innerText().catch(() => '') || '').replace(/\s+/g, ' ');
  t.assert(bodyAfter.includes('5 repeated 3-word phrase'), 'meta/body contains "5 repeated 3-word phrase(s)" for custom draft');

  // Second pass: phraseSize=2 proves the Phrase Size control changes n-grams.
  // Independently computed for same text, n=2 (count>1):
  //   the spring=4, spring cleanup=4, garden club=3, club planned=2, planned the=2, the garden=2 => 6 repeated
  try { await t.fill('phraseSize', '2'); } catch (e) { t.note(`second phraseSize fill failed: ${e.message}`); }
  await t.clickButton(/repeated phrase finder/i);
  let updated = false;
  try {
    await t.page.waitForFunction(() => {
      const out = document.querySelector('[data-wb-output]');
      const txt = ((out && out.innerText) || (out && out.textContent) || '').toLowerCase();
      return txt.includes('garden club') && txt.includes('the spring') && txt.includes('6 repeated 2-word');
    }, null, { timeout: 15000 });
    updated = true;
  } catch {}
  // Fallback poll on body meta in case meta renders outside output panel
  if (!updated) {
    for (let i = 0; i < 20 && !updated; i++) {
      const b = (await t.page.locator('body').innerText().catch(() => '') || '').replace(/\s+/g, ' ');
      if (b.includes('6 repeated 2-word')) updated = true;
      else await t.page.waitForTimeout(500);
    }
  }
  t.assert(updated, 'second pass with phraseSize=2 updates output to "6 repeated 2-word"');
  if (updated) {
    const second = await extractMap();
    t.note(`rows2/map2: ${JSON.stringify(second.map)}`);
    t.assert(second.map['the spring'] === '4', `n=2 the spring = 4 (got ${second.map['the spring']})`);
    t.assert(second.map['spring cleanup'] === '4', `n=2 spring cleanup = 4 (got ${second.map['spring cleanup']})`);
    t.assert(second.map['garden club'] === '3', `n=2 garden club = 3 (got ${second.map['garden club']})`);
    t.assert(Object.keys(second.map).length === 6, `n=2 exactly 6 repeated phrases (got keys=${Object.keys(second.map).join(' | ')})`);
    t.assert(!('the spring cleanup' in second.map), 'n=2 output no longer lists 3-word phrase as a key');
    const err2 = await t.errorText();
    t.assert(!err2, `no tool error on second pass${err2 ? `: ${err2}` : ''}`);
  }
}
