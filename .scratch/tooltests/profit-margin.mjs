export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/Profit Margin Calculator/i.test(heading), `heading is Profit Margin Calculator: "${heading.trim()}"`);

  const fields = await t.page.evaluate(() => {
    const names = [...document.querySelectorAll('input[name], select[name], textarea[name]')].map((e) => e.getAttribute('name'));
    const labels = [...document.querySelectorAll('label')].map((e) => (e.textContent || '').trim());
    const btns = [...document.querySelectorAll('button')].map((e) => (e.textContent || '').trim());
    return { names, labels, btns };
  });
  t.note(`fields=${fields.names.join(',')} labels=${fields.labels.join(' | ')} btns=${fields.btns.join(' | ')}`);
  t.assert(fields.names.includes('price'), 'has price (Selling price) field');
  t.assert(fields.names.includes('cost'), 'has cost (Unit cost) field');
  t.assert(fields.labels.some((l) => /Selling price/i.test(l)), 'label Selling price present');
  t.assert(fields.labels.some((l) => /Unit cost/i.test(l)), 'label Unit cost present');
  t.assert(fields.btns.some((b) => /Calculate Margin/i.test(b)), 'Calculate Margin button present');

  async function readOutput() {
    let out = '';
    try { out = (await t.page.locator('[data-wb-output]').first().textContent()) || ''; } catch {}
    if (!out || !/Margin|Profit|Markup/i.test(out)) {
      try { out = (await t.page.evaluate(() => document.body.innerText || '')) || out; } catch {}
    }
    return (out || '').replace(/\s+/g, ' ');
  }
  async function readRows() {
    return t.page.evaluate(() => {
      const rows = [...document.querySelectorAll('[data-wb-output] table tr')];
      return rows.map((tr) => [...tr.children].map((c) => (c.textContent || '').trim()));
    }).catch(() => []);
  }
  async function waitForText(needle, timeoutMs = 10000) {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < timeoutMs) {
      out = await readOutput();
      if (out.includes(needle)) return out;
      await t.page.waitForTimeout(200);
    }
    return out;
  }

  // PRIMARY real use case (custom, not defaults 100/60):
  // Handmade product: selling price $180, unit cost $72
  // Gross profit = 180-72 = 108.00
  // Gross margin = 108/180*100 = 60%
  // Markup = 108/72*100 = 150%
  const price = 180, cost = 72;
  const profit = price - cost; // 108
  const margin = (profit / price) * 100; // 60
  const markup = cost > 0 ? (profit / cost) * 100 : 0; // 150
  t.note(`expected profit=${profit}.00 margin=${margin}% markup=${markup}%`);

  await t.fill('price', String(price));
  await t.fill('cost', String(cost));

  const vals = await t.page.evaluate(() => ({
    price: document.querySelector('input[name="price"]')?.value,
    cost: document.querySelector('input[name="cost"]')?.value,
  }));
  t.note(`filled values: ${JSON.stringify(vals)}`);
  t.assert(vals.price === '180' && vals.cost === '72', 'custom values entered in fields (price 180, cost 72)');

  await t.clickButton(/Calculate Margin/i);
  const settled = await t.waitSettled(15000);
  t.note(`settled kind=${settled.kind} error=${settled.error || ''}`);

  let out = await waitForText('108.00', 10000);
  t.note(`output excerpt: ${out.slice(0, 900)}`);
  let rows = await readRows();
  t.note(`rows: ${JSON.stringify(rows)}`);

  t.assert(settled.kind !== 'error', `no tool error (settled=${settled.kind} ${settled.error || ''})`);
  t.assert(!(await t.errorText()), 'no error text after calculation');
  t.assert(/Gross Profit/i.test(out), 'output contains Gross Profit label');
  t.assert(/Gross Margin/i.test(out), 'output contains Gross Margin label');
  t.assert(/Markup/i.test(out), 'output contains Markup label');
  t.assert(/Sale Price|Selling price/i.test(out) || rows.length > 0, 'output contains Sale/Selling Price row or table');
  t.assert(out.includes('180.00'), 'output contains expected Sale Price 180.00');
  t.assert(out.includes('72.00'), 'output contains expected Cost 72.00');
  t.assert(out.includes('108.00'), 'output contains expected Gross Profit 108.00');
  t.assert(/Margin\s*60\s*%/.test(out) || out.includes('60%') || rows.some(r => r.join(' ').includes('Gross Margin') && r.join(' ').includes('60')), 'output contains expected Gross Margin 60%');
  t.assert(out.includes('150%') || rows.some(r => r.join(' ').includes('Markup') && r.join(' ').includes('150')), 'output contains expected Markup 150%');
  t.assert(/Margin\s*60\s*%/.test(out) && /Markup\s*150\s*%/.test(out), 'output meta shows Margin 60% · Markup 150%');

  if (rows.length >= 4) {
    t.assert(rows.some((r) => r.join(' ').includes('Gross Profit') && r.join(' ').includes('108.00')), `Gross Profit row = 108.00: ${JSON.stringify(rows)}`);
    t.assert(rows.some((r) => r.join(' ').includes('Gross Margin') && r.join(' ').includes('60%')), `Gross Margin row = 60%: ${JSON.stringify(rows)}`);
    t.assert(rows.some((r) => r.join(' ').includes('Markup') && r.join(' ').includes('150%')), `Markup row = 150%: ${JSON.stringify(rows)}`);
  } else {
    t.note(`no table rows (>=4 expected for row checks), rows=${rows.length}; relying on output text`);
  }

  // Guard against default-value false pass: defaults 100/60 => profit 40.00, margin 40%, markup 66.67%
  t.assert(!/Margin\s*40\s*%/.test(out) && out.includes('108.00'), 'result reflects custom input, not defaults (40% / 66.67%)');

  // Second recalculation: price $320, cost $200 => profit 120.00, margin 37.5%, markup 60%
  await t.fill('price', '320');
  await t.fill('cost', '200');
  await t.clickButton(/Calculate Margin/i);
  out = await waitForText('120.00', 10000);
  t.note(`second output excerpt: ${out.slice(0, 900)}`);
  rows = await readRows();
  t.note(`second rows: ${JSON.stringify(rows)}`);
  t.assert(out.includes('320.00'), 'second output contains expected Sale Price 320.00');
  t.assert(out.includes('200.00'), 'second output contains expected Cost 200.00');
  t.assert(out.includes('120.00'), 'second output contains expected Gross Profit 120.00');
  t.assert(/37\.5\s*%/.test(out), 'second output contains expected Gross Margin 37.5%');
  t.assert(/Markup\s*60\s*%/.test(out) || rows.some(r => r.join(' ').includes('Markup') && r.join(' ').includes('60%')), 'second output contains expected Markup 60%');
  t.assert(!(await t.errorText()), 'no error text after second calculation');

  const dz = await t.saveDownloads();
  if (dz.length) t.note(`downloads: ${JSON.stringify(dz)}`);
}
