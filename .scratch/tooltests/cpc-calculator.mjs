export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/CPC Calculator/i.test(heading), `heading is CPC Calculator: "${heading.trim()}"`);

  const fields = await t.page.evaluate(() => {
    const names = [...document.querySelectorAll('input[name], select[name], textarea[name]')].map((e) => e.getAttribute('name'));
    const labels = [...document.querySelectorAll('label')].map((e) => (e.textContent || '').trim());
    const btns = [...document.querySelectorAll('button')].map((e) => (e.textContent || '').trim());
    return { names, labels, btns };
  });
  t.note(`fields=${fields.names.join(',')} labels=${fields.labels.join(' | ')} btns=${fields.btns.join(' | ')}`);
  t.assert(fields.names.includes('spend'), 'has spend field');
  t.assert(fields.names.includes('clicks'), 'has clicks field');
  t.assert(fields.names.includes('impressions'), 'has impressions field');
  t.assert(fields.labels.some((l) => /Total spend/i.test(l)), 'label Total spend present');
  t.assert(fields.labels.some((l) => /Total clicks/i.test(l)), 'label Total clicks present');
  t.assert(fields.labels.some((l) => /Impressions/i.test(l)), 'label Impressions present');
  t.assert(fields.btns.some((b) => /Calculate CPC/i.test(b)), 'Calculate CPC button present');
  const btnCount = await t.page.getByRole('button', { name: /Calculate CPC/i }).count();
  t.assert(btnCount > 0, 'primary Calculate CPC button present (role)');

  async function readCombined() {
    return t.page.evaluate(() => {
      const o = document.querySelector('[data-wb-output]');
      const meta = document.querySelector('[data-wb-meta]');
      const outTxt = o ? o.textContent || '' : '';
      const metaTxt = meta ? meta.textContent || '' : '';
      return `${metaTxt} ${outTxt}`.replace(/\s+/g, ' ').trim();
    }).catch(() => '');
  }
  async function readRows() {
    return t.page.evaluate(() => {
      const rows = [...document.querySelectorAll('[data-wb-output] table tr')];
      return rows.map((tr) => [...tr.children].map((c) => (c.textContent || '').trim()));
    }).catch(() => []);
  }
  async function waitForCombined(needle, timeoutMs = 12000) {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < timeoutMs) {
      out = await readCombined();
      if (out.includes(needle)) return out;
      await t.page.waitForTimeout(250);
    }
    return out;
  }

  // PRIMARY custom realistic case (not defaults 500/250/50000 -> CPC 2.00, CPM 10.00, CTR 0.50%):
  // Campaign: spend $2,450, clicks 980, impressions 70,000
  // CPC = 2450/980 = 2.50
  // CPM = 2450/70000*1000 = 35.00
  // CTR = 980/70000*100 = 1.40% (meta, 2dp) / 1.400% (row, 3dp)
  const spend = 2450, clicks = 980, impressions = 70000;
  const expectedCpc = '2.50', expectedCpm = '35.00';
  t.note(`expected CPC=${expectedCpc} CPM=${expectedCpm} CTR meta 1.40% row 1.400%`);

  await t.fill('spend', String(spend));
  await t.fill('clicks', String(clicks));
  await t.fill('impressions', String(impressions));

  const vals = await t.page.evaluate(() => ({
    spend: document.querySelector('input[name="spend"]')?.value,
    clicks: document.querySelector('input[name="clicks"]')?.value,
    impressions: document.querySelector('input[name="impressions"]')?.value,
  }));
  t.note(`filled values: ${JSON.stringify(vals)}`);
  t.assert(vals.spend === '2450', `spend filled 2450 (got ${vals.spend})`);
  t.assert(vals.clicks === '980', `clicks filled 980 (got ${vals.clicks})`);
  t.assert(vals.impressions === '70000', `impressions filled 70000 (got ${vals.impressions})`);

  // Run the way a customer would: click primary action
  await t.clickButton(/Calculate CPC/i);
  const settled = await t.waitSettled(12000);
  t.note(`settled kind=${settled.kind} error=${settled.error || ''} output=${(settled.output || '').slice(0, 400)}`);

  let out = await waitForCombined(expectedCpc, 12000);
  t.note(`combined output excerpt: ${out.slice(0, 900)}`);
  let rows = await readRows();
  t.note(`rows: ${JSON.stringify(rows)}`);

  t.assert(settled.kind !== 'error', `no tool error on settle (settled=${settled.kind})`);
  t.assert(!(await t.errorText()), 'no error text after calculation');
  t.assert(/CTR/i.test(out), 'output/meta contains CTR');
  t.assert(/CPM/i.test(out), 'output/meta contains CPM');
  t.assert(/CPC/i.test(out), 'output/meta contains CPC');
  t.assert(out.includes(expectedCpc), 'output contains expected CPC 2.50 (2450/980)');
  t.assert(out.includes(expectedCpm), 'output contains expected CPM 35.00 (2450/70000*1000)');
  t.assert(/1\.40\s*%/.test(out) || /1\.400\s*%/.test(out), 'output contains expected CTR 1.40% / 1.400%');
  t.assert(/Cost per Click/i.test(out) || rows.some((r) => r.join(' ').includes('CPC (Cost per Click)')), 'output labels CPC (Cost per Click) or table row present');
  t.assert(!/CPC\s*2\.00/.test(out) || out.includes(expectedCpc), 'result reflects custom input, not default CPC 2.00 alone');

  if (rows.length >= 3) {
    t.assert(rows.some((r) => /CTR/.test(r.join(' ')) && r.join(' ').includes('1.400%')), `CTR row = 1.400%: ${JSON.stringify(rows)}`);
    t.assert(rows.some((r) => /CPM/.test(r.join(' ')) && r.join(' ').includes('35.00')), `CPM row = 35.00: ${JSON.stringify(rows)}`);
    t.assert(rows.some((r) => /CPC/.test(r.join(' ')) && r.join(' ').includes('2.50')), `CPC row = 2.50: ${JSON.stringify(rows)}`);
  } else {
    t.note(`no >=3 table rows (rows=${rows.length}); relying on combined meta+output text`);
  }

  // Second recalculation to prove it is not stale/default:
  // spend 900, clicks 4500, impressions 150000 => CPC 0.20, CPM 6.00, CTR 3.00% / 3.000%
  await t.fill('spend', '900');
  await t.fill('clicks', '4500');
  await t.fill('impressions', '150000');
  const vals2 = await t.page.evaluate(() => ({
    spend: document.querySelector('input[name="spend"]')?.value,
    clicks: document.querySelector('input[name="clicks"]')?.value,
    impressions: document.querySelector('input[name="impressions"]')?.value,
  }));
  t.note(`second filled: ${JSON.stringify(vals2)}`);
  t.assert(vals2.spend === '900' && vals2.clicks === '4500' && vals2.impressions === '150000', 'second custom values entered (900/4500/150000)');

  await t.clickButton(/Calculate CPC/i);
  await t.waitSettled(8000).catch(() => null);
  out = await waitForCombined('0.20', 12000);
  t.note(`second combined excerpt: ${out.slice(0, 900)}`);
  rows = await readRows();
  t.note(`second rows: ${JSON.stringify(rows)}`);

  t.assert(out.includes('0.20'), 'second output contains expected CPC 0.20 (900/4500)');
  t.assert(out.includes('6.00'), 'second output contains expected CPM 6.00 (900/150000*1000)');
  t.assert(/3\.00\s*%/.test(out) || /3\.000\s*%/.test(out), 'second output contains expected CTR 3.00% / 3.000%');
  t.assert(!(await t.errorText()), 'no error text after second calculation');

  if (rows.length >= 3) {
    t.assert(rows.some((r) => /CPC/.test(r.join(' ')) && r.join(' ').includes('0.20')), `second CPC row = 0.20: ${JSON.stringify(rows)}`);
    t.assert(rows.some((r) => /CPM/.test(r.join(' ')) && r.join(' ').includes('6.00')), `second CPM row = 6.00: ${JSON.stringify(rows)}`);
    t.assert(rows.some((r) => /CTR/.test(r.join(' ')) && r.join(' ').includes('3.000%')), `second CTR row = 3.000%: ${JSON.stringify(rows)}`);
  }

  const dl = await t.saveDownloads().catch(() => []);
  t.note(`downloads: ${JSON.stringify(dl || [])}`);
  if (dl && dl.length) t.assert(dl.every((d) => d.bytes > 0), 'any downloads non-empty');
}
