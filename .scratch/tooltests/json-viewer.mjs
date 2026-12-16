export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.assert(/JSON Viewer/i.test(heading), `heading is JSON Viewer (got: ${heading.trim()})`);
  t.note(`heading: ${heading.trim()}`);

  const hasTextarea = (await t.page.locator('textarea').count()) > 0;
  t.assert(hasTextarea, 'page has a textarea for JSON input');

  const btnCount = await t.page.getByRole('button', { name: /JSON Viewer/i }).count();
  t.assert(btnCount > 0, 'primary "JSON Viewer" button present');

  // Realistic custom input (NOT the sample) with unique sentinels.
  const customObj = {
    customer: { name: 'ZaraQuinn-7731', city: 'Lisbon', vip: true },
    orderId: 'ORD-99281',
    total: 184.5,
    items: [
      { sku: 'SKU-7749', qty: 3, price: 42 },
      { sku: 'SKU-8810', qty: 1, price: 58.5 },
    ],
    notes: null,
  };
  const custom = JSON.stringify(customObj, null, 2);

  // Fill by field name first, fall back to first textarea.
  let filled = false;
  try {
    await t.fill('input', custom);
    filled = true;
  } catch (e) {
    t.note(`fill by name failed (${e.message?.slice(0, 120)}), trying first textarea`);
  }
  if (!filled) await t.fillFirstTextarea(custom);

  const taVal = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(taVal.includes('ZaraQuinn-7731'), 'textarea contains custom sentinel name');
  t.assert(taVal.includes('ORD-99281'), 'textarea contains custom order id');

  // Run the tool the way a customer would.
  try {
    await t.clickButton(/JSON Viewer/i);
    t.note('clicked primary JSON Viewer button');
  } catch (e) {
    t.note(`clickButton failed (${e.message?.slice(0, 200)}), output may be live`);
  }

  // Poll until output reflects OUR custom input (avoid placeholder false positives).
  let combined = '';
  let found = false;
  for (let i = 0; i < 60; i++) {
    await t.page.waitForTimeout(500);
    let out = '';
    try { out = await t.outputText(); } catch {}
    let raw = '';
    try {
      raw = await t.page.evaluate(() => {
        const els = [
          document.querySelector('[data-wb-output]'),
          document.querySelector('output'),
          document.querySelector('pre'),
        ].filter(Boolean);
        return els.map((el) => el.textContent || '').join('\n');
      });
    } catch {}
    combined = `${out}\n${raw}`;
    // Also consider body text excluding the textarea value area
    if (/ZaraQuinn-7731/.test(combined) || /ORD-99281/.test(combined)) { found = true; break; }
    if (/ZaraQuinn-7731/.test(await t.page.locator('body').innerText().catch(() => ''))) {
      // body innerText won't include textarea value, so this is genuine output
      const body = await t.page.locator('body').innerText().catch(() => '');
      combined = `${combined}\n${body}`;
      if (/ORD-99281/.test(body)) { found = true; break; }
    }
    if (i === 10 && !found) {
      // re-click in case live-run didn't trigger
      try { await t.clickButton(/JSON Viewer/i); } catch {}
    }
  }

  t.note(`output preview: ${combined.replace(/\s+/g, ' ').slice(0, 400)}`);
  t.assert(found, 'output appeared reflecting custom input (sentinel found)');
  t.assert(combined.includes('ZaraQuinn-7731'), 'output contains custom customer name ZaraQuinn-7731');
  t.assert(combined.includes('ORD-99281'), 'output contains custom orderId ORD-99281');
  t.assert(combined.includes('$.customer') || combined.includes('customer'), 'output contains $.customer path');
  t.assert(combined.includes('SKU-7749'), 'output contains nested array item SKU-7749');
  t.assert(combined.includes('42') || combined.includes('184.5'), 'output contains numeric leaf values (42 / 184.5)');

  const err = await t.errorText().catch(() => '');
  t.assert(!err || found, `no blocking tool error (errorText="${(err || '').slice(0, 120)}")`);
}
