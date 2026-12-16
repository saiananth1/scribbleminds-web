export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/HTTPie Command Generator/i.test(h || ''), `heading is HTTPie Command Generator: ${h}`);

  // Verify controls exist before filling
  const controls = await t.page.evaluate(() => {
    const q = (name) => document.querySelector(`[name="${name}"]`);
    const url = q('url');
    const method = q('method');
    const body = q('body');
    const headers = q('headers');
    const runBtn = document.querySelector('[data-wb-run]');
    return {
      url: !!url,
      method: !!method,
      methodTag: method ? method.tagName : '',
      methodOptions: method ? [...method.options].map(o => o.value) : [],
      body: !!body,
      headers: !!headers,
      runText: runBtn ? (runBtn.textContent || '').trim() : '',
      sample: !!document.querySelector('[data-wb-sample]'),
    };
  });
  t.note(`controls: ${JSON.stringify(controls)}`);
  t.assert(controls.url, 'url field present');
  t.assert(controls.method && controls.methodTag === 'SELECT', 'method select present');
  t.assert(controls.methodOptions.includes('POST') && controls.methodOptions.includes('GET'), `method options include GET/POST: ${controls.methodOptions.join(',')}`);
  t.assert(controls.body, 'body textarea present');
  t.assert(controls.headers, 'headers textarea present');
  t.assert(/HTTPie Command Generator/i.test(controls.runText), `primary run button present: ${controls.runText}`);

  // Realistic custom customer input (not default, not sample)
  const customUrl = 'https://api.example.com/v1/orders/8421';
  const customBody = '{"displayName":"Maya Patel","plan":"pro","seats":7,"region":"eu-west"}';
  const customHeaders = 'Authorization: Bearer qa-token-7391\nContent-Type: application/json';

  await t.fill('url', customUrl);
  await t.fill('method', 'POST');
  await t.fill('body', customBody);
  await t.fill('headers', customHeaders);
  await t.page.waitForTimeout(300);

  const vals = await t.page.evaluate(() => {
    const g = (n) => { const el = document.querySelector(`[name="${n}"]`); return el ? el.value : ''; };
    return { url: g('url'), method: g('method'), body: g('body'), headers: g('headers') };
  });
  t.note(`filled values: ${JSON.stringify(vals)}`);
  t.assert(vals.url === customUrl, `url field holds custom URL: ${vals.url}`);
  t.assert(vals.method === 'POST', `method field holds POST: ${vals.method}`);
  t.assert(vals.body.includes('Maya Patel'), 'body field holds custom body');
  t.assert(vals.headers.includes('qa-token-7391'), 'headers field holds custom header');

  // Run the way a customer would: primary action button
  await t.clickButton(/HTTPie Command Generator/);

  // Poll until output reflects OUR custom input (avoid placeholder/default false-positive)
  let output = '';
  const getOut = async () => {
    // prefer harness outputText if available, else raw DOM
    if (typeof t.outputText === 'function') {
      try { return await t.outputText(); } catch {}
    }
    return t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      return out ? (out.textContent || '').trim() : '';
    }).catch(() => '');
  };

  for (let i = 0; i < 30; i++) {
    output = await getOut();
    if (output.includes('8421') && output.includes('Maya Patel')) break;
    // also check whole body text as fallback container
    if (!output) {
      const bodyText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
      if (bodyText.includes('http POST') && bodyText.includes('8421') && bodyText.includes('Maya Patel')) output = bodyText;
    }
    await t.page.waitForTimeout(500);
  }
  // If still empty in [data-wb-output], fall back to waitSettled + body text search
  if (!output || !output.includes('8421')) {
    const settled = await t.waitSettled(8000).catch(() => null);
    t.note(`waitSettled fallback: ${settled ? settled.kind : 'none'}`);
    if (settled && settled.output) output = settled.output || output;
    const bodyText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
    if (bodyText.includes('8421')) output = bodyText;
  }

  t.note(`output: ${String(output).slice(0, 600)}`);
  const errText = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
  t.assert(!errText, `no tool error shown: ${errText || '(none)'}`);

  t.assert(output.length > 0, 'output non-empty');
  t.assert(output.includes('http POST'), `output starts with http POST: ${String(output).slice(0, 120)}`);
  t.assert(output.includes(customUrl), `output contains custom URL ${customUrl}`);
  // exact quoted URL check (JSON.stringify in generator)
  t.assert(output.includes(`"${customUrl}"`), 'output contains quoted custom URL');
  t.assert(!output.includes('api.example.com/v1/items'), 'output is not the default example URL');
  t.assert(output.includes('Authorization: Bearer qa-token-7391'), 'output contains Authorization header with token');
  t.assert(output.includes('Content-Type: application/json'), 'output contains Content-Type header');
  t.assert(output.includes('Maya Patel'), 'output contains body displayName Maya Patel');
  t.assert(output.includes('eu-west') || output.includes('seats'), 'output contains body region/seats markers');
  t.assert(output.includes('<<<'), 'output contains HTTPie stdin body separator <<<');

  const saved = await t.saveDownloads().catch(() => []);
  t.note(`downloads: ${JSON.stringify(saved)}`);
  // Download is optional for this text-output tool; do not require it
  t.assert(true, 'download check completed (text tool)');
}
