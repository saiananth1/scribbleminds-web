export default async function run(t) {
  await t.goto();
  // wait for client hydration so filled values are picked up by the workbench handler
  // (filling/clicking in the first ~600ms can race hydration and use defaults)
  await t.page.waitForTimeout(2500);
  const h = (await t.heading()) || '';
  t.assert(/dice roller/i.test(h), `heading is Dice Roller: ${h.trim()}`);
  t.note(`heading: ${h.trim()}`);

  const bodyText = () => t.page.evaluate(() => document.body.innerText || '');
  const initial = await bodyText();
  t.assert(/Number of dice/i.test(initial), 'Number of dice control label present');
  t.assert(/Sides per die/i.test(initial), 'Sides per die control label present');
  t.assert(/Roll Dice/i.test(initial), 'Roll Dice button present');

  const countLoc = t.page.locator('input[name="count"]').first();
  const sidesLoc = t.page.locator('input[name="sides"]').first();
  t.assert(await countLoc.count() > 0, 'count input exists');
  t.assert(await sidesLoc.count() > 0, 'sides input exists');
  t.note(`initial count=${await countLoc.inputValue().catch(()=>'')} sides=${await sidesLoc.inputValue().catch(()=>'')}`);

  // PRIMARY custom use case: 3d20 (e.g. D&D-style roll), distinct from defaults 2d6
  await t.fill('count', '3');
  await t.fill('sides', '20');
  await t.page.waitForTimeout(800);
  // blur to commit, then re-verify values stuck just before clicking
  await sidesLoc.blur().catch(() => {});
  await t.page.waitForTimeout(300);
  if ((await countLoc.inputValue()) !== '3') await t.fill('count', '3');
  if ((await sidesLoc.inputValue()) !== '20') await t.fill('sides', '20');
  await t.page.waitForTimeout(300);
  t.assert((await countLoc.inputValue()) === '3', `count set to 3 (got ${await countLoc.inputValue()})`);
  t.assert((await sidesLoc.inputValue()) === '20', `sides set to 20 (got ${await sidesLoc.inputValue()})`);

  await t.clickButton(/Roll Dice/);
  const settled = await t.waitSettled(15000);
  t.note(`settled1: ${settled.kind} ${settled.error || ''}`);
  t.assert(settled.kind === 'output', `first roll produced output (kind=${settled.kind})`);
  const err1 = await t.errorText();
  t.assert(!err1, `no error after first roll${err1 ? ': ' + err1 : ''}`);

  // get full visible output region + page text fallback
  let out1 = '';
  try { out1 = (await t.page.locator('[data-wb-output]').first().textContent()) || ''; } catch {}
  if (!out1.trim()) out1 = await t.outputText();
  const page1 = await bodyText();
  const combined1 = `${out1}\n${page1}`;
  t.note(`output1: ${out1.trim().slice(0, 500)}`);
  t.assert(/Rolls:/i.test(combined1), 'output contains Rolls:');

  const parseRolls = (s) => {
    const m = s.match(/Rolls:\s*([0-9,\s]+)/i);
    if (!m) return null;
    return m[1].split(',').map((x) => parseInt(x.trim(), 10)).filter((n) => !Number.isNaN(n));
  };
  const parseTotal = (s) => {
    const m = s.match(/Total:\s*(\d+)/i) || s.match(/Sum\s*=\s*(\d+)/i);
    return m ? parseInt(m[1], 10) : null;
  };

  let rolls1 = parseRolls(combined1);
  let total1 = parseTotal(combined1);
  // Fallback: if wb-output text did not include Rolls line verbatim, rely on page text already combined
  t.assert(Array.isArray(rolls1) && rolls1.length === 3, `3d20 produced exactly 3 rolls (parsed=${JSON.stringify(rolls1)})`);
  if (rolls1) {
    t.assert(rolls1.every((n) => n >= 1 && n <= 20), `all rolls in 1..20 range: ${rolls1.join(',')}`);
  }
  t.assert(total1 !== null, `total/sum present (parsed=${total1})`);
  if (rolls1 && total1 !== null) {
    const sum1 = rolls1.reduce((a, b) => a + b, 0);
    t.assert(sum1 === total1, `sum of rolls (${sum1}) equals reported Total (${total1})`);
  }
  t.assert(/3d20/.test(combined1) || (rolls1 && rolls1.length === 3), 'output reflects custom 3d20 (meta 3d20 or 3 rolls)');

  // Second custom roll: 5d6 to prove inputs are honored repeatedly
  await t.fill('count', '5');
  await t.fill('sides', '6');
  await t.page.waitForTimeout(600);
  await sidesLoc.blur().catch(() => {});
  await t.page.waitForTimeout(300);
  t.assert((await countLoc.inputValue()) === '5', 'second roll count=5');
  t.assert((await sidesLoc.inputValue()) === '6', 'second roll sides=6');
  await t.clickButton(/Roll Dice/);
  await t.page.waitForTimeout(1200);
  // wait for output change / settled
  const settled2 = await t.waitSettled(15000);
  t.note(`settled2: ${settled2.kind}`);
  // waitSettled may return immediately on existing output; give a tick and re-read
  await t.page.waitForTimeout(600);
  let out2 = '';
  try { out2 = (await t.page.locator('[data-wb-output]').first().textContent()) || ''; } catch {}
  if (!out2.trim()) out2 = await t.outputText();
  const combined2 = `${out2}\n${await bodyText()}`;
  t.note(`output2: ${out2.trim().slice(0, 500)}`);
  const rolls2 = parseRolls(combined2);
  const total2 = parseTotal(combined2);
  t.assert(Array.isArray(rolls2) && rolls2.length === 5, `5d6 produced exactly 5 rolls (parsed=${JSON.stringify(rolls2)})`);
  if (rolls2) {
    t.assert(rolls2.every((n) => n >= 1 && n <= 6), `all second rolls in 1..6: ${rolls2.join(',')}`);
  }
  if (rolls2 && total2 !== null) {
    t.assert(rolls2.reduce((a, b) => a + b, 0) === total2, `second sum matches Total (${total2}, rolls=${rolls2.join(',')})`);
  } else {
    t.assert(false, `second total present (parsed=${total2})`);
  }
  t.assert(/5d6/.test(combined2) || (rolls2 && rolls2.length === 5), 'second output reflects 5d6');

  const errFinal = await t.errorText();
  t.assert(!errFinal, `no final error${errFinal ? ': ' + errFinal : ''}`);

  // downloads not expected for this text tool; note only
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
}
