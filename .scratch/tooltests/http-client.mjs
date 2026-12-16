export default async function run(t) {
  const page = t.page;
  const outLoc = page.locator('[data-output]');
  const statusLoc = page.locator('[data-status]');
  const metaLoc = page.locator('[data-meta]');

  async function outText() {
    return (await outLoc.innerText().catch(() => '')).trim();
  }
  async function statusText() {
    return (await statusLoc.innerText().catch(() => '')).trim();
  }
  async function waitFor(fn, timeoutMs = 30000, label = 'condition') {
    const start = Date.now();
    let last = '';
    while (Date.now() - start < timeoutMs) {
      last = await fn();
      if (last) return last;
      await page.waitForTimeout(500);
    }
    t.note(`waitFor timeout (${label}); last=${String(last).slice(0, 300)}`);
    return '';
  }

  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/HTTP Client/i.test(h), `page heading is HTTP Client (got: ${h})`);

  const sendVisible = await page.getByRole('button', { name: /Send Request/i }).isVisible().catch(() => false);
  const curlVisible = await page.getByRole('button', { name: /Copy as cURL/i }).isVisible().catch(() => false);
  const methodVisible = await page.locator('[data-method]').isVisible().catch(() => false);
  const urlVisible = await page.locator('[data-url]').isVisible().catch(() => false);
  const headersVisible = await page.locator('[data-headers]').isVisible().catch(() => false);
  const bodyVisible = await page.locator('[data-body]').isVisible().catch(() => false);
  t.assert(sendVisible, 'Send Request button visible');
  t.assert(curlVisible, 'Copy as cURL button visible');
  t.assert(methodVisible && urlVisible && headersVisible && bodyVisible, 'Method/URL/Headers/Body controls visible');

  const initialOut = await outText();
  t.assert(/No response yet/i.test(initialOut), `initial placeholder shown (got: ${initialOut.slice(0, 80)})`);

  // --- Empty URL error handling ---
  await page.locator('[data-url]').fill('');
  await t.clickButton(/Send Request/i);
  const emptyStatus = await waitFor(async () => {
    const s = await statusText();
    return /Enter a URL first/i.test(s) ? s : '';
  }, 8000, 'empty URL status');
  t.assert(/Enter a URL first/i.test(emptyStatus), `empty URL shows "Enter a URL first" (got: ${emptyStatus})`);

  // --- Primary real use case: custom POST with realistic JSON + unique marker ---
  const marker = 'ScribbleQA1847';
  const postUrl = 'https://jsonplaceholder.typicode.com/posts';
  await page.locator('[data-method]').selectOption('POST');
  await page.locator('[data-url]').fill(postUrl);
  await page.locator('[data-headers]').fill('Content-Type: application/json\nAccept: application/json');
  await page.locator('[data-body]').fill(JSON.stringify({ title: marker, body: 'customer primary scenario', userId: 77 }));
  // Verify controls reflect MY custom input before sending
  t.assert((await page.locator('[data-method]').inputValue()) === 'POST', 'method set to POST');
  t.assert((await page.locator('[data-url]').inputValue()) === postUrl, 'URL set to jsonplaceholder posts');
  t.assert((await page.locator('[data-body]').inputValue()).includes(marker), 'body contains unique marker');

  await t.clickButton(/Send Request/i);
  const postOut = await waitFor(async () => {
    const o = await outText();
    if (!o || /No response yet/i.test(o)) return '';
    return o;
  }, 30000, 'POST response output');
  t.note(`POST output (first 500): ${postOut.slice(0, 500)}`);
  const postStatus = await statusText();
  const postMeta = (await metaLoc.innerText().catch(() => '')).trim();
  t.note(`POST status: ${postStatus} | meta: ${postMeta}`);

  const postEchoed = /\b201\b/.test(postOut) && postOut.includes(marker) && /"userId"\s*:\s*77/.test(postOut);
  const postFallback = /Fetch failed/i.test(postOut) && /Equivalent cURL:/i.test(postOut)
    && postOut.includes('curl -X POST') && postOut.includes(postUrl) && postOut.includes(marker);
  t.assert(postEchoed || postFallback,
    postEchoed
      ? 'POST returned 201 echoing marker title and userId 77'
      : postFallback
        ? 'POST fetch-failed fallback shows equivalent cURL -X POST to URL with marker body (CORS path)'
        : `POST outcome neither 201 echo nor cURL fallback; output=${postOut.slice(0, 250)}`);
  if (postEchoed) {
    t.assert(/201/.test(postMeta), `meta line shows 201 (got: ${postMeta})`);
  }

  // --- Custom GET to example.com: success HTML or designed CORS->cURL fallback ---
  const getHeaderMarker = 'probe-GET-5521';
  await page.locator('[data-method]').selectOption('GET');
  await page.locator('[data-url]').fill('https://example.com/');
  await page.locator('[data-headers]').fill(`X-QA-Marker: ${getHeaderMarker}\nAccept: text/html`);
  await page.locator('[data-body]').fill('');
  await t.clickButton(/Send Request/i);
  const getOut = await waitFor(async () => {
    const o = await outText();
    if (!o || /No response yet/i.test(o)) return '';
    // Must reflect THIS request (status code or fetch-failed), not stale POST output
    if (/Fetch failed/i.test(o) || /\b200\b/.test(o)) return o;
    return '';
  }, 30000, 'GET example.com output');
  t.note(`GET output (first 500): ${getOut.slice(0, 500)}`);
  const getFallback = /Fetch failed/i.test(getOut) && getOut.includes('curl -X GET')
    && getOut.includes('https://example.com/') && getOut.includes(`X-QA-Marker: ${getHeaderMarker}`);
  const getOk = /\b200\b/.test(getOut) && /Example Domain/i.test(getOut);
  t.assert(getFallback || getOk,
    getFallback
      ? 'GET example.com CORS fallback shows cURL with GET, URL and X-QA-Marker header'
      : getOk
        ? 'GET example.com succeeded with 200 Example Domain body'
        : `GET outcome neither fallback curl nor 200 Example Domain; output=${getOut.slice(0, 250)}`);

  // --- Copy as cURL: PUT probe with marker ---
  try { await page.context().grantPermissions(['clipboard-read', 'clipboard-write']); } catch {}
  await page.locator('[data-method]').selectOption('PUT');
  await page.locator('[data-url]').fill('https://api.example.test/probe-9921');
  await page.locator('[data-headers]').fill(`Content-Type: application/json\nX-Probe: curl-9921`);
  await page.locator('[data-body]').fill(JSON.stringify({ probe: 'curlProbe9921', n: 42 }));
  await t.clickButton(/Copy as cURL/i);
  await page.waitForTimeout(1200);
  const curlStatus = await statusText();
  const curlOut = await outText();
  let clipboard = '';
  try {
    clipboard = await page.evaluate(async () => {
      try { return await navigator.clipboard.readText(); } catch (e) { return `__ERR__:${e && e.message}`; }
    });
  } catch (e) { clipboard = `__ERR__:${e && e.message}`; }
  t.note(`Copy cURL status: ${curlStatus}`);
  t.note(`Copy cURL output (first 400): ${curlOut.slice(0, 400)}`);
  t.note(`Clipboard (first 400): ${String(clipboard).slice(0, 400)}`);

  const visibleCurl = /curl -X PUT/.test(curlOut) && curlOut.includes('https://api.example.test/probe-9921') && curlOut.includes('curlProbe9921');
  const clipboardCurl = /curl -X PUT/.test(clipboard) && clipboard.includes('https://api.example.test/probe-9921') && clipboard.includes('curlProbe9921') && clipboard.includes('X-Probe: curl-9921');
  const copiedStatus = /cURL command copied to clipboard/i.test(curlStatus);
  t.assert(copiedStatus || visibleCurl || clipboardCurl,
    `Copy as cURL acted (status="${curlStatus}", visibleCurl=${visibleCurl}, clipboardCurl=${clipboardCurl})`);
  if (clipboardCurl) {
    t.assert(clipboard.includes('"probe"') || clipboard.includes('curlProbe9921'), 'clipboard cURL contains probe body');
  }
  if (visibleCurl) {
    t.assert(curlOut.includes('-H') && (curlOut.includes('Content-Type') || curlOut.includes('X-Probe')), 'visible cURL contains headers');
  }

  // If clipboard was opaque (copied status only), prove PUT+body cURL generation via a
  // deliberately cross-origin send whose designed fallback prints the cURL in the output box.
  if (copiedStatus && !visibleCurl && !clipboardCurl) {
    t.note('Clipboard opaque; forcing PUT fetch-fallback to example.com to verify cURL body generation in output');
    await page.locator('[data-method]').selectOption('PUT');
    await page.locator('[data-url]').fill('https://example.com/probe-put-9921');
    await page.locator('[data-headers]').fill('Content-Type: application/json\nX-Probe: curl-9921');
    await page.locator('[data-body]').fill(JSON.stringify({ probe: 'curlProbe9921', n: 42 }));
    await t.clickButton(/Send Request/i);
    const putOut = await waitFor(async () => {
      const o = await outText();
      if (!o || /No response yet/i.test(o)) return '';
      if (/Fetch failed/i.test(o) || /\b(200|404|405)\b/.test(o)) return o;
      return '';
    }, 30000, 'PUT example.com fallback');
    t.note(`PUT fallback output (first 500): ${putOut.slice(0, 500)}`);
    const putCurl = /Fetch failed/i.test(putOut) && putOut.includes('curl -X PUT')
      && putOut.includes('https://example.com/probe-put-9921') && putOut.includes('curlProbe9921');
    const putResponded = /\b(200|404|405)\b/.test(putOut) && /Example Domain/i.test(putOut);
    t.assert(putCurl || putResponded,
      putCurl
        ? 'PUT fallback cURL contains -X PUT, URL, and curlProbe9921 body'
        : putResponded
          ? 'PUT to example.com returned Example Domain response'
          : `PUT outcome unverified; output=${putOut.slice(0, 250)}`);
  }
}
