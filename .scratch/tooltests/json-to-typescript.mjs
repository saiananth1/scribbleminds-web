import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.assert(/JSON to TypeScript/i.test(h), `heading is JSON to TypeScript (got: ${h.trim()})`);

  const hasInput = await t.page.locator('textarea[name="input"]').count();
  t.assert(hasInput > 0, 'JSON payload textarea present');
  const hasRoot = await t.page.locator('input[name="rootName"]').count();
  t.assert(hasRoot > 0, 'Root interface name input present');
  const hasAction = await t.page.getByRole('button', { name: /Generate Types/i }).count();
  t.assert(hasAction > 0, 'Generate Types button present');

  // Realistic customer payload: an e-commerce order with nested object + array of objects.
  const payload = {
    orderId: 48291,
    customerName: 'Priya Nair',
    isPaid: true,
    totalAmount: 249.5,
    currency: 'INR',
    items: [
      { sku: 'BK-001-INDIA', quantity: 2, price: 89.99 },
      { sku: 'MG-042-STEEL', quantity: 1, price: 69.52 },
    ],
    address: { city: 'Bengaluru', postalCode: '560001', country: 'India' },
    discountCode: null,
  };
  const raw = JSON.stringify(payload, null, 2);

  await t.fill('input', raw);
  await t.fill('rootName', 'CustomerOrder');
  t.note(`filled custom JSON len=${raw.length}, rootName=CustomerOrder`);

  // Verify the form actually holds our realistic values before running it.
  const filledRaw = await t.page.locator('textarea[name="input"]').inputValue().catch(() => '');
  t.assert(filledRaw.includes('BK-001-INDIA') && filledRaw.includes('Priya Nair'), 'form holds custom JSON payload');
  const filledRoot = await t.page.locator('input[name="rootName"]').inputValue().catch(() => '');
  t.assert(filledRoot === 'CustomerOrder', `rootName filled as CustomerOrder (got: ${filledRoot})`);

  // Dev-only Vite error overlay can intercept pointer events in the harness; dismiss it if present.
  const hadOverlay = await t.page.evaluate(() => !!document.querySelector('vite-error-overlay')).catch(() => false);
  if (hadOverlay) {
    t.note('dismissed vite-error-overlay intercepting clicks before Generate Types');
    await t.page.evaluate(() => document.querySelector('vite-error-overlay')?.remove()).catch(() => {});
  }
  await t.clickButton('Generate Types');

  // Poll for the rendered TypeScript (output placeholder can make waitSettled return early).
  try {
    await t.page.waitForFunction(() => {
      const el = document.querySelector('[data-wb-output]');
      const txt = el ? (el.textContent || '') : '';
      const err = document.querySelector('[data-wb-error]');
      return txt.includes('CustomerOrder') || (err && err.textContent && err.textContent.trim().length > 0 && !txt.includes('Enter input'));
    }, null, { timeout: 20000 });
  } catch (_) {}

  const errTxt = await t.page.locator('[data-wb-error]').textContent().catch(() => '');
  t.assert(!(errTxt || '').trim(), `no error after Generate Types (got: ${(errTxt || '').trim()})`);

  const outRaw = await t.page.locator('[data-wb-output]').textContent().catch(() => '');
  const output = (outRaw || '').trim();
  t.note(`output preview: ${output.slice(0, 500).replace(/\s+/g, ' ')}`);
  t.assert(output.length > 0, 'output text non-empty');
  t.assert(output.includes('export interface CustomerOrder'), 'output declares export interface CustomerOrder');
  t.assert(output.includes('orderId: number'), 'CustomerOrder.orderId typed number');
  t.assert(output.includes('customerName: string'), 'CustomerOrder.customerName typed string');
  t.assert(output.includes('isPaid: boolean'), 'CustomerOrder.isPaid typed boolean');
  t.assert(output.includes('totalAmount: number'), 'CustomerOrder.totalAmount typed number');
  t.assert(output.includes('currency: string'), 'CustomerOrder.currency typed string');
  t.assert(output.includes('items: ItemsItem[]'), 'CustomerOrder.items typed ItemsItem[]');
  t.assert(output.includes('address: Address'), 'CustomerOrder.address typed Address');
  t.assert(output.includes('discountCode: null'), 'CustomerOrder.discountCode typed null');
  t.assert(output.includes('export interface ItemsItem'), 'nested ItemsItem interface generated');
  t.assert(output.includes('sku: string'), 'ItemsItem.sku typed string');
  t.assert(output.includes('quantity: number'), 'ItemsItem.quantity typed number');
  t.assert(output.includes('price: number'), 'ItemsItem.price typed number');
  t.assert(output.includes('export interface Address'), 'nested Address interface generated');
  t.assert(output.includes('city: string'), 'Address.city typed string');
  t.assert(output.includes('postalCode: string'), 'Address.postalCode typed string');
  t.assert(output.includes('country: string'), 'Address.country typed string');
  // Values as strings must NOT leak into types (this is a type generator, not a formatter)
  t.assert(!output.includes('Priya Nair') && !output.includes('BK-001-INDIA'), 'output is types only, no raw values leaked');

  // Download verification
  const clicked = await t.clickDownloadLink();
  t.assert(clicked, 'download link clicked');
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'at least one download captured');
  t.assert(saved.some((d) => d.bytes > 0), 'download non-empty');
  t.assert(saved.some((d) => /customerorder\.d\.ts/i.test(d.name)), 'download named customerorder.d.ts');

  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'json-to-typescript', 'customerorder.d.ts');
  let fileText = '';
  try { fileText = fs.readFileSync(dlPath, 'utf8'); } catch (e) { t.note(`read download failed: ${e.message}`); }
  t.assert(fileText.length > 0, 'saved customerorder.d.ts non-empty on disk');
  t.assert(fileText.includes('export interface CustomerOrder'), 'download declares CustomerOrder interface');
  t.assert(fileText.includes('orderId: number') && fileText.includes('items: ItemsItem[]') && fileText.includes('address: Address'), 'download contains core field types');
  t.assert(fileText.includes('export interface ItemsItem') && fileText.includes('export interface Address'), 'download contains nested interfaces');
  t.assert(!fileText.includes('Priya Nair'), 'download contains types only, no raw customer value');
}
