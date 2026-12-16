export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.assert(/JavaScript Playground/i.test(h || ''), `heading is JavaScript Playground: ${h}`);

  const taCount = await t.page.locator('textarea').count();
  t.assert(taCount >= 1, `code textarea present count=${taCount}`);

  const buttons = await t.page.getByRole('button').allTextContents().catch(() => []);
  t.note(`buttons: ${buttons.join(' | ')}`);
  t.assert(
    buttons.some((b) => /JavaScript Playground|Run|Try sample/i.test(b || '')),
    'primary run/sample button present',
  );

  const token = 'QA-ORDER-7391';
  const code = [
    `const token = '${token}';`,
    "const prices = [12.5, 7.25, 30.25];",
    'const total = prices.reduce((a, b) => a + b, 0);',
    "console.log(token + ' total=' + total.toFixed(2));",
    "console.log(token + ' count=' + prices.length);",
    "const label = 'maya-patel'.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');",
    "console.log(token + ' customer=' + label);",
    'return { total, label, count: prices.length };',
  ].join('\n');

  // Custom realistic input (not just Try sample)
  try {
    await t.fill('input', code);
  } catch (e) {
    t.note(`fill by name failed, using first textarea: ${String(e).slice(0, 200)}`);
  }
  // Ensure first textarea holds our code regardless of field naming
  await t.fillFirstTextarea(code);
  const val = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(val.includes(token), 'custom code entered in textarea');
  t.assert(val.includes('12.5') && val.includes('maya-patel'), 'custom prices/customer present in editor');

  // Run the way a customer would: primary action button
  let clicked = false;
  try {
    await t.clickButton('JavaScript Playground');
    clicked = true;
    t.note('clicked primary button: JavaScript Playground');
  } catch (e) {
    t.note(`primary button click failed (${String(e).slice(0, 200)}), trying Run`);
  }
  if (!clicked) {
    try {
      await t.clickButton(/Run/i);
      clicked = true;
      t.note('clicked primary button: Run');
    } catch (e) {
      t.note(`Run button click failed: ${String(e).slice(0, 200)}`);
    }
  }
  t.assert(clicked, 'primary action button clicked');

  // Poll until output reflects OUR custom input (avoid placeholder false-positive)
  let out = '';
  let err = '';
  for (let i = 0; i < 40; i++) {
    out = await t.outputText();
    err = await t.errorText();
    if (out.includes(token) && out.includes('total=50.00')) break;
    if (err && i > 4) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output: ${(out || '').slice(0, 800)}`);
  t.note(`errorText: ${err}`);

  t.assert(out.includes(token), `output contains custom token ${token}`);
  t.assert(out.includes('total=50.00'), 'output total correctly computed 50.00 from 12.5+7.25+30.25');
  t.assert(out.includes('count=3'), 'output count=3 for three prices');
  t.assert(out.includes('customer=Maya Patel'), 'output customer name transformed maya-patel -> Maya Patel');
  t.assert(out.includes('=>'), 'output shows returned value (=> ...)');
  t.assert(!err, `no tool error banner (got: ${err || 'none'})`);

  const settled = await t.waitSettled(5000).catch(() => ({ kind: 'unknown' }));
  t.note(`waitSettled after custom poll: ${settled.kind}`);
  // Final semantic re-check after settling
  const finalOut = (await t.outputText()) || out;
  t.assert(finalOut.includes('total=50.00'), 'settled output still contains total=50.00');
}
