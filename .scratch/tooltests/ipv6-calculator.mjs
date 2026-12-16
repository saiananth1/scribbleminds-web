export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/IPv6 Calculator/i.test(heading), `heading is IPv6 Calculator: ${heading}`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body snippet: ${bodyText.slice(0, 600).replace(/\n+/g, ' | ')}`);
  t.assert(/IPv6/i.test(bodyText), 'body mentions IPv6');

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, `input textarea present (count=${textareaCount})`);

  const buttonCount = await t.page.getByRole('button', { name: /IPv6 Calculator/i }).count();
  t.note(`IPv6 Calculator button count=${buttonCount}`);
  t.assert(buttonCount > 0, 'IPv6 Calculator primary action button present');

  // PRIMARY real use case (custom, NOT Try sample):
  // Expanded documentation-range address with /48 prefix.
  // 2001:0db8:0000:0000:0000:ff00:0042:8329/48
  // Expected per RFC 5952-style compression in the tool code:
  //  - Expanded:    2001:0db8:0000:0000:0000:ff00:0042:8329
  //  - Compressed:  2001:db8::ff00:42:8329
  //  - Network /48: 2001:db8:0:0:0:0:0:0/48  (first 3 groups kept)
  //  - Host bits:   80
  //  - Total:       2^80 = 1208925819614629174706176
  const primaryInput = '2001:0db8:0000:0000:0000:ff00:0042:8329/48';
  const expectedExpanded = '2001:0db8:0000:0000:0000:ff00:0042:8329';
  const expectedCompressed = '2001:db8::ff00:42:8329';
  const expectedNetwork = '2001:db8:0:0:0:0:0:0/48';
  const expectedTotal = '1208925819614629174706176'; // 2^80
  t.note(`primary input=${primaryInput} expectedExpanded=${expectedExpanded} expectedCompressed=${expectedCompressed} expectedNetwork=${expectedNetwork} expectedTotal=${expectedTotal}`);

  await t.fill('input', primaryInput);

  const inputVal = await t.page.evaluate(() => {
    const el = document.querySelector('textarea[name="input"]');
    return el ? el.value : '';
  }).catch(() => '');
  t.note(`input value after fill: ${inputVal}`);
  t.assert(inputVal === primaryInput, `input set to ${primaryInput} (got ${inputVal})`);

  let clicked = false;
  try {
    await t.clickButton(/IPv6 Calculator/i);
    clicked = true;
  } catch (e) {
    t.note(`clickButton IPv6 Calculator failed: ${String(e.message || e).slice(0, 200)}`);
  }
  t.assert(clicked, 'clicked IPv6 Calculator primary button');

  // Poll until output reflects OUR custom input (waitSettled can false-positive on placeholder)
  let output = '';
  let meta = '';
  for (let i = 0; i < 50; i++) {
    await t.page.waitForTimeout(300);
    output = (await t.outputText().catch(() => '')) || '';
    if (!output) {
      output = ((await t.page.locator('[data-wb-output]').textContent().catch(() => '')) || '').trim();
    }
    meta = await t.page.evaluate(() => {
      const m = document.querySelector('[data-wb-meta]');
      return m ? (m.textContent || '').trim() : '';
    }).catch(() => '');
    const hay = `${output}\n${meta}`;
    if (hay.includes(expectedExpanded) && hay.includes(expectedCompressed)) break;
    const errNow = await t.errorText().catch(() => '');
    if (errNow && i > 5) { t.note(`error during poll: ${errNow}`); break; }
  }
  t.note(`meta: ${meta}`);
  t.note(`output: ${output.slice(0, 800)}`);

  const err = await t.errorText().catch(() => '');
  t.note(`errorText: ${err}`);
  const combined = `${output}\n${meta}`;
  // Also consider full body for table rows if output panel splits rows differently
  const fullText = await t.page.locator('body').innerText().catch(() => '');
  const haystack = `${combined}\n${fullText}`;

  t.assert(output.length > 0, 'output panel produced text');
  t.assert(!/Enter input or click Try sample/i.test(output), 'placeholder replaced by real result');
  t.assert(combined.includes(expectedExpanded) || haystack.includes(expectedExpanded), `output contains correctly expanded address ${expectedExpanded}`);
  t.assert(combined.includes(expectedCompressed) || haystack.includes(expectedCompressed), `output contains correctly compressed address ${expectedCompressed}`);
  t.assert(haystack.includes(expectedNetwork), `output contains correct network address ${expectedNetwork}`);
  t.assert(haystack.includes('/48'), 'output shows prefix length /48');
  t.assert(haystack.includes(expectedTotal), `output contains correct total addresses 2^80=${expectedTotal}`);
  t.assert(/Expanded/i.test(haystack), 'output has Expanded row');
  t.assert(/Compressed/i.test(haystack), 'output has Compressed row');
  t.assert(/Network address/i.test(haystack), 'output has Network address row');
  t.assert(/Host bits/i.test(haystack), 'output has Host bits row');
  t.assert(haystack.includes('80'), 'output shows host bits 80 (or contains 80)');
  t.assert(!err, `no tool error shown (${err || 'none'})`);

  // SECONDARY check: compressed loopback expands correctly (proves expand path, overwrites first result)
  const secondInput = '::1';
  const secondExpanded = '0000:0000:0000:0000:0000:0000:0000:0001';
  t.note(`secondary input=${secondInput} expectedExpanded=${secondExpanded}`);
  await t.fill('input', secondInput);
  try { await t.clickButton(/IPv6 Calculator/i); } catch (e) { t.note(`second click failed: ${String(e.message || e).slice(0, 200)}`); }

  let output2 = '';
  let meta2 = '';
  for (let i = 0; i < 50; i++) {
    await t.page.waitForTimeout(300);
    output2 = (await t.outputText().catch(() => '')) || '';
    if (!output2) {
      output2 = ((await t.page.locator('[data-wb-output]').textContent().catch(() => '')) || '').trim();
    }
    meta2 = await t.page.evaluate(() => {
      const m = document.querySelector('[data-wb-meta]');
      return m ? (m.textContent || '').trim() : '';
    }).catch(() => '');
    if (`${output2}\n${meta2}`.includes(secondExpanded)) break;
  }
  t.note(`second meta: ${meta2}`);
  t.note(`second output: ${output2.slice(0, 800)}`);
  const err2 = await t.errorText().catch(() => '');
  const full2 = await t.page.locator('body').innerText().catch(() => '');
  const combined2 = `${output2}\n${meta2}\n${full2}`;
  t.assert(combined2.includes(secondExpanded), `second run expands ::1 to ${secondExpanded}`);
  t.assert(/::1/.test(combined2), 'second run compressed form ::1 present');
  t.assert(!err2, `no error on second run (${err2 || 'none'})`);

  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  if (dl.length) t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty if present');
}
