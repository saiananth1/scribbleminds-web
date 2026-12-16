export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/ROAS Calculator/i.test(h || ''), `heading is ROAS Calculator: ${h}`);

  const revCount = await t.page.locator('input[name="revenue"]').count();
  const spendCount = await t.page.locator('input[name="spend"]').count();
  t.assert(revCount === 1, `revenue field present count=${revCount}`);
  t.assert(spendCount === 1, `spend field present count=${spendCount}`);

  const bodyBefore = await t.page.locator('body').innerText();
  t.note(`body contains Attributed revenue: ${/Attributed revenue/i.test(bodyBefore)}; Ad spend: ${/Ad spend/i.test(bodyBefore)}`);
  t.assert(/Attributed revenue/i.test(bodyBefore), 'Attributed revenue label visible');
  t.assert(/Ad spend/i.test(bodyBefore), 'Ad spend label visible');

  // Primary realistic customer case: $24,500 revenue on $7,000 spend => 3.50x, 350%, net 17,500.00
  await t.fill('revenue', '24500');
  await t.fill('spend', '7000');
  const revVal = await t.page.locator('input[name="revenue"]').inputValue();
  const spendVal = await t.page.locator('input[name="spend"]').inputValue();
  t.note(`filled revenue=${revVal} spend=${spendVal}`);
  t.assert(revVal === '24500' && spendVal === '7000', 'custom values entered in fields');

  await t.clickButton(/Calculate ROAS/i);
  const settled = await t.waitSettled(15000);
  t.note(`settled kind=${settled.kind} err=${settled.error || ''}`);
  await t.page.waitForTimeout(800);

  let out = '';
  try { out = await t.outputText(); } catch {}
  let body = '';
  try { body = await t.page.locator('body').innerText(); } catch {}
  const combined = `${out}\n${body}`;
  t.note(`outputText snippet: ${(out || '').slice(0, 800)}`);
  t.note(`body snippet after calc: ${body.slice(body.indexOf('ROAS'), body.indexOf('ROAS') + 800)}`);

  t.assert(!settled.error, `no tool error after Calculate ROAS (err=${settled.error || ''})`);
  t.assert(/3\.50/.test(combined), 'output contains ROAS 3.50x for 24500/7000');
  t.assert(/350\s*%/.test(combined), 'output contains 350% for 24500/7000');
  t.assert(/17,500\.00/.test(combined), 'output contains Net Over Ad Spend 17,500.00');
  t.assert(/24,500\.00/.test(combined), 'output shows Ad Revenue 24,500.00');
  t.assert(/7,000\.00/.test(combined), 'output shows Ad Spend 7,000.00');

  // Second independent check to prove it is live calculation, not sample defaults
  await t.fill('revenue', '9000');
  await t.fill('spend', '4500');
  await t.clickButton(/Calculate ROAS/i);
  await t.waitSettled(10000);
  await t.page.waitForTimeout(800);
  let out2 = '';
  try { out2 = await t.outputText(); } catch {}
  let body2 = '';
  try { body2 = await t.page.locator('body').innerText(); } catch {}
  const combined2 = `${out2}\n${body2}`;
  t.note(`second output snippet: ${(out2 || '').slice(0, 800)}`);
  t.assert(/2\.00/.test(combined2), 'second calc 9000/4500 contains ROAS 2.00x');
  t.assert(/200\s*%/.test(combined2), 'second calc contains 200%');
  t.assert(/4,500\.00/.test(combined2), 'second calc contains Net 4,500.00');
}
