export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.assert(/URL Cleaner/i.test(h), `heading is URL Cleaner: "${h.trim()}"`);

  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount >= 1, `at least one textarea input present (count=${textareaCount})`);

  const buttons = await t.page.evaluate(() =>
    [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean)
  ).catch(() => []);
  t.note(`buttons: ${buttons.join(' | ')}`);
  t.assert(
    buttons.some((b) => /URL Cleaner/i.test(b) || /clean/i.test(b)),
    `primary clean button present among: ${buttons.join(', ')}`
  );

  const customUrl =
    'https://shop.example.com/products/wireless-headphones?utm_source=newsletter&utm_campaign=spring42&gclid=AbC123xyz&fbclid=XyZ99abc&color=midnight-blue&size=large&mc_cid=deadbeef42';
  const expected =
    'https://shop.example.com/products/wireless-headphones?color=midnight-blue&size=large';

  // Fill by field name 'input' (registry id), fall back to first textarea
  try {
    await t.fill('input', customUrl);
  } catch (e) {
    t.note(`fill('input') failed (${e.message}), trying first textarea`);
    await t.fillFirstTextarea(customUrl);
  }

  const val = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(val === customUrl, `textarea holds custom URL (len=${val.length})`);

  // Run the way a customer would: click primary action
  let clicked = false;
  for (const pat of [/URL Cleaner/i, /Clean/i, /Strip/i]) {
    try {
      const btn = t.page.getByRole('button', { name: pat }).first();
      if (await btn.count()) {
        await btn.click();
        clicked = true;
        t.note(`clicked button matching ${pat}`);
        break;
      }
    } catch (e) {
      t.note(`click ${pat} failed: ${e.message}`);
    }
  }
  t.assert(clicked, 'clicked primary URL Cleaner button');

  // Poll until output reflects OUR custom input (not placeholder/sample)
  let output = '';
  let bodyText = '';
  for (let i = 0; i < 30; i++) {
    await t.page.waitForTimeout(500);
    output = (await t.outputText().catch(() => '')) || '';
    bodyText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    const combined = `${output}\n${bodyText}`;
    if (combined.includes('wireless-headphones') && combined.includes('color=midnight-blue')) break;
    // Also break if error appears, to report it
    const err = await t.errorText().catch(() => '');
    if (err) break;
  }
  t.note(`outputText: ${output.slice(0, 500)}`);
  const errText = await t.errorText().catch(() => '');
  t.assert(!errText, `no tool error (error="${errText.slice(0, 200)}")`);

  const combined = `${output}\n${bodyText}`;
  t.assert(output.includes(expected), `output contains expected cleaned URL exactly: ${expected} | got: ${output.slice(0, 300)}`);
  t.assert(combined.includes('color=midnight-blue') && combined.includes('size=large'), 'non-tracking params color & size preserved');
  t.assert(!output.includes('utm_source') && !output.includes('utm_campaign'), 'output free of utm_source/utm_campaign');
  t.assert(!output.includes('gclid') && !output.includes('fbclid') && !output.includes('mc_cid'), 'output free of gclid/fbclid/mc_cid');
  // Meta line: removed count listing
  t.assert(/Removed\s+5\s+tracking/i.test(combined), `meta reports Removed 5 tracking parameters (searched body)`);

  // If a download link exists, exercise it; not required for text tool
  const dlClicked = await t.clickDownloadLink().catch(() => false);
  if (dlClicked) {
    const saved = await t.saveDownloads().catch(() => []);
    t.note(`downloads: ${JSON.stringify(saved)}`);
  }
}
