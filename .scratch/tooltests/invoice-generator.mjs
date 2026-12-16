import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.assert(/invoice generator/i.test(h || ''), `heading is Invoice Generator: ${h}`);
  t.note(`heading=${h}`);

  // Controls present (workflow workbench fields)
  for (const name of ['business', 'customer', 'currency', 'taxRate', 'items']) {
    const count = await t.page.locator(`[name="${name}"]`).count();
    t.assert(count > 0, `control present name=${name} count=${count}`);
  }
  const genCount = await t.page.getByRole('button', { name: /Generate Invoice/i }).count();
  t.assert(genCount > 0, `Generate Invoice button present count=${genCount}`);

  // OWN realistic custom input (not Try sample)
  // Items: 2500*1 + 40*3 + 75*2 = 2770 subtotal; 7.5% tax = 207.75; total = 2977.75
  await t.fill('business', 'Maple Street Consulting');
  await t.fill('customer', 'Northwind Traders');
  await t.fill('currency', 'USD');
  await t.fill('taxRate', '7.5');
  await t.fill('items', 'Website Redesign | 1 | 2500\nHosting Setup | 3 | 40\nLogo Revisions | 2 | 75');

  // Verify fields actually took the values before submitting
  const bizVal = await t.page.locator('[name="business"]').inputValue();
  const custVal = await t.page.locator('[name="customer"]').inputValue();
  const taxVal = await t.page.locator('[name="taxRate"]').inputValue();
  t.assert(bizVal === 'Maple Street Consulting', `business field value=${bizVal}`);
  t.assert(custVal === 'Northwind Traders', `customer field value=${custVal}`);
  t.assert(taxVal === '7.5', `taxRate field value=${taxVal}`);

  // Primary action, as a customer would
  await t.clickButton(/Generate Invoice/i);
  await t.page.waitForTimeout(800);
  const settled = await t.waitSettled(15000);
  t.note(`settled kind=${settled.kind} error=${settled.error || ''}`);
  const out = settled.kind === 'output' ? (settled.output || '') : await t.outputText();
  const outText = out || (await t.page.locator('[data-wb-output]').textContent().catch(() => ''));
  t.note(`output=${String(outText).slice(0, 600)}`);
  t.assert(settled.kind !== 'error', `no tool error settled=${settled.kind}`);
  t.assert(String(outText).includes('INVOICE'), 'output contains INVOICE');
  t.assert(String(outText).includes('Maple Street Consulting'), 'output contains business name');
  t.assert(String(outText).includes('Northwind Traders'), 'output contains client name');
  t.assert(String(outText).includes('Website Redesign'), 'output contains first line item');
  t.assert(String(outText).includes('Hosting Setup'), 'output contains second line item');
  t.assert(String(outText).includes('USD 2,770.00'), 'output subtotal USD 2,770.00 correct');
  t.assert(String(outText).includes('207.75'), 'output tax USD 207.75 correct (7.5% of 2770)');
  t.assert(String(outText).includes('USD 2,977.75'), 'output TOTAL USD 2,977.75 correct');

  // Print/save affordance mentioned in instructions should appear for documents
  const printCount = await t.page.getByRole('button', { name: /Print \/ Save as PDF/i }).count();
  t.note(`printButtonCount=${printCount}`);
  t.assert(printCount > 0, 'Print / Save as PDF button present after generation');

  // Download link + captured file semantics
  const linkTexts = await t.page.evaluate(() =>
    [...document.querySelectorAll('a')].map((a) => (a.textContent || '').trim()).filter(Boolean)
  );
  t.note(`links=${JSON.stringify(linkTexts)}`);
  const clicked = await t.clickDownloadLink(/Download invoice/i);
  t.assert(clicked, 'download invoice link clicked');
  const saved = await t.saveDownloads();
  t.note(`saved=${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured via harness');
  t.assert(saved[0] && saved[0].bytes > 0, `download non-empty bytes=${saved[0]?.bytes}`);
  t.assert(saved[0] && /\.txt$/i.test(saved[0].name || ''), `download is invoice txt name=${saved[0]?.name}`);

  if (saved[0]?.name) {
    const dest = path.join(process.cwd(), '.scratch', 'downloads', 'invoice-generator', saved[0].name);
    let content = '';
    try { content = fs.readFileSync(dest, 'utf8'); } catch (e) { t.note(`read download failed ${e}`); }
    t.note(`downloadContent=${content.slice(0, 600)}`);
    t.assert(content.includes('USD 2,977.75'), 'downloaded txt contains TOTAL USD 2,977.75');
    t.assert(content.includes('Northwind Traders'), 'downloaded txt contains client');
  }
}
