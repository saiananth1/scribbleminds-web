import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.assert(/receipt generator/i.test(h || ''), `heading is Receipt Generator: ${h}`);
  t.note(`heading=${h}`);

  for (const name of ['business', 'customer', 'currency', 'taxRate', 'items']) {
    const count = await t.page.locator(`[name="${name}"]`).count();
    t.assert(count > 0, `control present name=${name} count=${count}`);
  }
  const genCount = await t.page.getByRole('button', { name: /Generate Receipt/i }).count();
  t.assert(genCount > 0, `Generate Receipt button present count=${genCount}`);

  // OWN realistic custom input (not Try sample)
  // Items: 42.50*2=85.00 + 18.75*3=56.25 => subtotal 141.25; 8% tax=11.30; total=152.55
  await t.fill('business', 'Maple Street Coffee Roasters');
  await t.fill('customer', 'Jordan Patel');
  await t.fill('currency', 'USD');
  await t.fill('taxRate', '8');
  await t.fill('items', 'Ceramic Pour-Over Set | 2 | 42.50\nOrganic House Beans 1lb | 3 | 18.75');

  const bizVal = await t.page.locator('[name="business"]').inputValue();
  const custVal = await t.page.locator('[name="customer"]').inputValue();
  const taxVal = await t.page.locator('[name="taxRate"]').inputValue();
  const itemsVal = await t.page.locator('[name="items"]').inputValue();
  t.assert(bizVal === 'Maple Street Coffee Roasters', `business field value=${bizVal}`);
  t.assert(custVal === 'Jordan Patel', `customer field value=${custVal}`);
  t.assert(taxVal === '8', `taxRate field value=${taxVal}`);
  t.assert(itemsVal.includes('Ceramic Pour-Over Set'), `items field contains first item value=${itemsVal.slice(0, 120)}`);

  await t.clickButton(/Generate Receipt/i);
  await t.page.waitForTimeout(800);
  const settled = await t.waitSettled(15000);
  t.note(`settled kind=${settled.kind} error=${settled.error || ''}`);
  const out = settled.kind === 'output' ? (settled.output || '') : await t.outputText();
  const outText = out || (await t.page.locator('[data-wb-output]').textContent().catch(() => ''));
  t.note(`output=${String(outText).slice(0, 600)}`);
  t.assert(settled.kind !== 'error', `no tool error settled=${settled.kind}`);
  t.assert(String(outText).includes('RECEIPT'), 'output contains RECEIPT');
  t.assert(String(outText).includes('Maple Street Coffee Roasters'), 'output contains merchant name');
  t.assert(String(outText).includes('Jordan Patel'), 'output contains customer name');
  t.assert(String(outText).includes('Ceramic Pour-Over Set'), 'output contains first line item');
  t.assert(String(outText).includes('Organic House Beans 1lb'), 'output contains second line item');
  t.assert(String(outText).includes('USD 141.25'), 'output subtotal USD 141.25 correct');
  t.assert(String(outText).includes('USD 11.30'), 'output tax USD 11.30 correct (8% of 141.25)');
  t.assert(String(outText).includes('USD 152.55'), 'output TOTAL USD 152.55 correct');

  const printCount = await t.page.getByRole('button', { name: /Print \/ Save as PDF/i }).count();
  t.note(`printButtonCount=${printCount}`);
  t.assert(printCount > 0, 'Print / Save as PDF button present after generation');

  const linkTexts = await t.page.evaluate(() =>
    [...document.querySelectorAll('a')].map((a) => (a.textContent || '').trim()).filter(Boolean)
  );
  t.note(`links=${JSON.stringify(linkTexts)}`);
  let clicked = await t.clickDownloadLink(/Download receipt/i);
  if (!clicked) clicked = await t.clickDownloadLink(/Download/i);
  t.assert(clicked, 'download receipt link clicked');
  const saved = await t.saveDownloads();
  t.note(`saved=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via harness');
  t.assert(saved[0] && saved[0].bytes > 0, `download non-empty bytes=${saved[0]?.bytes}`);
  t.assert(saved[0] && /\.txt$/i.test(saved[0].name || ''), `download is receipt txt name=${saved[0]?.name}`);
  t.assert(saved[0] && /^receipt-/i.test(saved[0].name || ''), `download filename starts receipt- name=${saved[0]?.name}`);

  if (saved[0]?.name) {
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'receipt-generator', saved[0].name);
    let content = '';
    try { content = fs.readFileSync(dest, 'utf8'); } catch (e) { t.note(`read download failed ${e}`); }
    t.note(`downloadContent=${content.slice(0, 600)}`);
    t.assert(content.includes('RECEIPT'), 'downloaded txt contains RECEIPT');
    t.assert(content.includes('USD 152.55'), 'downloaded txt contains TOTAL USD 152.55');
    t.assert(content.includes('Jordan Patel'), 'downloaded txt contains customer');
    t.assert(content.includes('Maple Street Coffee Roasters'), 'downloaded txt contains merchant');
  }
}
