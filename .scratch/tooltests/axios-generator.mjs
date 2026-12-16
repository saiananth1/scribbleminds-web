export default async function run(t) {
  await t.goto();
  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/axios/i.test(heading || ''), `heading mentions Axios: ${heading}`);

  // Verify controls present
  const controls = await t.page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    return {
      url: !!q('input[name="url"], textarea[name="url"]'),
      method: !!q('select[name="method"]'),
      body: !!q('textarea[name="body"]'),
      headers: !!q('textarea[name="headers"]'),
      runBtn: [...document.querySelectorAll('button')].some(b => /axios code generator/i.test(b.textContent || '')),
      sampleBtn: [...document.querySelectorAll('button')].some(b => /try sample/i.test(b.textContent || '')),
    };
  });
  t.note(`controls: ${JSON.stringify(controls)}`);
  t.assert(controls.url, 'url field present');
  t.assert(controls.method, 'method select present');
  t.assert(controls.body, 'body textarea present');
  t.assert(controls.headers, 'headers textarea present');
  t.assert(controls.runBtn, 'primary Axios Code Generator button present');

  // Custom realistic input — unique markers that must appear in transformed output
  const customUrl = 'https://api.scribblebooks.example/v2/orders/ORD-ZENITH-8842';
  const customBody = JSON.stringify({
    orderRef: 'ORD-ZENITH-8842',
    customer: 'maya.chen@example.com',
    item: 'hand-bound sketchbook',
    quantity: 3,
    giftWrap: true,
  }, null, 2);
  const customHeaders = 'Authorization: Bearer sk-test-ZENITH-8842\nContent-Type: application/json\nX-Request-Id: req-zenith-8842';

  await t.fill('url', customUrl);
  await t.fill('method', 'POST');
  await t.fill('body', customBody);
  await t.fill('headers', customHeaders);

  // Run the way a customer would: click primary action
  await t.clickButton(/Axios Code Generator/);

  // Poll until output reflects OUR custom input (not default GET https://api.example.com/v1/items auto-run)
  let output = '';
  const started = Date.now();
  while (Date.now() - started < 20000) {
    output = await t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '') : '';
    }).catch(() => '');
    if (output.includes('ORD-ZENITH-8842') && output.includes('sk-test-ZENITH-8842')) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output after poll: ${output.slice(0, 900)}`);

  // Also call waitSettled for harness completeness but do not rely solely on it
  const settled = await t.waitSettled(8000).catch(() => ({ kind: 'poll' }));
  t.note(`waitSettled kind: ${settled.kind}`);

  // Re-read after settle in case it updated
  output = await t.page.evaluate(() => {
    const out = document.querySelector('[data-wb-output]');
    return out ? (out.textContent || '') : '';
  }).catch(() => output);

  t.assert(output.length > 0, 'output non-empty');
  t.assert(output.includes("import axios from 'axios'"), 'output imports axios');
  t.assert(output.includes(`url: "${customUrl}"`), `output contains custom url exactly: ${customUrl}`);
  t.assert(output.includes('method: "post"'), 'output method is post (lowercase from POST)');
  t.assert(output.includes('"Authorization": "Bearer sk-test-ZENITH-8842"'), 'output contains Authorization header pair');
  t.assert(output.includes('"Content-Type": "application/json"'), 'output contains Content-Type header pair');
  t.assert(output.includes('"X-Request-Id": "req-zenith-8842"'), 'output contains X-Request-Id header pair');
  t.assert(output.includes('"orderRef": "ORD-ZENITH-8842"'), 'output data contains orderRef');
  t.assert(output.includes('"customer": "maya.chen@example.com"'), 'output data contains customer email');
  t.assert(output.includes('"item": "hand-bound sketchbook"'), 'output data contains item');
  t.assert(output.includes('"quantity": 3'), 'output data contains quantity 3');
  t.assert(output.includes('data:'), 'output has data: from body');
  t.assert(output.includes('console.log(response.data)'), 'output logs response.data');
  t.assert(!output.includes('https://api.example.com/v1/items'), 'output no longer shows default example URL');
}
