import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = (await t.heading()) || '';
  t.note(`heading=${h.trim()}`);
  t.assert(/price quote generator/i.test(h), `heading is Price Quote Generator: "${h.trim()}"`);

  const bodyText = await t.page.evaluate(() => document.body.innerText || '');
  t.note(`body snippet=${bodyText.slice(0, 700).replace(/\s+/g, ' ')}`);
  for (const label of ['Your business name', 'Client / customer', 'Currency code', 'Tax (%)', 'Line items']) {
    t.assert(bodyText.includes(label), `control label present: ${label}`);
  }
  for (const name of ['business', 'customer', 'currency', 'taxRate', 'items']) {
    const cnt = await t.page.locator(`[name="${name}"]`).count();
    t.assert(cnt > 0, `${name} field present by name`);
  }
  const btnCount = await t.page.getByRole('button', { name: /Generate Quote/i }).count();
  t.assert(btnCount > 0, 'primary Generate Quote button present');

  async function pollFor(re, timeoutMs = 15000) {
    const deadline = Date.now() + timeoutMs;
    let last = '';
    while (Date.now() < deadline) {
      const out = await t.outputText().catch(() => '');
      const meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
      last = `${meta || ''}\n${out || ''}`;
      if (re.test(last)) return last;
      await t.page.waitForTimeout(300);
    }
    t.note(`poll timeout last=${last.slice(0, 500)}`);
    return last;
  }

  // PRIMARY realistic custom case (not sample/defaults):
  // Harbor Pine Design Studio quotes Brightpath Dental Clinic
  // Website Redesign 1 x 4200 = 4200
  // Brand Identity Package 2 x 850 = 1700
  // Monthly SEO Support 3 x 450 = 1350
  // Subtotal 7250, Tax 8% = 580.00, TOTAL 7830.00 USD
  const business = 'Harbor Pine Design Studio';
  const customer = 'Brightpath Dental Clinic';
  const items1 = 'Website Redesign | 1 | 4200\nBrand Identity Package | 2 | 850\nMonthly SEO Support | 3 | 450';

  await t.fill('business', business);
  await t.fill('customer', customer);
  await t.fill('currency', 'USD');
  await t.fill('taxRate', '8');
  await t.fill('items', items1);

  const vals = await t.page.evaluate(() => {
    const get = (n) => {
      const el = document.querySelector(`[name="${n}"]`);
      return el ? el.value : '(missing)';
    };
    return { business: get('business'), customer: get('customer'), currency: get('currency'), taxRate: get('taxRate'), items: get('items') };
  });
  t.note(`filled=${JSON.stringify(vals)}`);
  t.assert(vals.business === business, `business filled (got ${vals.business})`);
  t.assert(vals.customer === customer, `customer filled (got ${vals.customer})`);
  t.assert(vals.currency === 'USD', `currency filled USD (got ${vals.currency})`);
  t.assert(String(vals.taxRate) === '8', `taxRate filled 8 (got ${vals.taxRate})`);
  t.assert((vals.items || '').includes('Website Redesign'), 'items textarea filled with Website Redesign line');

  await t.clickButton(/Generate Quote/i);
  await t.page.waitForTimeout(500);
  const settled = await t.waitSettled(15000).catch(() => ({ kind: 'timeout' }));
  t.note(`settled1=${settled.kind}`);
  const out1 = await pollFor(/TOTAL:\s+USD 7,830\.00/);
  const combined1 = out1.replace(/\s+/g, ' ');
  t.note(`output1=${combined1.slice(0, 900)}`);
  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no error after Generate Quote (err="${err1}")`);
  t.assert(/QUOTE/.test(combined1), 'output is a QUOTE document');
  t.assert(combined1.includes(business), `output shows From: ${business}`);
  t.assert(combined1.includes(customer), `output shows To: ${customer}`);
  t.assert(combined1.includes('Website Redesign'), 'output lists Website Redesign line item');
  t.assert(combined1.includes('Brand Identity Package'), 'output lists Brand Identity Package line item');
  t.assert(combined1.includes('Monthly SEO Support'), 'output lists Monthly SEO Support line item');
  t.assert(combined1.includes('USD 4,200.00'), 'output shows Website line total USD 4,200.00');
  t.assert(combined1.includes('USD 1,700.00'), 'output shows Brand line total USD 1,700.00 (2 x 850)');
  t.assert(combined1.includes('USD 1,350.00'), 'output shows SEO line total USD 1,350.00 (3 x 450)');
  t.assert(combined1.includes('Subtotal: USD 7,250.00'), 'output Subtotal USD 7,250.00 (4200+1700+1350)');
  t.assert(combined1.includes('Tax (8%): USD 580.00'), 'output Tax (8%) USD 580.00');
  t.assert(combined1.includes('TOTAL:') && combined1.includes('USD 7,830.00'), 'output TOTAL USD 7,830.00 (7250 + 8% tax)');
  t.assert(/QUOTE total:\s*USD 7,830\.00/.test(combined1), 'meta shows QUOTE total USD 7,830.00');

  // Download the generated .txt quote and verify its file content semantically
  const clickedDl = await t.clickDownloadLink();
  t.assert(clickedDl, 'Download link clicked for generated quote');
  await t.page.waitForTimeout(800);
  const dl1 = await t.saveDownloads().catch(() => []);
  t.note(`downloads1=${JSON.stringify(dl1)}`);
  t.assert(dl1.length > 0, 'download captured via clickDownloadLink()+saveDownloads()');
  t.assert(dl1.every((d) => d.bytes > 0), 'download non-empty');
  if (dl1.length) {
    t.assert(/^quote-.*\.txt$/i.test(dl1[0].name), `download filename is quote-*.txt (got ${dl1[0].name})`);
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'quote-generator', dl1[0].name);
    let fileText = '';
    try { fileText = fs.readFileSync(dlPath, 'utf8'); } catch (e) { t.note(`read download failed: ${e.message} path=${dlPath}`); }
    t.note(`download text snippet=${fileText.slice(0, 600).replace(/\s+/g, ' ')}`);
    t.assert(fileText.length > 0, 'downloaded quote file readable and non-empty');
    t.assert(fileText.includes('QUOTE') && fileText.includes(customer), 'downloaded file contains QUOTE header and customer');
    t.assert(fileText.includes('Website Redesign') && fileText.includes('Brand Identity Package'), 'downloaded file lists custom line items');
    t.assert(fileText.includes('TOTAL:') && fileText.includes('USD 7,830.00'), 'downloaded file TOTAL USD 7,830.00 matches computed value');
  }

  // SECOND custom case to prove recalculation (not stale sample/output):
  // Logo Design 1 x 1200 = 1200; Flyer Design 4 x 150 = 600; Subtotal 1800; Tax 10% = 180; TOTAL 1980
  await t.fill('customer', 'Northwind Cafe');
  await t.fill('taxRate', '10');
  await t.fill('items', 'Logo Design | 1 | 1200\nFlyer Design | 4 | 150');
  await t.clickButton(/Generate Quote/i);
  await t.page.waitForTimeout(500);
  const out2 = await pollFor(/TOTAL:\s+USD 1,980\.00/);
  const combined2 = out2.replace(/\s+/g, ' ');
  t.note(`output2=${combined2.slice(0, 900)}`);
  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no error after second Generate Quote (err="${err2}")`);
  t.assert(combined2.includes('Northwind Cafe'), 'second case output shows new customer Northwind Cafe');
  t.assert(combined2.includes('Logo Design') && combined2.includes('USD 1,200.00'), 'second case lists Logo Design USD 1,200.00');
  t.assert(combined2.includes('Flyer Design') && combined2.includes('USD 600.00'), 'second case lists Flyer Design USD 600.00 (4 x 150)');
  t.assert(combined2.includes('Subtotal: USD 1,800.00'), 'second case Subtotal USD 1,800.00');
  t.assert(combined2.includes('Tax (10%): USD 180.00'), 'second case Tax (10%) USD 180.00');
  t.assert(combined2.includes('TOTAL:') && combined2.includes('USD 1,980.00'), 'second case TOTAL USD 1,980.00 (1800 + 10% tax)');
  t.assert(!combined2.includes('USD 7,830.00'), 'second case output is not stale (old total 7,830 gone)');
}
