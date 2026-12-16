import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading=${heading}`);
  t.assert(/expense report/i.test(heading), `heading mentions Expense Report: ${heading}`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body snippet: ${body0.slice(0, 600).replace(/\s+/g, ' ')}`);
  t.assert(/Employee \/ Department/i.test(body0), 'Employee / Department label present');
  t.assert(/Approver/i.test(body0), 'Approver label present');
  t.assert(/Currency/i.test(body0), 'Currency label present');
  t.assert(/Line items/i.test(body0), 'Line items field label present');
  const btnCount = await t.page.getByRole('button', { name: /Build Expense Report/i }).count();
  t.assert(btnCount > 0, 'Build Expense Report primary button present');

  // PRIMARY real use case with OWN realistic input (distinct from Try sample:
  // sample = Flight Ticket/Hotel Stay total 790 USD, Team Operations/Finance Department)
  // Custom: Train 2*79.90=159.80, Hotel 3*145=435.00, Dinner 4*38.75=155.00 => TOTAL EUR 749.80
  const business = 'Maya Patel - Marketing Team';
  const approver = 'Jordan Lee - Finance Manager';
  const currency = 'EUR';
  const itemsText = [
    'Train Ticket Berlin Munich | 2 | 79.90',
    'Hotel Berlin 3 Nights | 3 | 145.00',
    'Team Dinner Lisbon | 4 | 38.75',
  ].join('\n');
  const expectedTotal = '749.80';

  await t.fill('business', business);
  await t.fill('customer', approver);
  await t.fill('currency', currency);
  await t.fill('items', itemsText);

  const readback = await t.page.evaluate(() => {
    const v = (n) => {
      const el = document.querySelector(`[name="${n}"]`);
      return el ? el.value : '';
    };
    return { business: v('business'), customer: v('customer'), currency: v('currency'), items: v('items') };
  }).catch(() => ({}));
  t.note(`readback: ${JSON.stringify(readback)}`);
  t.assert(readback.business === business, `business field holds custom employee (got "${readback.business}")`);
  t.assert(readback.customer === approver, `customer field holds custom approver (got "${readback.customer}")`);
  t.assert(readback.currency === currency, `currency field holds EUR (got "${readback.currency}")`);
  t.assert((readback.items || '').includes('Train Ticket Berlin Munich'), 'items field holds custom line items');
  t.assert((readback.items || '').includes('38.75'), 'items field holds custom unit costs');

  // Run the way a customer would
  await t.clickButton(/Build Expense Report/i);

  // Poll until output reflects OUR custom input (avoid placeholder/default false-positive)
  async function snapshot() {
    return t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      const meta = document.querySelector('[data-wb-meta]');
      return {
        output: out ? (out.textContent || '') : '',
        meta: meta ? (meta.textContent || '') : '',
      };
    }).catch(() => ({ output: '', meta: '' }));
  }

  let snap = { output: '', meta: '' };
  let fullText = '';
  const needles = ['Maya Patel', 'Jordan Lee', '749.80', 'Train Ticket Berlin Munich'];
  let found = false;
  for (let i = 0; i < 60; i++) {
    snap = await snapshot();
    fullText = await t.page.locator('body').innerText().catch(() => '');
    const hay = `${snap.output}\n${snap.meta}\n${fullText}`;
    if (needles.every((n) => hay.includes(n)) && /EXPENSE REPORT/i.test(hay)) { found = true; break; }
    const err = await t.errorText().catch(() => '');
    if (err) { t.note(`poll error: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  const hay = `${snap.output}\n${snap.meta}\n${fullText}`;
  t.note(`meta: ${snap.meta}`);
  t.note(`output snippet: ${snap.output.slice(0, 800)}`);
  t.assert(found, 'output reflects custom input (employee, approver, items, total)');
  t.assert(/EXPENSE REPORT/.test(hay), 'output header is EXPENSE REPORT');
  t.assert(hay.includes(business), `output Issuer contains "${business}"`);
  t.assert(hay.includes(approver), `output Recipient contains "${approver}"`);
  t.assert(hay.includes('Train Ticket Berlin Munich'), 'output contains Train Ticket line');
  t.assert(hay.includes('Hotel Berlin 3 Nights'), 'output contains Hotel Berlin line');
  t.assert(hay.includes('Team Dinner Lisbon'), 'output contains Team Dinner line');
  t.assert(hay.includes(expectedTotal), `output contains computed TOTAL ${expectedTotal} (2*79.90+3*145+4*38.75)`);
  t.assert(/EUR\s*749\.80/.test(hay), 'output TOTAL is EUR 749.80');
  t.assert(hay.includes('159.80'), 'output contains train line total 159.80');
  t.assert(hay.includes('435.00'), 'output contains hotel line total 435.00');
  t.assert(/3 item/i.test(snap.meta + hay), 'output/meta reports 3 items');
  t.assert(!snap.output.includes('Flight Ticket'), 'sample Flight Ticket not in output (custom input used, not sample)');
  const errAfter = await t.errorText().catch(() => '');
  t.assert(!errAfter, `no tool error shown (${errAfter || 'none'})`);

  // Download verification: .txt expense report file
  const clicked = await t.clickDownloadLink().catch(() => false);
  t.note(`clickDownloadLink: ${clicked}`);
  await t.page.waitForTimeout(1000);
  let dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);

  if (!dl.length) {
    const clicked2 = await t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      const a = anchors.find((x) => /download/i.test(x.textContent || '') && (x.hasAttribute('download') || (x.getAttribute('href') || '').startsWith('blob:')));
      if (a) { a.click(); return true; }
      return false;
    }).catch(() => false);
    t.note(`fallback anchor click: ${clicked2}`);
    await t.page.waitForTimeout(1000);
    dl = await t.saveDownloads();
    t.note(`downloads after fallback: ${JSON.stringify(dl)}`);
  }

  t.assert(dl.length > 0, `download captured via clickDownloadLink+saveDownloads (got ${dl.length})`);
  if (dl.length) {
    t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty');
    t.assert(dl.some((d) => /expense-report.*\.txt$/i.test(d.name || '')), `download is expense-report .txt (${dl.map((d) => d.name).join(', ')})`);
    const d = dl.find((x) => /expense-report.*\.txt$/i.test(x.name || '')) || dl[0];
    t.assert(d.bytes > 100, `txt download size plausible >100 bytes (got ${d.bytes})`);
    try {
      const dlPath = path.join(process.cwd(), '.scratch', 'downloads', t.slug, d.name);
      const content = fs.readFileSync(dlPath, 'utf8');
      t.note(`download content: ${content.slice(0, 800)}`);
      t.assert(/EXPENSE REPORT/.test(content), 'downloaded txt header EXPENSE REPORT');
      t.assert(content.includes(business), 'downloaded txt contains custom employee');
      t.assert(content.includes(approver), 'downloaded txt contains custom approver');
      t.assert(content.includes('Train Ticket Berlin Munich'), 'downloaded txt contains train line');
      t.assert(content.includes('Hotel Berlin 3 Nights'), 'downloaded txt contains hotel line');
      t.assert(content.includes('Team Dinner Lisbon'), 'downloaded txt contains dinner line');
      t.assert(/TOTAL:\s*EUR\s*749\.80/.test(content), 'downloaded txt TOTAL: EUR 749.80');
      t.assert(content.includes('159.80') && content.includes('435.00') && content.includes('155.00'), 'downloaded txt line totals 159.80/435.00/155.00');
      t.assert(!content.includes('Flight Ticket'), 'downloaded txt is custom, not sample');
    } catch (e) {
      t.note(`download read failed: ${String(e).slice(0, 300)}`);
      t.assert(false, `could verify downloaded txt (${String(e).slice(0, 200)})`);
    }
  }
}
