export default async function run(t) {
  await t.goto();

  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/weight/i.test(h), `page heading mentions Weight: ${h}`);

  // Controls present (customer finds value + from/to selects + primary action)
  const valueCount = await t.page.locator('input[name="value"]').count();
  const fromCount = await t.page.locator('select[name="from"]').count();
  const toCount = await t.page.locator('select[name="to"]').count();
  const fromOpts = await t.page.locator('select[name="from"] option').count();
  const toOpts = await t.page.locator('select[name="to"] option').count();
  const runBtnCount = await t.page.getByRole('button', { name: /Convert Weight/i }).count();
  t.note(`controls value=${valueCount} from=${fromCount}(${fromOpts} opts) to=${toCount}(${toOpts} opts) runBtn=${runBtnCount}`);
  t.assert(valueCount > 0, 'weight value input present (name=value)');
  t.assert(fromCount > 0 && fromOpts >= 6, `from select present with >=6 units (got ${fromOpts})`);
  t.assert(toCount > 0 && toOpts >= 6, `to select present with >=6 units (got ${toOpts})`);
  t.assert(runBtnCount > 0, 'primary Convert Weight button present');

  const combined = async () =>
    t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const meta = document.querySelector('[data-wb-meta]');
      return `${meta ? meta.textContent || '' : ''} | ${out ? out.textContent || '' : ''}`.trim();
    });

  const waitForOutput = async (needle, timeoutMs = 15000) => {
    const start = Date.now();
    let last = '';
    while (Date.now() - start < timeoutMs) {
      last = await combined();
      if (last.includes(needle)) return last;
      await t.page.waitForTimeout(400);
    }
    return last;
  };

  // PRIMARY real use case (own input, not Try sample): adult body weight 75 kg -> lb
  // Expected: 75 / 0.45359237 = 165.346696... -> Intl max6 = 165.346697 lb; table: 75,000 g, 0.075 t
  await t.fill('value', '75');
  await t.fill('from', 'kg');
  await t.fill('to', 'lb');

  const vVal = await t.page.locator('input[name="value"]').inputValue().catch(() => '');
  const fromVal = await t.page.locator('select[name="from"]').inputValue().catch(() => '');
  const toVal = await t.page.locator('select[name="to"]').inputValue().catch(() => '');
  t.note(`after fill: value=${vVal} from=${fromVal} to=${toVal}`);
  t.assert(vVal === '75', `value field set to 75 (got ${vVal})`);
  t.assert(fromVal === 'kg', `from select set to kg (got ${fromVal})`);
  t.assert(toVal === 'lb', `to select set to lb (got ${toVal})`);

  // Run the way a customer would: click primary action
  await t.clickButton(/Convert Weight/i);
  const out1 = await waitForOutput('165.346697', 15000);
  t.note(`output1: ${out1.slice(0, 600)}`);
  t.assert(out1.includes('165.346697'), '75 kg converts to 165.346697 lb in output/meta');
  t.assert(/75\s*kg/.test(out1), 'output/meta mentions 75 kg source');
  t.assert(out1.includes('lb'), 'output mentions lb target unit');
  t.assert(out1.includes('75,000'), 'output table shows 75 kg = 75,000 g');
  t.assert(out1.includes('2,645.547149'), 'output table shows 75 kg = 2,645.547149 oz');

  const errVisible1 = await t.page.evaluate(() => {
    const el = document.querySelector('[data-wb-error]');
    if (!el) return '';
    return el.hidden ? '' : (el.textContent || '').trim();
  });
  t.assert(!errVisible1, `no visible error after 75kg conversion (got: ${errVisible1})`);

  // SECOND custom conversion proving selects change units: 16 oz -> lb (=1 lb, 453.59237 g)
  await t.fill('value', '16');
  await t.fill('from', 'oz');
  await t.fill('to', 'lb');
  await t.clickButton(/Convert Weight/i);
  const out2 = await waitForOutput('453.59237', 15000);
  t.note(`output2: ${out2.slice(0, 600)}`);
  t.assert(out2.includes('453.59237'), '16 oz converts to 453.59237 g in output table');
  t.assert(/16\s*oz/.test(out2), 'output2 mentions 16 oz source');
  t.assert(/16\s*oz\s*=\s*1\s*lb/.test(out2) || out2.includes('= 1 lb'), 'output2 meta shows 16 oz = 1 lb');

  const errVisible2 = await t.page.evaluate(() => {
    const el = document.querySelector('[data-wb-error]');
    if (!el) return '';
    return el.hidden ? '' : (el.textContent || '').trim();
  });
  t.assert(!errVisible2, `no visible error after 16oz conversion (got: ${errVisible2})`);
}
