export default async function run(t) {
  await t.goto();
  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/JSON Validator/i.test(heading), `heading is JSON Validator: ${heading}`);

  const textareaCount = await t.page.locator('textarea').count().catch(() => 0);
  t.note(`textarea count=${textareaCount}`);
  t.assert(textareaCount >= 1, 'JSON input textarea present');

  const runBtnCount = await t.page.getByRole('button', { name: /JSON Validator/i }).count().catch(() => 0);
  t.note(`run button count=${runBtnCount}`);
  t.assert(runBtnCount >= 1, 'primary JSON Validator button present');

  async function getCombined() {
    let out = '';
    try { out = await t.outputText(); } catch {}
    const meta = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-meta]');
      // only visible meta counts
      return el ? (el.textContent || '').trim() : '';
    }).catch(() => '');
    return { out: out || '', meta: meta || '', combined: `${out || ''}\n${meta || ''}` };
  }

  async function pollFor(check, ms = 25000) {
    const start = Date.now();
    let last = { out: '', meta: '', combined: '' };
    while (Date.now() - start < ms) {
      last = await getCombined();
      if (check(last)) return last;
      await t.page.waitForTimeout(500);
    }
    return last;
  }

  async function clickPrimary() {
    try {
      await t.clickButton('JSON Validator');
    } catch (e) {
      t.note(`clickButton failed: ${e.message}, trying regex`);
      await t.page.getByRole('button', { name: /JSON Validator/i }).first().click({ timeout: 5000 }).catch(() => {});
    }
    await t.page.waitForTimeout(400);
  }

  // --- Phase 1: valid custom JSON (primary use case) ---
  const unique = 'ZebraQuilt-7429';
  const customObj = {
    customer: unique,
    city: 'Kyoto',
    orderId: 'ORD-8841-ZQ',
    total: 142.5,
    items: [
      { sku: 'ZQ-RED-01', qty: 2 },
      { sku: 'ZQ-BLUE-09', qty: 1 },
    ],
    shipped: false,
  };
  const custom = JSON.stringify(customObj); // compact, no spaces - validator should pretty-print

  await t.fill('input', custom);
  const filledVal = await t.page.locator('textarea[name="input"], textarea').first().inputValue().catch(() => '');
  t.note(`filled textarea includes unique: ${filledVal.includes(unique)} len=${filledVal.length}`);
  t.assert(filledVal.includes(unique), 'custom JSON entered into textarea');

  await clickPrimary();
  let res = await pollFor((r) => r.combined.includes(unique) && /Valid JSON/i.test(r.combined), 25000);
  const err1 = await t.errorText().catch(() => '');
  t.note(`valid phase output snippet: ${res.combined.slice(0, 800)} err=${err1}`);
  t.assert(res.combined.includes(unique), 'valid output contains custom sentinel ZebraQuilt-7429');
  t.assert(/Valid JSON/i.test(res.combined), 'valid output meta/text says Valid JSON');
  t.assert(res.out.includes('ORD-8841-ZQ'), 'valid output contains orderId ORD-8841-ZQ');
  t.assert(res.out.includes('Kyoto'), 'valid output contains Kyoto');
  // Pretty-printed: key colon space and indentation/newlines in output
  t.assert(/"customer":\s+"ZebraQuilt-7429"/.test(res.out), 'valid output is pretty-printed with "customer": "ZebraQuilt-7429"');
  t.assert(res.out.includes('"total": 142.5') || res.out.includes('"total":142.5'), 'valid output contains total 142.5');
  t.assert(res.out.includes('ZQ-RED-01'), 'valid output contains nested SKU ZQ-RED-01');
  t.assert(!err1, `no form error on valid JSON (err=${err1})`);

  // --- Phase 2: invalid custom JSON should be reported as invalid with location ---
  const brokenUnique = 'BrokenCartel-3319';
  const broken = `{"customer":"${brokenUnique}","total":}`;
  await t.fill('input', broken);
  const filled2 = await t.page.locator('textarea[name="input"], textarea').first().inputValue().catch(() => '');
  t.note(`filled broken includes sentinel: ${filled2.includes(brokenUnique)}`);
  await clickPrimary();
  res = await pollFor((r) => /Invalid JSON/i.test(r.combined), 25000);
  const err2 = await t.errorText().catch(() => '');
  t.note(`invalid phase output snippet: ${res.combined.slice(0, 800)} err=${err2}`);
  t.assert(/Invalid JSON/i.test(res.combined), 'invalid output says Invalid JSON');
  // Error detail: either line/column text or a JSON.parse message (Unexpected token etc.)
  const hasDetail = /line\s+\d+|column|Unexpected|Expected|position/i.test(res.combined);
  t.assert(hasDetail, 'invalid output includes error detail (line/column or parse message)');
  // The old valid sentinel pretty output should be replaced, not stale
  t.assert(!res.out.includes('"customer": "ZebraQuilt-7429"'), 'invalid output replaced previous pretty valid output');
}
