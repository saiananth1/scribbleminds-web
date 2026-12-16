export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(600);
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/markup calculator/i.test(heading), `heading is Markup Calculator: ${heading}`);

  const fields = await t.page.evaluate(() => {
    const names = [...document.querySelectorAll('input[name], select[name], textarea[name]')].map((e) => e.getAttribute('name'));
    const labels = [...document.querySelectorAll('label')].map((e) => (e.textContent || '').trim());
    const btns = [...document.querySelectorAll('button')].map((e) => (e.textContent || '').trim());
    return { names, labels, btns };
  });
  t.note(`fields=${fields.names.join(',')} labels=${fields.labels.join(' | ')} btns=${fields.btns.join(' | ')}`);
  t.assert(fields.names.includes('cost'), 'has cost field');
  t.assert(fields.names.includes('price'), 'has price field');
  t.assert(fields.labels.some((l) => /^Cost/i.test(l)), 'label Cost present');
  t.assert(fields.labels.some((l) => /Sale price/i.test(l)), 'label Sale price present');
  t.assert(fields.btns.some((b) => /Calculate Markup/i.test(b)), 'Calculate Markup button present');

  async function readOutput() {
    return t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return ((out && out.textContent) || '').replace(/\s+/g, ' ').trim();
    }).catch(() => '');
  }
  async function readRows() {
    return t.page.evaluate(() => {
      const rows = [...document.querySelectorAll('[data-wb-output] table tr')];
      return rows.map((tr) => [...tr.children].map((c) => (c.textContent || '').trim()));
    }).catch(() => []);
  }
  async function waitForText(needle, timeoutMs = 12000) {
    const start = Date.now();
    let txt = '';
    while (Date.now() - start < timeoutMs) {
      txt = await readOutput();
      if (txt.includes(needle)) return txt;
      await t.page.waitForTimeout(250);
    }
    return txt;
  }

  // PRIMARY real use case (custom, not defaults 60/100):
  // Handmade product costing $32 sold at $80.
  // Profit = 80-32 = 48.00; Margin = 48/80 = 60%; Markup = 48/32 = 150%
  await t.fill('cost', '32');
  await t.fill('price', '80');
  const vals1 = await t.page.evaluate(() => ({
    cost: document.querySelector('input[name="cost"]')?.value,
    price: document.querySelector('input[name="price"]')?.value,
  }));
  t.note(`filled1: ${JSON.stringify(vals1)}`);
  t.assert(vals1.cost === '32' && vals1.price === '80', `custom cost=32 price=80 entered: ${JSON.stringify(vals1)}`);

  await t.clickButton('Calculate Markup');
  let out = await waitForText('150');
  let rows = await readRows();
  t.note(`output1: ${out.slice(0, 600)}`);
  t.note(`rows1: ${JSON.stringify(rows)}`);
  t.assert(/Markup/.test(out), 'output contains Markup label');
  t.assert(/Gross Margin/i.test(out), 'output contains Gross Margin label');
  t.assert(/Gross Profit/i.test(out), 'output contains Gross Profit label');
  t.assert(out.includes('150'), `output contains expected markup 150% (got: ${out.slice(0, 300)})`);
  t.assert(out.includes('60'), `output contains expected margin 60% (got: ${out.slice(0, 300)})`);
  t.assert(out.includes('48.00'), `output contains expected gross profit 48.00 (got: ${out.slice(0, 300)})`);
  t.assert(out.includes('80.00'), 'output contains sale price 80.00');
  t.assert(out.includes('32.00'), 'output contains cost 32.00');
  // Row-level semantic checks if table rendered
  if (rows.length) {
    const flat = rows.map((r) => r.join(' | ')).join('; ');
    t.note(`flat rows1: ${flat}`);
    t.assert(/150/.test(flat), 'table row shows markup 150');
    t.assert(/48\.00/.test(flat), 'table row shows profit 48.00');
  }
  const err1 = await t.errorText();
  t.assert(!err1, `no error after first calc (got: ${err1})`);

  // SECOND custom case to prove recalculation (not stale/default):
  // Cost $45, sale price $90 => profit 45.00, margin 50%, markup 100%
  await t.fill('cost', '45');
  await t.fill('price', '90');
  await t.clickButton('Calculate Markup');
  out = await waitForText('100');
  rows = await readRows();
  t.note(`output2: ${out.slice(0, 600)}`);
  t.note(`rows2: ${JSON.stringify(rows)}`);
  t.assert(out.includes('100'), `second calc contains expected markup 100% (got: ${out.slice(0, 300)})`);
  t.assert(out.includes('50'), 'second calc contains expected margin 50%');
  t.assert(out.includes('45.00'), 'second calc contains expected profit 45.00');
  t.assert(out.includes('90.00'), 'second calc contains sale price 90.00');
  const err2 = await t.errorText();
  t.assert(!err2, `no error after second calc (got: ${err2})`);

  const dz = await t.saveDownloads();
  if (dz.length) t.note(`downloads: ${JSON.stringify(dz)}`);
  // Calculator outputs are textual; no download expected, do not require one.
  t.assert(true, 'textual markup output verified (download not required for calculator)');
}
