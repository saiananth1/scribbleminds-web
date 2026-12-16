export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/xml validator/i.test(h || ''), `heading is XML Validator: ${h}`);

  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount >= 1, `at least one textarea input present (count=${textareaCount})`);

  const btnCount = await t.page.getByRole('button', { name: /xml validator/i }).count();
  t.assert(btnCount >= 1, `primary XML Validator button present (count=${btnCount})`);

  async function bodyText() {
    return t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  }
  async function pollFor(needle, timeoutMs = 15000) {
    const start = Date.now();
    let lastOut = '';
    let lastBody = '';
    while (Date.now() - start < timeoutMs) {
      lastOut = await t.outputText();
      lastBody = await bodyText();
      if ((lastOut && lastOut.includes(needle)) || lastBody.includes(needle)) {
        return { found: true, out: lastOut, body: lastBody };
      }
      await t.page.waitForTimeout(400);
    }
    return { found: false, out: lastOut, body: lastBody };
  }

  // 1) Custom VALID XML (unique marker INV-QA-8471, not the sample)
  const validXml = '<invoice id="INV-QA-8471"><customer>Acme Publishing QA</customer><item sku="xml-order-8471" qty="3">Widget</item><total currency="EUR">42.50</total></invoice>';
  await t.fillFirstTextarea(validXml);
  const filledValid = await t.page.locator('textarea').first().inputValue();
  t.assert(filledValid.includes('INV-QA-8471'), 'custom valid XML entered in textarea');

  await t.clickButton(/xml validator/i);
  let r1 = await pollFor('No mismatched or unclosed tags found');
  t.note(`valid poll found=${r1.found} out=${JSON.stringify((r1.out || '').slice(0, 300))}`);
  if (!r1.found) {
    // also accept well-formed phrasing in body
    r1 = await pollFor('well-formed', 5000);
    t.note(`valid poll2 found=${r1.found} out=${JSON.stringify((r1.out || '').slice(0, 300))}`);
  }
  t.assert(r1.found, 'custom valid XML reported as well-formed / no mismatched tags');
  const body1 = r1.body || await bodyText();
  t.assert(/well-formed/i.test(body1) && /no mismatched/i.test(body1), 'valid result semantics: well-formed + no mismatched/unclosed in page text');

  // 2) Custom INVALID XML with unique mismatched tag -> must be flagged specifically
  const invalidXml = '<invoice-8471><customer>Acme Publishing QA</client></invoice-8471>';
  await t.fillFirstTextarea(invalidXml);
  const filledInvalid = await t.page.locator('textarea').first().inputValue();
  t.assert(filledInvalid.includes('</client>'), 'custom invalid XML entered in textarea');

  await t.clickButton(/xml validator/i);
  let r2 = await pollFor('Mismatched closing tag </client>');
  t.note(`invalid poll found=${r2.found} out=${JSON.stringify((r2.out || '').slice(0, 300))} bodySnippet=${JSON.stringify((r2.body || '').slice(-500))}`);
  t.assert(r2.found, 'custom invalid XML flagged: Mismatched closing tag </client> (proves output reflects custom input)');
  const body2 = r2.body || await bodyText();
  t.assert(/not well-formed|mismatched/i.test(body2), 'invalid result semantics: not well-formed / mismatched in page text');

  // 3) Back to a different custom VALID XML (self-closing + declaration) -> valid again
  const validXml2 = '<?xml version="1.0" encoding="UTF-8"?><shipment-8471><carrier>QA Post</carrier><tracking code="TRK-8471"/><delivered>false</delivered></shipment-8471>';
  await t.fillFirstTextarea(validXml2);
  await t.clickButton(/xml validator/i);
  let r3 = await pollFor('No mismatched or unclosed tags found');
  t.note(`valid2 poll found=${r3.found} out=${JSON.stringify((r3.out || '').slice(0, 300))}`);
  t.assert(r3.found, 'second custom valid XML (with declaration/self-closing) reported well-formed again');

  t.note('xml-validator custom valid/invalid/valid checks done');
}
