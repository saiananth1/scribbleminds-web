export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.assert(/HTTP Headers Reference/i.test(h), `heading mentions HTTP Headers Reference: ${h.trim()}`);
  t.note(`heading: ${h.trim()}`);

  const taCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(taCount >= 1, 'search textarea (name=input) present');

  const btnCount = await t.page.getByRole('button', { name: /HTTP Headers Reference/i }).count();
  t.assert(btnCount >= 1, 'HTTP Headers Reference primary button present');

  const bodyPre = await t.page.locator('body').innerText();
  t.assert(bodyPre.length > 50, 'page body has descriptive content / controls');
  t.note(`body contains reference description: ${/What every common request and response header does/i.test(bodyPre)}`);

  // PRIMARY real use case (custom, not Try sample):
  // Developer debugging API caching searches for "cache" and expects only Cache-Control.
  const customQuery = 'cache';
  await t.fill('input', customQuery);
  const filledVal = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filledVal === customQuery, `input field value matches custom query "cache": ${filledVal}`);

  try {
    await t.clickButton(/HTTP Headers Reference/i);
    t.note('clicked primary HTTP Headers Reference button');
  } catch (e) {
    t.note(`primary click failed, relying on live run: ${String(e).slice(0, 200)}`);
  }

  // Poll until output reflects OUR custom "cache" input (avoid placeholder/default false-positive).
  let output = '';
  let meta = '';
  const started = Date.now();
  while (Date.now() - started < 15000) {
    output = await t.outputText();
    meta = await t.page.evaluate(() => (document.querySelector('[data-wb-meta]')?.textContent || '').trim()).catch(() => '');
    if (/Cache-Control/i.test(output) && /max-age=3600/i.test(output)) break;
    const errEarly = await t.errorText();
    if (errEarly) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`cache output after poll (${Date.now() - started}ms): ${output.slice(0, 600)}`);
  t.note(`meta: ${meta}`);

  const err = await t.errorText();
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);
  t.assert(output.length > 0, 'output is non-empty for cache query');
  t.assert(!/Enter input or click Try sample/i.test(output), 'output is not placeholder text');
  t.assert(/Cache-Control/i.test(output), 'output contains Cache-Control for cache query');
  t.assert(/Directives such as no-cache, max-age=3600/i.test(output), 'output contains Cache-Control purpose "Directives such as no-cache, max-age=3600"');
  t.assert(!/Authorization/i.test(output), 'output filtered out Authorization header for cache query');
  t.assert(!/User-Agent/i.test(output), 'output filtered out User-Agent header for cache query');
  t.assert(!/\bCookie\b/i.test(output), 'output filtered out Cookie header for cache query');

  const bodyAfter = await t.page.locator('body').innerText();
  t.assert(/1 header\(s\)/i.test(meta) || /1 header\(s\)/i.test(bodyAfter), `meta/body shows "1 header(s)" for cache filter (meta=${meta})`);

  // Verify table shape if rendered as table rows.
  const rows = await t.page.evaluate(() =>
    [...document.querySelectorAll('[data-wb-output] table tr')].map((tr) =>
      [...tr.querySelectorAll('th,td')].map((c) => (c.textContent || '').trim())
    )
  ).catch(() => []);
  t.note(`table rows: ${JSON.stringify(rows).slice(0, 600)}`);
  if (rows.length > 0) {
    t.assert(rows.some((r) => r.join(' ').includes('Cache-Control')), 'table contains Cache-Control row');
    // header row + 1 data row expected when filtered to single cache header
    t.assert(rows.length === 2, `table has header + 1 row for single cache match (got ${rows.length})`);
  } else {
    t.note('no table rows in output (text-only rendering); relying on output text assertions');
    t.assert(/Cache-Control/i.test(output), 'text output contains Cache-Control (no table fallback)');
  }

  // Second custom lookup — proves filtering is interactive with a distinct realistic query.
  const secondQuery = 'Authorization';
  await t.fill('input', secondQuery);
  const filled2 = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filled2 === secondQuery, `second input value is Authorization: ${filled2}`);

  try {
    await t.clickButton(/HTTP Headers Reference/i);
  } catch (e) {
    t.note(`second primary click failed: ${String(e).slice(0, 200)}`);
  }

  let output2 = '';
  let meta2 = '';
  const started2 = Date.now();
  while (Date.now() - started2 < 15000) {
    output2 = await t.outputText();
    meta2 = await t.page.evaluate(() => (document.querySelector('[data-wb-meta]')?.textContent || '').trim()).catch(() => '');
    if (/Authorization/i.test(output2) && /Bearer/i.test(output2)) break;
    const errEarly2 = await t.errorText();
    if (errEarly2) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`authorization output after poll (${Date.now() - started2}ms): ${output2.slice(0, 600)}`);
  t.note(`meta2: ${meta2}`);

  const err2 = await t.errorText();
  t.assert(!err2, `no tool error on second lookup${err2 ? `: ${err2}` : ''}`);
  t.assert(/Authorization/i.test(output2), 'second output contains Authorization header');
  t.assert(/Credentials/i.test(output2), 'second output contains Authorization purpose "Credentials"');
  t.assert(/Bearer/i.test(output2), 'second output contains "Bearer" credential detail');
  t.assert(!/Cache-Control/i.test(output2), 'second output no longer shows previous Cache-Control result');
  t.assert(/1 header\(s\)/i.test(meta2) || /1 header\(s\)/i.test(await t.page.locator('body').innerText()), `second meta shows "1 header(s)" (meta=${meta2})`);
}
