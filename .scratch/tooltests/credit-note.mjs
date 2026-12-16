import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/credit note/i.test(h), `heading mentions Credit Note: ${h.trim()}`);

  // Verify primary controls present
  const hasBuild = await t.page.getByRole('button', { name: /Build Credit Note/i }).count();
  t.assert(hasBuild > 0, 'Build Credit Note button present');

  const fieldInfo = await t.page.evaluate(() => {
    const els = [...document.querySelectorAll('input, textarea, select')];
    return els.map((el) => ({
      tag: el.tagName,
      type: el.getAttribute('type') || '',
      name: el.getAttribute('name') || '',
      id: el.id || '',
      placeholder: el.getAttribute('placeholder') || '',
      aria: el.getAttribute('aria-label') || '',
    }));
  });
  t.note(`fields: ${JSON.stringify(fieldInfo)}`);
  t.assert(fieldInfo.some((f) => f.name === 'business' || f.id === 'business'), 'business/issuer field present');
  t.assert(fieldInfo.some((f) => f.name === 'customer' || f.id === 'customer'), 'customer/client field present');
  t.assert(fieldInfo.some((f) => f.name === 'currency' || f.id === 'currency'), 'currency field present');
  t.assert(fieldInfo.some((f) => f.name === 'items' || f.id === 'items'), 'items field present');

  // Custom realistic input (unique values, NOT the sample)
  const issuer = 'Brightpath Consulting Ltd';
  const client = 'Harbor & Pine Retail Co';
  const currency = 'EUR';
  // 2 * 450 = 900 ; 1 * 75.50 = 75.50 ; TOTAL = 975.50
  const items = 'Damaged Laptop Refund | 2 | 450\nExpedited Shipping Credit | 1 | 75.50';

  // Fill via harness helper by name attr; fall back to id/label locators if needed
  try { await t.fill('business', issuer); } catch (e) { t.note(`fill business failed: ${e.message}`); }
  try { await t.fill('customer', client); } catch (e) { t.note(`fill customer failed: ${e.message}`); }
  try { await t.fill('currency', currency); } catch (e) { t.note(`fill currency failed: ${e.message}`); }
  try { await t.fill('items', items); } catch (e) { t.note(`fill items failed: ${e.message}`); }

  // Verify values actually landed; fallback fill by placeholder/label if not
  const vals = await t.page.evaluate(() => {
    const get = (k) => {
      const el = document.querySelector(`[name="${k}"], #${k}`) || document.querySelector(`[data-field="${k}"]`);
      return el ? (el.value || el.textContent || '') : '';
    };
    return { business: get('business'), customer: get('customer'), currency: get('currency'), items: get('items') };
  });
  t.note(`values after fill: ${JSON.stringify(vals)}`);

  if (!String(vals.business).includes('Brightpath')) {
    // fallback: fill first text inputs in order business, customer, currency ; textarea for items
    const texts = t.page.locator('input[type="text"], input:not([type])');
    const n = await texts.count();
    t.note(`fallback text input count ${n}`);
    if (n >= 3) {
      await texts.nth(0).fill(issuer);
      await texts.nth(1).fill(client);
      await texts.nth(2).fill(currency);
    }
  }
  if (!String(vals.items).includes('Damaged Laptop')) {
    try { await t.page.locator('textarea').first().fill(items); } catch (e) { t.note(`fallback textarea fill failed: ${e.message}`); }
  }

  const vals2 = await t.page.evaluate(() => {
    const get = (k) => {
      const el = document.querySelector(`[name="${k}"], #${k}`);
      return el ? (el.value || '') : '';
    };
    return { business: get('business'), customer: get('customer'), currency: get('currency'), items: get('items') };
  });
  t.note(`values after fallback check: ${JSON.stringify(vals2)}`);

  // Run the tool the way a customer would
  await t.clickButton(/Build Credit Note/i);

  // Poll until output reflects OUR custom input (avoid placeholder false-positive)
  let output = '';
  let pageText = '';
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    output = await t.outputText().catch(() => '');
    pageText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    const combined = output + '\n' + pageText;
    if (combined.includes('Brightpath Consulting Ltd') && combined.includes('975.50')) break;
    // also check for error early
    const err = await t.errorText().catch(() => '');
    if (err && Date.now() > deadline - 20000) { t.note(`error seen: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`output(first 800): ${(output || '').slice(0, 800)}`);
  t.assert(output.length > 0 || pageText.includes('CREDIT NOTE'), 'output produced after Build Credit Note');

  const combined = output + '\n' + pageText;
  t.assert(combined.includes('CREDIT NOTE'), 'output contains CREDIT NOTE title');
  t.assert(combined.includes('Brightpath Consulting Ltd'), 'output contains custom issuer Brightpath Consulting Ltd');
  t.assert(combined.includes('Harbor & Pine Retail Co'), 'output contains custom client Harbor & Pine Retail Co');
  t.assert(combined.includes('Damaged Laptop Refund'), 'output contains Damaged Laptop Refund item');
  t.assert(combined.includes('Expedited Shipping Credit'), 'output contains Expedited Shipping Credit item');
  t.assert(combined.includes('975.50'), 'output contains correct TOTAL 975.50 (2x450 + 75.50)');
  t.assert(combined.includes('EUR 975.50') || combined.includes('EUR'), 'output uses EUR currency');

  const errText = await t.errorText().catch(() => '');
  t.assert(!errText, `no tool error shown${errText ? ': ' + errText : ''}`);

  // Download verification if a download link exists
  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink: ${clicked}`);
  let saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);

  if (clicked || saved.length > 0) {
    t.assert(saved.length > 0, 'download captured via clickDownloadLink');
    t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
    // Read first downloaded file and verify semantic content
    if (saved.length > 0 && saved[0].name && saved[0].name !== 'unknown') {
      const dest = path.join(process.cwd(), '.scratch', 'downloads', 'credit-note', saved[0].name);
      try {
        const content = fs.readFileSync(dest, 'utf8');
        t.note(`download content(first 800): ${content.slice(0, 800)}`);
        t.assert(content.includes('CREDIT NOTE'), 'download contains CREDIT NOTE');
        t.assert(content.includes('Brightpath Consulting Ltd'), 'download contains custom issuer');
        t.assert(content.includes('Harbor & Pine Retail Co'), 'download contains custom client');
        t.assert(content.includes('Damaged Laptop Refund'), 'download contains Damaged Laptop item');
        t.assert(content.includes('975.50'), 'download contains correct TOTAL 975.50');
      } catch (e) {
        t.note(`could not read download file ${dest}: ${e.message}`);
        // If file unreadable but bytes>0, output assertions already cover semantics
        t.assert(saved[0].bytes > 0, 'download non-empty (file read fallback)');
      }
    }
  } else {
    t.note('no download link found; relying on on-page output assertions');
    // Download-less output is acceptable if output verified above; note it
    t.assert(output.includes('975.50'), 'on-page output verified in lieu of download');
  }
}
