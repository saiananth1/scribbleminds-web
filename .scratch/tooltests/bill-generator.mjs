import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.assert(/Simple Bill Generator|Bill Generator/i.test(h || ''), `heading is Simple Bill Generator: ${h}`);
  t.note(`heading=${h}`);

  for (const name of ['items', 'taxRate']) {
    const count = await t.page.locator(`[name="${name}"]`).count();
    t.assert(count > 0, `control present name=${name} count=${count}`);
  }
  const btnCount = await t.page.getByRole('button', { name: /Simple Bill Generator/i }).count();
  t.note(`primaryButtonCount=${btnCount}`);
  t.assert(btnCount > 0, `Simple Bill Generator primary button present count=${btnCount}`);

  // OWN realistic custom input (not Try sample alone)
  // Handmade Ceramic Mug 2 x 25.00 = 50.00
  // Organic Cotton Tote 3 x 10.50 = 31.50
  // Delivery 1 x 7.50 = 7.50
  // Subtotal $89.00 ; Tax 10% = $8.90 ; TOTAL $97.90
  const itemsText = 'Handmade Ceramic Mug | 2 | 25.00\nOrganic Cotton Tote | 3 | 10.50\nDelivery | 1 | 7.50';
  await t.fill('items', itemsText);
  await t.fill('taxRate', '10');

  const itemsVal = await t.page.locator('[name="items"]').inputValue().catch(() => '');
  const taxVal = await t.page.locator('[name="taxRate"]').inputValue().catch(() => '');
  t.assert(itemsVal.includes('Handmade Ceramic Mug'), `items field contains custom item value=${itemsVal.slice(0, 160)}`);
  t.assert(taxVal === '10', `taxRate field value=${taxVal}`);

  // Run the way a customer would: click primary action after filling
  if (btnCount > 0) {
    await t.clickButton(/Simple Bill Generator/i);
    await t.page.waitForTimeout(500);
  }

  // Poll until output reflects OUR custom input (avoid waitSettled false-positive on placeholder/default)
  let outText = '';
  const start = Date.now();
  while (Date.now() - start < 30000) {
    outText = (await t.outputText()) || '';
    if (!outText) {
      outText = (await t.page.locator('[data-wb-output]').textContent().catch(() => '')) || '';
    }
    if (outText.includes('Handmade Ceramic Mug') && outText.includes('$97.90')) break;
    const err = await t.errorText().catch(() => '');
    if (err) { t.note(`poll error=${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`output=${String(outText).slice(0, 800)}`);
  const finalErr = await t.errorText().catch(() => '');
  t.assert(!finalErr, `no tool error finalError=${finalErr}`);
  t.assert(String(outText).includes('BILL'), 'output contains BILL');
  t.assert(String(outText).includes('Handmade Ceramic Mug'), 'output contains Handmade Ceramic Mug');
  t.assert(String(outText).includes('Organic Cotton Tote'), 'output contains Organic Cotton Tote');
  t.assert(String(outText).includes('Delivery'), 'output contains Delivery');
  t.assert(String(outText).includes('$89.00'), 'output Subtotal $89.00 correct');
  t.assert(String(outText).includes('$8.90'), 'output Tax $8.90 correct (10% of 89.00)');
  t.assert(String(outText).includes('10.0%'), 'output Tax rate 10.0% correct');
  t.assert(String(outText).includes('TOTAL'), 'output contains TOTAL');
  t.assert(String(outText).includes('$97.90'), 'output TOTAL $97.90 correct');

  // Download verification
  const linkTexts = await t.page.evaluate(() =>
    [...document.querySelectorAll('a')].map((a) => (a.textContent || '').trim()).filter(Boolean)
  ).catch(() => []);
  t.note(`links=${JSON.stringify(linkTexts)}`);
  let clicked = await t.clickDownloadLink(/Download.*bill/i);
  if (!clicked) clicked = await t.clickDownloadLink(/Download/i);
  t.assert(clicked, 'download link clicked');
  const saved = await t.saveDownloads();
  t.note(`saved=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via harness');
  t.assert(saved[0] && saved[0].bytes > 0, `download non-empty bytes=${saved[0]?.bytes}`);
  t.assert(saved[0] && /bill\.txt$/i.test(saved[0].name || ''), `download is bill.txt name=${saved[0]?.name}`);

  if (saved[0]?.name) {
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'bill-generator', saved[0].name);
    let content = '';
    try { content = fs.readFileSync(dest, 'utf8'); } catch (e) { t.note(`read download failed ${e}`); }
    t.note(`downloadContent=${content.slice(0, 800)}`);
    t.assert(content.includes('BILL'), 'downloaded txt contains BILL');
    t.assert(content.includes('Handmade Ceramic Mug'), 'downloaded txt contains custom item');
    t.assert(content.includes('$89.00'), 'downloaded txt contains Subtotal $89.00');
    t.assert(content.includes('$97.90'), 'downloaded txt contains TOTAL $97.90');
  }
}
