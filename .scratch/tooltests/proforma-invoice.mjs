import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = await t.heading();
  t.note(`heading=${heading}`);
  t.assert(/proforma invoice/i.test(heading || ''), `heading mentions Proforma Invoice: ${heading}`);

  // Controls present (workflow workbench fields by name)
  for (const name of ['business', 'customer', 'currency', 'items']) {
    const count = await t.page.locator(`[name="${name}"]`).count();
    t.assert(count > 0, `control present name=${name} count=${count}`);
  }
  const buildCount = await t.page.getByRole('button', { name: /Build Proforma/i }).count();
  t.assert(buildCount > 0, `Build Proforma button present count=${buildCount}`);

  const labels = await t.page.evaluate(() => [...document.querySelectorAll('label')].map((l) => (l.textContent || '').trim()));
  t.note(`labels=${JSON.stringify(labels)}`);
  t.assert(labels.some((x) => /seller/i.test(x)), 'Seller label present');
  t.assert(labels.some((x) => /buyer/i.test(x)), 'Buyer label present');
  t.assert(labels.some((x) => /line items/i.test(x)), 'Line items label present');

  // OWN realistic custom input (not Try sample)
  // Seller / Buyer / EUR
  // Organic Cotton T-Shirts: 120 * 8.5 = 1020.00
  // Denim Jeans Batch: 45 * 22 = 990.00
  // TOTAL: EUR 2,010.00
  const seller = 'Nordic Textiles Export AS';
  const buyer = 'Harbour Retail GmbH';
  const itemsText = [
    'Organic Cotton T-Shirts | 120 | 8.5',
    'Denim Jeans Batch | 45 | 22',
  ].join('\n');

  await t.fill('business', seller);
  await t.fill('customer', buyer);
  await t.fill('currency', 'EUR');
  await t.fill('items', itemsText);

  // Verify fields held our values before submitting (guards false-positive placeholder)
  const bizVal = await t.page.locator('[name="business"]').inputValue().catch(() => '');
  const custVal = await t.page.locator('[name="customer"]').inputValue().catch(() => '');
  const currVal = await t.page.locator('[name="currency"]').inputValue().catch(() => '');
  const itemsVal = await t.page.locator('[name="items"]').inputValue().catch(() => '');
  t.note(`held business=${bizVal} customer=${custVal} currency=${currVal} items=${itemsVal}`);
  t.assert(bizVal === seller, `business field value=${bizVal}`);
  t.assert(custVal === buyer, `customer field value=${custVal}`);
  t.assert(currVal === 'EUR', `currency field value=${currVal}`);
  t.assert(itemsVal.includes('Organic Cotton T-Shirts'), 'items field holds custom line');

  // Primary action, as a customer would
  await t.clickButton(/Build Proforma/i);

  // Poll until output reflects OUR custom input (waitSettled can false-positive on placeholder)
  let output = '';
  let bodyText = '';
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    output = await t.outputText().catch(() => '');
    if (!output) {
      output = await t.page.evaluate(() => {
        const out = document.querySelector('[data-wb-output]');
        return out ? (out.textContent || '').trim() : '';
      }).catch(() => '');
    }
    bodyText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    const combined = `${output}\n${bodyText}`;
    if (combined.includes('Nordic Textiles Export AS') && combined.includes('EUR 2,010.00')) break;
    const err = await t.errorText().catch(() => '');
    if (err) { t.note(`error during poll: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  // Also try waitSettled as a check for error state (non-blocking semantics already polled)
  const settled = await t.waitSettled(8000).catch(() => ({ kind: 'timeout' }));
  t.note(`settled kind=${settled.kind} error=${settled.error || ''} outputStart=${String(output).slice(0, 400)}`);
  t.assert(settled.kind !== 'error', `no tool error settled=${settled.kind} ${settled.error || ''}`);

  if (!output) output = await t.outputText().catch(() => '');
  bodyText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  const combined = `${output}\n${bodyText}`;
  t.note(`output=${String(output).slice(0, 1200)}`);
  t.note(`bodySnippet=${String(bodyText).slice(0, 1200)}`);

  t.assert(/PROFORMA INVOICE/.test(combined), 'output contains PROFORMA INVOICE title');
  t.assert(combined.includes(seller), 'output contains custom seller Nordic Textiles Export AS');
  t.assert(combined.includes(buyer), 'output contains custom buyer Harbour Retail GmbH');
  t.assert(combined.includes('Organic Cotton T-Shirts'), 'output contains Organic Cotton T-Shirts line');
  t.assert(combined.includes('Denim Jeans Batch'), 'output contains Denim Jeans Batch line');
  t.assert(combined.includes('EUR 1,020.00'), 'output line total EUR 1,020.00 correct (120 x 8.5)');
  t.assert(combined.includes('EUR 990.00'), 'output line total EUR 990.00 correct (45 x 22)');
  t.assert(combined.includes('TOTAL: EUR 2,010.00'), 'output TOTAL: EUR 2,010.00 correct (1020+990)');
  t.assert(combined.includes('EUR'), 'output contains EUR currency');

  // Note Print affordance if present (not required for pass)
  const printCount = await t.page.getByRole('button', { name: /Print/i }).count();
  t.note(`printButtonCount=${printCount}`);

  // Download verification
  const clicked = await t.clickDownloadLink(/Download/i);
  t.note(`clickDownloadLink=${clicked}`);
  t.assert(clicked, 'download link clicked');
  await t.page.waitForTimeout(1000);
  let saved = await t.saveDownloads();
  t.note(`saved=${JSON.stringify(saved)}`);
  if (!saved.length) {
    await t.page.waitForTimeout(500);
    saved = await t.saveDownloads();
    t.note(`saved retry=${JSON.stringify(saved)}`);
  }
  t.assert(saved.length > 0, `download captured via harness count=${saved.length}`);
  if (saved.length) {
    const d0 = saved[0];
    t.assert(d0.bytes > 0, `download non-empty bytes=${d0.bytes} name=${d0.name} magic=${d0.magic}`);
    t.assert(/proforma-invoice.*\.txt/i.test(d0.name || ''), `download filename proforma-invoice txt: ${d0.name}`);
    try {
      const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'proforma-invoice', d0.name);
      const content = fs.readFileSync(dlPath, 'utf8');
      t.note(`downloadContent=${content.slice(0, 800)}`);
      t.assert(content.includes('PROFORMA INVOICE'), 'download txt contains PROFORMA INVOICE');
      t.assert(content.includes(seller), 'download txt contains custom seller');
      t.assert(content.includes(buyer), 'download txt contains custom buyer');
      t.assert(content.includes('Organic Cotton T-Shirts'), 'download txt contains Organic Cotton T-Shirts');
      t.assert(content.includes('EUR 2,010.00'), 'download txt contains TOTAL EUR 2,010.00');
      t.assert(content.includes('TOTAL:'), 'download txt contains TOTAL line');
    } catch (e) {
      t.note(`read download failed ${String(e).slice(0, 300)}`);
      t.assert(false, `download file readable for content check: ${String(e).slice(0, 200)}`);
    }
  }
}
