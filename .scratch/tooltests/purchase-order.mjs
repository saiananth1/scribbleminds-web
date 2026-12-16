import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(h && /purchase order/i.test(h), `page heading is Purchase Order: ${h}`);

  const btnCount = await t.page.getByRole('button', { name: /Build Purchase Order/i }).count();
  t.assert(btnCount > 0, 'primary "Build Purchase Order" button present');

  const fieldNames = await t.page.evaluate(() =>
    [...document.querySelectorAll('[data-wb-field]')].map((e) => e.name)
  );
  t.note(`fields: ${fieldNames.join(',')}`);
  for (const f of ['business', 'customer', 'currency', 'items']) {
    t.assert(fieldNames.includes(f), `field present: ${f}`);
  }

  // Own realistic customer input (distinct from defaults Buyer Corp / Vendor Supply Co / USD
  // and from sample Monitor Stand / Desk Lamp)
  const buyer = 'Summit Office Supplies Ltd';
  const supplier = 'Innovative Tech Distributors GmbH';
  const currency = 'EUR';
  const itemsText = [
    'Ergonomic Office Chair | 12 | 149.50',
    'Standing Desk Frame | 4 | 320',
    'USB-C Docking Station | 25 | 89.99',
  ].join('\n');
  // Expected: 12*149.50=1794.00, 4*320=1280.00, 25*89.99=2249.75, TOTAL=5323.75

  await t.fill('business', buyer);
  await t.fill('customer', supplier);
  await t.fill('currency', currency);
  await t.fill('items', itemsText);

  await t.clickButton(/Build Purchase Order/i);

  // Poll until output reflects OUR custom input (waitSettled could false-positive on default auto-run)
  let output = '';
  for (let i = 0; i < 40; i++) {
    output = await t.outputText();
    if (
      output.includes(buyer) &&
      output.includes(supplier) &&
      output.includes('Ergonomic Office Chair') &&
      output.includes('EUR 5,323.75')
    ) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output preview: ${output.slice(0, 600)}`);

  t.assert(output.includes('PURCHASE ORDER'), 'output contains PURCHASE ORDER title');
  t.assert(output.includes(buyer), `output contains custom buyer: ${buyer}`);
  t.assert(output.includes(supplier), `output contains custom supplier: ${supplier}`);
  t.assert(output.includes('Ergonomic Office Chair'), 'output contains custom item: Ergonomic Office Chair');
  t.assert(output.includes('Standing Desk Frame'), 'output contains custom item: Standing Desk Frame');
  t.assert(output.includes('USB-C Docking Station'), 'output contains custom item: USB-C Docking Station');
  t.assert(output.includes('EUR 1,794.00'), 'line total Ergonomic Office Chair EUR 1,794.00 (12 x 149.50)');
  t.assert(output.includes('EUR 1,280.00'), 'line total Standing Desk Frame EUR 1,280.00 (4 x 320)');
  t.assert(output.includes('EUR 2,249.75'), 'line total USB-C Docking Station EUR 2,249.75 (25 x 89.99)');
  t.assert(output.includes('EUR 5,323.75'), 'TOTAL EUR 5,323.75 correct');

  const err = await t.errorText();
  t.assert(!err, `no tool error (got: ${err || 'none'})`);

  // Download the generated .txt PO as a customer would
  const clicked = await t.clickDownloadLink(/Download purchase-order/i);
  t.assert(clicked, 'download link for purchase-order txt clicked');
  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, 'at least one download captured');
  const poDl = dl.find((d) => /purchase-order-.*\.txt/i.test(d.name) && d.bytes > 0);
  t.assert(!!poDl, `purchase-order .txt download non-empty: ${JSON.stringify(dl)}`);

  if (poDl) {
    // Verify downloaded file content semantically (txt magic is 'data' in harness)
    try {
      const dest = path.join(process.cwd(), '.scratch', 'downloads', 'purchase-order', poDl.name);
      const content = fs.readFileSync(dest, 'utf8');
      t.note(`download content preview: ${content.slice(0, 400)}`);
      t.assert(content.includes('PURCHASE ORDER'), 'downloaded txt contains PURCHASE ORDER');
      t.assert(content.includes(buyer), 'downloaded txt contains custom buyer');
      t.assert(content.includes(supplier), 'downloaded txt contains custom supplier');
      t.assert(content.includes('EUR 5,323.75'), 'downloaded txt contains TOTAL EUR 5,323.75');
      t.assert(content.includes('USB-C Docking Station'), 'downloaded txt contains custom item');
    } catch (e) {
      t.assert(false, `could not read downloaded file: ${String(e).slice(0, 200)}`);
    }
  }
}
