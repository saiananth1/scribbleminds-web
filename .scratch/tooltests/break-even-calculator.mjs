export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = (await t.heading()) || '';
  t.note(`heading=${h.trim()}`);
  t.assert(/break-even calculator/i.test(h), `heading is Break-Even Calculator: "${h.trim()}"`);

  const bodyText = await t.page.evaluate(() => document.body.innerText || '');
  t.note(`body snippet=${bodyText.slice(0, 700).replace(/\s+/g, ' ')}`);

  for (const label of ['Total fixed costs', 'Unit selling price', 'Variable cost per unit']) {
    t.assert(bodyText.includes(label), `control label present: ${label}`);
  }
  for (const name of ['fixedCosts', 'price', 'variableCost']) {
    const cnt = await t.page.locator(`input[name="${name}"], [name="${name}"]`).count();
    t.assert(cnt > 0, `${name} field present by name`);
  }
  const btnCount = await t.page.getByRole('button', { name: /Calculate Break-Even/i }).count();
  t.assert(btnCount > 0, 'primary Calculate Break-Even button present');

  async function pollFor(re, timeoutMs = 15000) {
    const deadline = Date.now() + timeoutMs;
    let last = '';
    while (Date.now() < deadline) {
      const out = await t.outputText().catch(() => '');
      const meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
      last = `${meta || ''} ${out || ''}`;
      if (re.test(last)) return last;
      await t.page.waitForTimeout(300);
    }
    t.note(`poll timeout last=${last.slice(0, 500)}`);
    return last;
  }

  async function runCase({ fixed, price, variable, expectedUnits, expectedRevenue, expectedContrib }) {
    await t.fill('fixedCosts', String(fixed));
    await t.fill('price', String(price));
    await t.fill('variableCost', String(variable));

    const vals = await t.page.evaluate(() => {
      const get = (n) => {
        const el = document.querySelector(`[name="${n}"]`);
        return el ? el.value : '(missing)';
      };
      return { fixedCosts: get('fixedCosts'), price: get('price'), variableCost: get('variableCost') };
    });
    t.note(`filled=${JSON.stringify(vals)}`);
    t.assert(String(vals.fixedCosts) === String(fixed), `fixedCosts filled ${fixed} (got ${vals.fixedCosts})`);
    t.assert(String(vals.price) === String(price), `price filled ${price} (got ${vals.price})`);
    t.assert(String(vals.variableCost) === String(variable), `variableCost filled ${variable} (got ${vals.variableCost})`);

    await t.clickButton(/Calculate Break-Even/i);
    // waitSettled may return early on previous case output; poll for new expected value
    const out = await pollFor(new RegExp(expectedUnits.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    await t.page.waitForTimeout(500);
    const full = await t.page.evaluate(() => {
      const o = document.querySelector('[data-wb-output]');
      const meta = document.querySelector('[data-wb-meta]');
      return `META:${meta ? meta.textContent || '' : ''}\nOUTPUT:${o ? o.textContent || '' : ''}\nBODY:${document.body.innerText || ''}`;
    });
    t.note(`result for fixed=${fixed} price=${price} var=${variable}: ${full.slice(0, 900).replace(/\s+/g, ' ')}`);
    const combined = `${out} ${full}`.replace(/\s+/g, ' ');
    t.assert(!((await t.errorText().catch(() => '')) || ''), `no error for units=${expectedUnits}`);
    t.assert(combined.includes(expectedUnits), `output contains break-even units ${expectedUnits} (combined snippet: ${combined.slice(0, 400)})`);
    t.assert(combined.includes(expectedRevenue), `output contains break-even revenue ${expectedRevenue}`);
    t.assert(combined.includes(expectedContrib), `output contains contribution ${expectedContrib}`);
    t.assert(/Break-even Units/i.test(combined), 'output labels Break-even Units');
    t.assert(/Break-even Revenue/i.test(combined), 'output labels Break-even Revenue');
    return combined;
  }

  // PRIMARY realistic custom case (not defaults/sample):
  // Handmade candle / small-shop: fixed $12,500, price $85, variable $38
  // contrib = 85-38 = 47.00; units = ceil(12500/47)=ceil(265.957)=266; revenue=266*85=22,610.00
  await runCase({
    fixed: 12500, price: 85, variable: 38,
    expectedUnits: '266', expectedRevenue: '22,610.00', expectedContrib: '47.00',
  });

  // Second custom case to prove recalculation (not stale):
  // fixed 6000, price 40, variable 10 => contrib 30.00, units 200, revenue 8,000.00
  await runCase({
    fixed: 6000, price: 40, variable: 10,
    expectedUnits: '200', expectedRevenue: '8,000.00', expectedContrib: '30.00',
  });

  const dl = await t.saveDownloads().catch(() => []);
  t.note(`downloads=${JSON.stringify(dl || [])}`);
  // Calculator result is table output; download not required. If a download happened check non-empty.
  if (dl && dl.length) t.assert(dl.every((d) => d.bytes > 0), 'any downloads non-empty');
}
