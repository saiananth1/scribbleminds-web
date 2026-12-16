export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(2500);
  const h = (await t.heading()) || '';
  t.note(`heading: ${h.trim()}`);
  t.assert(/mock json generator/i.test(h), `heading is Mock JSON Generator (got: ${h.trim()})`);

  const bodyText = () => t.page.evaluate(() => document.body.innerText || '');
  const initialBody = await bodyText();
  t.assert(/Count/.test(initialBody), 'Count control label present');
  t.assert(/Mock JSON Generator/.test(initialBody), 'primary action / title text present');

  const countLoc = t.page.locator('input[name="count"]').first();
  t.assert(await countLoc.count() >= 1, 'count input exists');
  const btnCount = await t.page.getByRole('button', { name: /Mock JSON Generator/i }).count();
  t.assert(btnCount >= 1, `Mock JSON Generator button present count=${btnCount}`);
  const initialVal = await countLoc.inputValue().catch(() => '');
  t.note(`initial count=${initialVal}`);
  t.assert(initialVal === '5', `default count is 5 (got ${initialVal})`);

  const getOutput = async () => {
    let out = '';
    try { out = (await t.page.locator('[data-wb-output]').first().textContent()) || ''; } catch {}
    if (!out.trim()) out = await t.outputText().catch(() => '');
    return out || '';
  };

  const parseArray = (s) => {
    if (!s) return null;
    const a = s.indexOf('[');
    const b = s.lastIndexOf(']');
    if (a < 0 || b <= a) return null;
    try { const v = JSON.parse(s.slice(a, b + 1)); return Array.isArray(v) ? v : null; } catch { return null; }
  };

  const pollForCount = async (want, timeoutMs = 15000) => {
    const started = Date.now();
    let last = null;
    while (Date.now() - started < timeoutMs) {
      const out = await getOutput();
      const arr = parseArray(out) || parseArray(await bodyText());
      last = arr;
      if (arr && arr.length === want) return arr;
      await t.page.waitForTimeout(500);
    }
    return last;
  };

  // PRIMARY custom use case: generate 7 records (distinct from default 5)
  // e.g. seeding a dev staging API with 7 test users.
  await t.fill('count', '7');
  await t.page.waitForTimeout(500);
  await countLoc.blur().catch(() => {});
  await t.page.waitForTimeout(300);
  let v7 = await countLoc.inputValue().catch(() => '');
  if (v7 !== '7') { await t.fill('count', '7'); await t.page.waitForTimeout(300); v7 = await countLoc.inputValue().catch(() => ''); }
  t.assert(v7 === '7', `count set to 7 before run (got ${v7})`);

  await t.clickButton(/Mock JSON Generator/i);
  // Poll until output reflects OUR custom input (7), not placeholder/default 5
  await t.page.waitForFunction(
    () => (document.querySelector('[data-wb-output]')?.textContent || '').includes('user7@example.com'),
    null,
    { timeout: 15000 }
  ).catch(() => {});
  const settled = await t.waitSettled(15000).catch(() => ({ kind: 'unknown' }));
  t.note(`settled1 kind=${settled.kind} error=${settled.error || ''}`);
  const arr1 = await pollForCount(7, 15000);
  const out1 = await getOutput();
  const combined1 = `${out1}\n${await bodyText()}`;
  t.note(`output1 snippet: ${(out1 || '').trim().slice(0, 600)}`);
  t.assert(!settled.error, `no tool error after Generate (error=${settled.error || 'none'})`);
  t.assert(arr1 !== null, 'first output contains a parseable JSON array');
  t.assert(Array.isArray(arr1) && arr1.length === 7, `generated exactly 7 records for count=7 (got ${arr1 ? arr1.length : 'null'})`);
  if (arr1 && arr1.length === 7) {
    t.assert(arr1.map(r => r.id).join(',') === '1,2,3,4,5,6,7', `ids are 1..7 (got ${arr1.map(r => r.id).join(',')})`);
    t.assert(arr1.map(r => r.name).join('|') === 'User 1|User 2|User 3|User 4|User 5|User 6|User 7', `names are User 1..User 7 (got ${arr1.map(r => r.name).join('|')})`);
    t.assert(arr1[6].email === 'user7@example.com', `last email is user7@example.com (got ${arr1[6].email})`);
    t.assert(arr1[0].email === 'user1@example.com', `first email is user1@example.com (got ${arr1[0].email})`);
    t.assert(arr1.every(r => typeof r.active === 'boolean' && typeof r.score === 'number' && /^\d{4}-\d{2}-\d{2}$/.test(r.created_at)), 'every record has boolean active, numeric score, YYYY-MM-DD created_at');
    const act = arr1.map(r => r.active);
    t.assert(act.join(',') === 'true,true,false,true,true,false,true', `active pattern i%3!==2 (got ${act.join(',')})`);
    const scores = arr1.map(r => r.score);
    // deterministic per source: 50 + ((i*37)%50) for i=0..6
    t.assert(scores.join(',') === '50,87,74,61,98,85,72', `scores match deterministic formula (got ${scores.join(',')})`);
    // created_at descends by 1 day each record
    const days = arr1.map(r => Date.parse(r.created_at + 'T00:00:00Z'));
    const diffsOk = days.every((d, i) => i === 0 || (days[i - 1] - d) === 86400000);
    t.assert(diffsOk, `created_at descends by exactly 1 day per record (got ${arr1.map(r => r.created_at).join(',')})`);
  }
  t.assert((out1 || '').includes('"User 7"') || combined1.includes('user7@example.com'), 'raw output contains User 7 / user7@example.com');
  t.assert(/Generated 7/.test(combined1) || (arr1 && arr1.length === 7), 'meta reports Generated 7 or parsed length is 7');
  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no error text visible after first run (err=${err1 || 'none'})`);

  // SECOND custom run: 3 records — proves count is honored repeatedly, not default/placeholder
  await t.fill('count', '3');
  await t.page.waitForTimeout(500);
  await countLoc.blur().catch(() => {});
  await t.page.waitForTimeout(300);
  t.assert((await countLoc.inputValue().catch(() => '')) === '3', `count set to 3 for second run (got ${await countLoc.inputValue().catch(() => '')})`);
  await t.clickButton(/Mock JSON Generator/i);
  const arr2 = await pollForCount(3, 15000);
  const out2 = await getOutput();
  t.note(`output2 snippet: ${(out2 || '').trim().slice(0, 400)}`);
  t.assert(Array.isArray(arr2) && arr2.length === 3, `second run generated exactly 3 records for count=3 (got ${arr2 ? arr2.length : 'null'})`);
  if (arr2 && arr2.length === 3) {
    t.assert(arr2.map(r => r.id).join(',') === '1,2,3', `second run ids 1,2,3 (got ${arr2.map(r => r.id).join(',')})`);
    t.assert(arr2[2].email === 'user3@example.com' && arr2[2].name === 'User 3', `second run last is User 3/user3@example.com (got ${arr2[2].name}/${arr2[2].email})`);
    t.assert(!arr2.some(r => r.id === 7), 'second run does not contain stale record 7');
  }
  const errFinal = await t.errorText().catch(() => '');
  t.assert(!errFinal, `no final error (err=${errFinal || 'none'})`);

  // Download is optional for this text/JSON tool; if offered, verify it.
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  t.note(`clickDownloadLink=${dlClicked}`);
  const saved = await t.saveDownloads().catch(() => []);
  t.note(`downloads=${JSON.stringify(saved)}`);
  if (saved.length) {
    t.assert(saved.every(d => d.bytes > 0), `any downloads non-empty (${JSON.stringify(saved)})`);
  } else {
    t.note('no download captured - JSON text output is the result');
  }
}
