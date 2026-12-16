export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/IP Range to CIDR/i.test(heading), `heading is IP Range to CIDR: ${heading}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body snippet: ${bodyText.slice(0, 600).replace(/\n+/g, ' | ')}`);
  t.assert(/IP Range to CIDR/i.test(bodyText), 'page/action mentions IP Range to CIDR');

  const startCount = await t.page.locator('input[name="start"], textarea[name="start"]').count();
  const endCount = await t.page.locator('input[name="end"], textarea[name="end"]').count();
  const buttonCount = await t.page.getByRole('button', { name: /IP Range to CIDR/i }).count();
  t.note(`start=${startCount} end=${endCount} button=${buttonCount}`);
  t.assert(startCount > 0, `start IP input present (count=${startCount})`);
  t.assert(endCount > 0, `end IP input present (count=${endCount})`);
  t.assert(buttonCount > 0, `IP Range to CIDR primary button present (count=${buttonCount})`);

  // PRIMARY real use case (custom, not default 203.0.113.1-254, not Try sample):
  // 192.168.1.10 .. 192.168.1.35
  // Independently computed smallest CIDR decomposition:
  //   192.168.1.10/31 (10-11)
  //   192.168.1.12/30 (12-15)
  //   192.168.1.16/28 (16-31)
  //   192.168.1.32/30 (32-35)
  const START = '192.168.1.10';
  const END = '192.168.1.35';
  const EXPECTED = ['192.168.1.10/31', '192.168.1.12/30', '192.168.1.16/28', '192.168.1.32/30'];
  t.note(`custom range ${START}-${END} expected ${EXPECTED.join(', ')}`);

  await t.fill('start', START);
  await t.fill('end', END);

  const startVal = await t.page.evaluate(() => document.querySelector('input[name="start"], textarea[name="start"]')?.value || '').catch(() => '');
  const endVal = await t.page.evaluate(() => document.querySelector('input[name="end"], textarea[name="end"]')?.value || '').catch(() => '');
  t.note(`values after fill: start=${startVal} end=${endVal}`);
  t.assert(startVal === START, `start filled to ${START} (got ${startVal})`);
  t.assert(endVal === END, `end filled to ${END} (got ${endVal})`);

  let clicked = false;
  try { await t.clickButton(/IP Range to CIDR/i); clicked = true; }
  catch (e) { t.note(`clickButton failed: ${String(e.message || e).slice(0, 200)}`); }
  t.assert(clicked, 'clicked IP Range to CIDR primary button');

  // Poll until output reflects OUR custom input (waitSettled alone can false-positive on default output).
  let output = '';
  let meta = '';
  let fullText = '';
  for (let i = 0; i < 50; i++) {
    output = (await t.outputText().catch(() => '')) || '';
    if (!output) output = ((await t.page.locator('[data-wb-output]').textContent().catch(() => '')) || '').trim();
    meta = await t.page.evaluate(() => document.querySelector('[data-wb-meta]')?.textContent?.trim() || '').catch(() => '');
    if (output.includes('192.168.1.10/31') && output.includes('192.168.1.32/30')) break;
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { t.note(`error during poll: ${errNow}`); break; }
    await t.page.waitForTimeout(400);
  }
  fullText = await t.page.locator('body').innerText().catch(() => '');
  t.note(`meta: ${meta}`);
  t.note(`output: ${output.slice(0, 600)}`);

  const haystack = `${output}\n${meta}\n${fullText}`;
  t.assert(output.length > 0, 'output panel produced text');
  t.assert(!/Enter input or click Try sample/i.test(output), 'placeholder replaced by real result');
  for (const exp of EXPECTED) {
    t.assert(output.includes(exp) || haystack.includes(exp), `output contains expected CIDR ${exp}`);
  }
  t.assert(output.includes(EXPECTED[0]), `output starts/contain first block ${EXPECTED[0]}`);
  // Meta says 4 blocks cover range (may live in output region or meta/body)
  t.assert(/4 CIDR block/i.test(haystack), 'meta/body says 4 CIDR blocks cover the range');
  t.assert(!output.includes('203.0.113.'), 'output is not stale default 203.0.113.x range');

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown (${err || 'none'})`);

  // Second custom check: aligned /24 range should collapse to a single CIDR.
  const START2 = '10.20.0.0';
  const END2 = '10.20.0.255';
  const EXPECTED2 = '10.20.0.0/24';
  t.note(`second range ${START2}-${END2} expected ${EXPECTED2}`);
  let clicked2 = false;
  try {
    await t.fill('start', START2);
    await t.fill('end', END2);
    await t.clickButton(/IP Range to CIDR/i);
    clicked2 = true;
  } catch (e) { t.note(`second run failed: ${String(e.message || e).slice(0, 200)}`); }
  t.assert(clicked2, 'second run: filled and clicked primary button');

  let output2 = '';
  for (let i = 0; i < 50; i++) {
    output2 = (await t.outputText().catch(() => '')) || '';
    if (!output2) output2 = ((await t.page.locator('[data-wb-output]').textContent().catch(() => '')) || '').trim();
    if (output2.includes(EXPECTED2)) break;
    const errNow = await t.errorText().catch(() => '');
    if (errNow) { t.note(`error during second poll: ${errNow}`); break; }
    await t.page.waitForTimeout(400);
  }
  t.note(`output2: ${output2.slice(0, 400)}`);
  t.assert(output2.includes(EXPECTED2), `second output contains ${EXPECTED2}`);
  // Single block: output should not still contain the first run's blocks
  t.assert(!output2.includes('192.168.1.10/31'), 'second output replaced first run (not stale)');

  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no final error shown (${err2 || 'none'})`);

  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  if (dl.length) t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty if present');
}
