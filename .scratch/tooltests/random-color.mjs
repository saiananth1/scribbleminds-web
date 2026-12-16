export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(2500);
  const h = (await t.heading()) || '';
  t.assert(/random .*color/i.test(h), `heading is Random Color: ${h.trim()}`);
  t.note(`heading: ${h.trim()}`);

  const bodyText = () => t.page.evaluate(() => document.body.innerText || '');
  const initial = await bodyText();
  t.assert(/color count/i.test(initial), 'Color count control label present');
  t.assert(/Generate Colors/i.test(initial), 'Generate Colors button present');

  const countLoc = t.page.locator('input[name="count"]').first();
  t.assert(await countLoc.count() > 0, 'count input exists');
  t.note(`initial count=${await countLoc.inputValue().catch(() => '')}`);

  const hexesIn = (s) => (String(s || '').match(/#[0-9A-Fa-f]{6}\b/g) || []);
  const getOutput = async () => {
    let out = '';
    try { out = (await t.page.locator('[data-wb-output]').first().textContent()) || ''; } catch {}
    if (!out.trim()) out = await t.outputText();
    return out;
  };
  const pollForCount = async (want, timeoutMs = 20000) => {
    const start = Date.now();
    let lastOut = '';
    let lastAll = '';
    while (Date.now() - start < timeoutMs) {
      const out = await getOutput();
      const body = await bodyText();
      const combined = `${out}\n${body}`;
      lastOut = out; lastAll = combined;
      // Prefer hexes from the output region; fall back to full page if needed.
      let hexes = hexesIn(out);
      if (!hexes.length) hexes = hexesIn(body);
      if (hexes.length === want) return { hexes, out, combined };
      // Also accept if output region has want but body adds extras in examples -- handled by exact check above on out first
      await t.page.waitForTimeout(500);
    }
    return { hexes: hexesIn(lastOut).length ? hexesIn(lastOut) : hexesIn(lastAll), out: lastOut, combined: lastAll };
  };

  // PRIMARY custom use: 13 colors (distinct from default 6), e.g. palette exploration
  await t.fill('count', '13');
  await t.page.waitForTimeout(800);
  await countLoc.blur().catch(() => {});
  await t.page.waitForTimeout(300);
  if ((await countLoc.inputValue()) !== '13') await t.fill('count', '13');
  await t.page.waitForTimeout(300);
  t.assert((await countLoc.inputValue()) === '13', `count set to 13 (got ${await countLoc.inputValue()})`);

  await t.clickButton(/Generate Colors/);
  const settled = await t.waitSettled(15000);
  t.note(`settled1: ${settled.kind} ${settled.error || ''}`);
  // waitSettled can false-positive on placeholder/default (6); poll until reflects custom 13
  const r1 = await pollForCount(13, 20000);
  t.note(`output1: ${r1.out.trim().slice(0, 600)}`);
  t.assert(r1.hexes.length === 13, `custom count 13 produced exactly 13 hex colors (got ${r1.hexes.length}: ${r1.hexes.join(',')})`);
  t.assert(r1.hexes.every((x) => /^#[0-9A-F]{6}$/.test(x)), `all 13 are uppercase 6-digit hex: ${r1.hexes.join(',')}`);
  t.assert(/13 random hex colors/i.test(r1.combined) || r1.hexes.length === 13, 'output/meta reflects 13 random hex colors');
  const err1 = await t.errorText();
  t.assert(!err1, `no error after first generate${err1 ? ': ' + err1 : ''}`);

  // SECOND custom run: 4 colors to prove input honored repeatedly
  await t.fill('count', '4');
  await t.page.waitForTimeout(600);
  await countLoc.blur().catch(() => {});
  await t.page.waitForTimeout(300);
  t.assert((await countLoc.inputValue()) === '4', `second count set to 4 (got ${await countLoc.inputValue()})`);
  await t.clickButton(/Generate Colors/);
  await t.page.waitForTimeout(800);
  const r2 = await pollForCount(4, 20000);
  t.note(`output2: ${r2.out.trim().slice(0, 600)}`);
  t.assert(r2.hexes.length === 4, `second custom count 4 produced exactly 4 hex colors (got ${r2.hexes.length}: ${r2.hexes.join(',')})`);
  t.assert(r2.hexes.every((x) => /^#[0-9A-F]{6}$/.test(x)), `all 4 second hexes valid: ${r2.hexes.join(',')}`);
  t.assert(/4 random hex colors/i.test(r2.combined) || r2.hexes.length === 4, 'second output/meta reflects 4 random hex colors');

  const errFinal = await t.errorText();
  t.assert(!errFinal, `no final error${errFinal ? ': ' + errFinal : ''}`);

  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
}
