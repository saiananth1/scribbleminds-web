import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = await t.heading();
  t.note(`heading=${heading}`);
  t.assert(/packing slip/i.test(heading || ''), `heading mentions Packing Slip: ${heading}`);

  // Verify primary controls present
  const buildBtnCount = await t.page.getByRole('button', { name: /Build Packing Slip/i }).count();
  t.assert(buildBtnCount > 0, `Build Packing Slip button present (count=${buildBtnCount})`);

  // Inspect fields for debugging
  const fieldInfo = await t.page.evaluate(() => {
    const els = [...document.querySelectorAll('input, textarea, select')];
    return els.map((el) => `${el.tagName} name=${el.getAttribute('name') || ''} id=${el.id || ''} placeholder=${el.getAttribute('placeholder') || ''} type=${el.getAttribute('type') || ''} label=${(el.closest('label')?.textContent || '').trim().slice(0, 80)}`);
  }).catch(() => []);
  t.note(`fields: ${JSON.stringify(fieldInfo)}`);

  // --- Custom realistic primary use case ---
  // Shipper, Recipient, items lines "Item | Qty | RefPrice"
  const shipper = 'Bluepeak Outfitters Warehouse';
  const recipient = 'Harborview Retail Group - Seattle';
  const itemsText = [
    'Ceramic Trail Mug | 12 | 0',
    'Organic Cotton Tee | 7 | 0',
    'Insulated Bottle | 5 | 0',
  ].join('\n');
  const expectedTotalUnits = 12 + 7 + 5; // 24

  // Try harness fill by name first; fall back to label/id locators if needed
  let filled = true;
  try {
    await t.fill('business', shipper);
    await t.fill('customer', recipient);
    await t.fill('items', itemsText);
  } catch (e) {
    filled = false;
    t.note(`t.fill by name failed: ${String(e).slice(0, 300)}; trying fallbacks`);
    // Fallback: first two text inputs are shipper/recipient in registry order; first textarea is items
    try {
      const inputs = t.page.locator('input[type="text"], input:not([type])');
      // Use evaluate-based fill via locators count
      if (await inputs.count() >= 2) {
        await inputs.nth(0).fill(shipper);
        await inputs.nth(1).fill(recipient);
      }
      await t.page.locator('textarea').first().fill(itemsText);
      filled = true;
    } catch (e2) {
      t.note(`fallback fill failed: ${String(e2).slice(0, 300)}`);
    }
  }
  t.assert(filled, 'filled shipper/recipient/items with custom values');

  // Verify the form actually holds our values before running (guards against false-positive placeholder)
  const held = await t.page.evaluate(() => {
    const vals = [...document.querySelectorAll('input, textarea')].map((el) => el.value || '');
    return vals.join('\n---\n');
  }).catch(() => '');
  t.note(`held values: ${held.slice(0, 500)}`);
  t.assert(held.includes('Bluepeak Outfitters'), 'shipper value held in form');
  t.assert(held.includes('Harborview Retail'), 'recipient value held in form');
  t.assert(held.includes('Ceramic Trail Mug'), 'items value held in form');

  // Run the tool the way a customer would
  await t.clickButton(/Build Packing Slip/i);

  // Poll until output reflects OUR custom input (not placeholder/sample)
  let output = '';
  let lastAll = '';
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    // t.waitSettled-style checks but require custom content
    try { output = await t.outputText(); } catch { output = ''; }
    if (!output) {
      output = await t.page.evaluate(() => {
        const out = document.querySelector('[data-wb-output]');
        return out ? (out.textContent || '').trim() : '';
      }).catch(() => '');
    }
    lastAll = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    const combined = `${output}\n${lastAll}`;
    if (combined.includes('Bluepeak Outfitters') && combined.includes(`Total Units: ${expectedTotalUnits}`)) {
      break;
    }
    // also stop early on visible error
    const err = await t.errorText().catch(() => '');
    if (err && Date.now() > deadline - 25000) {
      // give it a little time; error text may be alert region empty
    }
    await t.page.waitForTimeout(500);
  }
  t.note(`output(first 1200)=${output.slice(0, 1200)}`);
  const bodyText = lastAll || output;
  const combined = `${output}\n${bodyText}`;

  t.assert(/PACKING SLIP/.test(combined), 'output contains PACKING SLIP title');
  t.assert(combined.includes('Bluepeak Outfitters Warehouse'), 'output contains custom shipper Bluepeak Outfitters Warehouse');
  t.assert(combined.includes('Harborview Retail Group'), 'output contains custom recipient Harborview Retail Group');
  t.assert(combined.includes('Ceramic Trail Mug'), 'output contains Ceramic Trail Mug item');
  t.assert(combined.includes('Organic Cotton Tee'), 'output contains Organic Cotton Tee item');
  t.assert(combined.includes('Insulated Bottle'), 'output contains Insulated Bottle item');
  t.assert(combined.includes(`Total Units: ${expectedTotalUnits}`), `output contains Total Units: ${expectedTotalUnits} (12+7+5)`);
  // Packing slips intentionally omit prices per code/docs; ensure no TOTAL money line is required
  // (not asserting absence strictly, just note)
  t.note(`has TOTAL money line: ${/TOTAL:/.test(combined)}`);

  // Download verification
  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink=${clicked}`);
  await t.page.waitForTimeout(1000);
  let saved = await t.saveDownloads();
  t.note(`downloads=${JSON.stringify(saved)}`);

  if (!saved.length) {
    // Try clicking any download link explicitly and re-save
    await t.page.waitForTimeout(500);
    saved = await t.saveDownloads();
    t.note(`downloads retry=${JSON.stringify(saved)}`);
  }

  t.assert(saved.length > 0, `download captured via clickDownloadLink (count=${saved.length})`);
  if (saved.length) {
    const d0 = saved[0];
    t.assert(d0.bytes > 0, `download non-empty bytes=${d0.bytes} name=${d0.name} magic=${d0.magic}`);
    t.assert(/packing-slip.*\.txt/i.test(d0.name) || /\.txt$/i.test(d0.name), `download filename looks like packing-slip txt: ${d0.name}`);

    // Read saved file content semantically
    try {
      const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'packing-slip', d0.name);
      const content = fs.readFileSync(dlPath, 'utf8');
      t.note(`download content(first 800)=${content.slice(0, 800)}`);
      t.assert(content.includes('PACKING SLIP'), 'download txt contains PACKING SLIP');
      t.assert(content.includes('Bluepeak Outfitters Warehouse'), 'download txt contains custom shipper');
      t.assert(content.includes('Harborview Retail Group'), 'download txt contains custom recipient');
      t.assert(content.includes('Ceramic Trail Mug'), 'download txt contains Ceramic Trail Mug');
      t.assert(content.includes(`Total Units: ${expectedTotalUnits}`), `download txt contains Total Units: ${expectedTotalUnits}`);
    } catch (e) {
      t.note(`could not read download file: ${String(e).slice(0, 300)}`);
      // If bytes>0 already asserted, file-content read failure in test script is harness-usage issue - mark assert
      t.assert(false, `download file readable for content check: ${String(e).slice(0, 200)}`);
    }
  }
}
