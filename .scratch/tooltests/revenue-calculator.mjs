export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = (await t.heading()) || '';
  t.note(`heading=${h.trim()}`);
  t.assert(/revenue calculator/i.test(h), `heading is Revenue Calculator: "${h.trim()}"`);

  const bodyText = await t.page.evaluate(() => document.body.innerText || '');
  t.note(`body snippet=${bodyText.slice(0, 700).replace(/\s+/g, ' ')}`);

  for (const label of ['Unit price', 'Units sold']) {
    t.assert(bodyText.includes(label), `control label present: ${label}`);
  }
  for (const name of ['price', 'units']) {
    const cnt = await t.page.locator(`input[name="${name}"], [name="${name}"]`).count();
    t.assert(cnt > 0, `${name} field present by name`);
  }
  const btnCount = await t.page.getByRole('button', { name: /Calculate Revenue/i }).count();
  t.assert(btnCount > 0, 'primary Calculate Revenue button present');

  async function pollFor(text, timeoutMs = 15000) {
    const deadline = Date.now() + timeoutMs;
    let last = '';
    while (Date.now() < deadline) {
      const out = await t.outputText().catch(() => '');
      const meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
      last = `${meta || ''} ${out || ''}`;
      if (last.includes(text)) return last;
      await t.page.waitForTimeout(300);
    }
    t.note(`poll timeout waiting for ${text} last=${last.slice(0, 500)}`);
    return last;
  }

  async function runCase({ price, units, expectedRevenue, expectedPrice, expectedUnits }) {
    await t.fill('price', String(price));
    await t.fill('units', String(units));

    const vals = await t.page.evaluate(() => {
      const get = (n) => {
        const el = document.querySelector(`[name="${n}"]`);
        return el ? el.value : '(missing)';
      };
      return { price: get('price'), units: get('units') };
    });
    t.note(`filled=${JSON.stringify(vals)}`);
    t.assert(String(vals.price) === String(price), `price filled ${price} (got ${vals.price})`);
    t.assert(String(vals.units) === String(units), `units filled ${units} (got ${vals.units})`);

    await t.clickButton(/Calculate Revenue/i);
    // Poll until output reflects OUR custom input (not default 49x250 / prior case)
    const polled = await pollFor(expectedRevenue);
    await t.page.waitForTimeout(500);

    const full = await t.page.evaluate(() => {
      const o = document.querySelector('[data-wb-output]');
      const meta = document.querySelector('[data-wb-meta]');
      return `META:${meta ? meta.textContent || '' : ''}\nOUTPUT:${o ? o.textContent || '' : ''}\nBODY:${document.body.innerText || ''}`;
    });
    t.note(`result price=${price} units=${units}: ${full.slice(0, 1000).replace(/\s+/g, ' ')}`);
    const combined = `${polled} ${full}`.replace(/\s+/g, ' ');
    const err = await t.errorText().catch(() => '');
    t.assert(!err, `no error for price=${price} units=${units} (err="${err}")`);
    t.assert(combined.includes(expectedRevenue), `output contains total revenue ${expectedRevenue}`);
    t.assert(combined.includes(expectedPrice), `output contains unit price ${expectedPrice}`);
    t.assert(combined.includes(expectedUnits), `output contains units sold ${expectedUnits}`);
    t.assert(/Total Revenue/i.test(combined) || /Gross Revenue/i.test(combined), 'output labels revenue');
    return combined;
  }

  // PRIMARY realistic custom case (not defaults 49/250, not sample):
  // Handmade-goods shop: $73.50 per item x 340 units = $24,990.00
  // 73.5*340 = 24990 -> "USD 24,990.00"
  await runCase({
    price: 73.5, units: 340,
    expectedRevenue: '24,990.00',
    expectedPrice: '73.50',
    expectedUnits: '340',
  });

  // Second custom case to prove recalculation (not stale/default):
  // Digital product: $19.99 x 1,825 = $36,481.75
  await runCase({
    price: 19.99, units: 1825,
    expectedRevenue: '36,481.75',
    expectedPrice: '19.99',
    expectedUnits: '1,825',
  });

  const dl = await t.saveDownloads().catch(() => []);
  t.note(`downloads=${JSON.stringify(dl || [])}`);
  if (dl && dl.length) t.assert(dl.every((d) => d.bytes > 0), 'any downloads non-empty');
}
