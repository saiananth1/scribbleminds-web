export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.assert(/HTTP Status/i.test(h), `heading mentions HTTP Status: ${h.trim()}`);
  t.note(`heading: ${h.trim()}`);

  // Controls present
  const inputCount = await t.page.locator('input[name="input"]').count();
  t.assert(inputCount >= 1, 'Code-or-keyword input (name=input) present');

  const lookupBtn = t.page.getByRole('button', { name: /Lookup Status/i }).first();
  t.assert((await lookupBtn.count()) >= 1, 'Lookup Status primary button present');

  const bodyPre = await t.page.locator('body').innerText();
  t.assert(/Code or keyword/i.test(bodyPre), 'Code-or-keyword label visible');

  // Let any initial/default (404) result settle, then do a CUSTOM realistic lookup.
  // "gateway timeout" is distinct from the initial 404 value/page default.
  const customQuery = 'gateway timeout';
  await t.fill('input', customQuery);
  const filledVal = await t.page.locator('input[name="input"]').first().inputValue().catch(() => '');
  t.assert(filledVal === customQuery, `input field value matches custom query: ${filledVal}`);

  await t.clickButton(/Lookup Status/i);

  // Poll until OUTPUT reflects OUR custom input (avoid default-404 false positive).
  let output = '';
  const started = Date.now();
  while (Date.now() - started < 15000) {
    output = await t.outputText();
    if (output.includes('504') && /Gateway Timeout/i.test(output)) break;
    const errEarly = await t.errorText();
    if (errEarly) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`output after poll (${Date.now() - started}ms): ${output.slice(0, 500)}`);

  const err = await t.errorText();
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);

  t.assert(output.length > 0, 'output is non-empty');
  t.assert(!/Enter input or click Try sample/i.test(output), 'output is not placeholder text');
  t.assert(output.includes('504'), 'output contains custom-result code 504');
  t.assert(/Gateway Timeout/i.test(output), 'output contains "Gateway Timeout"');
  t.assert(/Upstream server did not respond in time/i.test(output), 'output contains 504 meaning "Upstream server did not respond in time"');
  t.assert(!/Requested resource does not exist/i.test(output), 'output is not the default 404 result (404 meaning absent)');
  t.assert(!output.includes('404'), 'output does not contain default code 404 after custom gateway-timeout lookup');

  const bodyAfter = await t.page.locator('body').innerText();
  t.assert(/1 matching status code/i.test(bodyAfter), 'meta shows "1 matching status code(s)" for gateway timeout filter');
  t.note(`body contains 1-matching meta: ${/1 matching status code/i.test(bodyAfter)}`);

  // Second custom lookup — proves filtering is interactive, not a one-off/default render.
  const secondQuery = '429';
  await t.fill('input', secondQuery);
  const filled2 = await t.page.locator('input[name="input"]').first().inputValue().catch(() => '');
  t.assert(filled2 === secondQuery, `second input value is 429: ${filled2}`);

  await t.clickButton(/Lookup Status/i);

  let output2 = '';
  const started2 = Date.now();
  while (Date.now() - started2 < 15000) {
    output2 = await t.outputText();
    if (output2.includes('429') && /Too Many Requests/i.test(output2)) break;
    const errEarly2 = await t.errorText();
    if (errEarly2) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`second output after poll (${Date.now() - started2}ms): ${output2.slice(0, 500)}`);

  const err2 = await t.errorText();
  t.assert(!err2, `no tool error on second lookup${err2 ? `: ${err2}` : ''}`);
  t.assert(output2.includes('429'), 'second output contains code 429');
  t.assert(/Too Many Requests/i.test(output2), 'second output contains "Too Many Requests"');
  t.assert(/Rate limit exceeded/i.test(output2), 'second output contains 429 meaning "Rate limit exceeded"');
  t.assert(!output2.includes('504'), 'second output no longer shows previous 504 result');
}
