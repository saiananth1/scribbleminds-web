import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = (await t.heading()) || '';
  t.note(`heading: ${h.trim()}`);
  t.assert(/JavaScript Fetch Snippet Builder/i.test(h), `heading is JavaScript Fetch Snippet Builder (got: ${h.trim()})`);

  // Controls present
  const urlCount = await t.page.locator('input[name="url"]').count();
  t.assert(urlCount > 0, 'Endpoint URL input present (name=url)');
  const methodCount = await t.page.locator('select[name="method"]').count();
  t.assert(methodCount > 0, 'HTTP method select present (name=method)');
  const bodyCount = await t.page.locator('textarea[name="body"]').count();
  t.assert(bodyCount > 0, 'JSON payload textarea present (name=body)');
  const actionCount = await t.page.getByRole('button', { name: /Build Fetch Code/i }).count();
  t.assert(actionCount > 0, 'Build Fetch Code primary button present');
  const sampleCount = await t.page.getByRole('button', { name: /Try sample/i }).count();
  t.assert(sampleCount > 0, 'Try sample button present');

  const bodyText0 = await t.page.evaluate(() => document.body.innerText.slice(0, 4000)).catch(() => '');
  t.assert(/Endpoint URL/.test(bodyText0), 'label Endpoint URL visible');
  t.assert(/HTTP method/.test(bodyText0), 'label HTTP method visible');
  t.assert(/JSON payload/.test(bodyText0), 'label JSON payload visible');

  // PRIMARY real use case with OWN realistic input, distinct from sample
  // sample: POST https://api.example.com/v1/documents {"format":"pdf","local":true}
  // custom: PUT booking update for Maya Chen, 2 guests
  const customUrl = 'https://api.scribbleminds.example/v2/bookings/BK-7391';
  const customMethod = 'PUT';
  const customBody = '{"bookingRef":"BK-7391","customer":"Maya Chen","guests":2,"paid":true,"note":"window seat"}';

  await t.fill('url', customUrl);
  await t.fill('method', customMethod);
  await t.fill('body', customBody);
  t.note(`filled url=${customUrl} method=${customMethod} body=${customBody}`);

  const filledUrl = await t.page.locator('input[name="url"]').inputValue().catch(() => '');
  t.assert(filledUrl === customUrl, `url filled as custom (got: ${filledUrl})`);
  const filledMethod = await t.page.locator('select[name="method"]').inputValue().catch(() => '');
  t.assert(filledMethod === customMethod, `method filled as PUT (got: ${filledMethod})`);
  const filledBody = await t.page.locator('textarea[name="body"]').inputValue().catch(() => '');
  t.assert(filledBody === customBody, `body filled as custom JSON (got: ${filledBody})`);

  // Dismiss Vite overlay if it intercepts clicks (dev server)
  const hadOverlay = await t.page.evaluate(() => !!document.querySelector('vite-error-overlay')).catch(() => false);
  if (hadOverlay) {
    t.note('dismissed vite-error-overlay before Build Fetch Code');
    await t.page.evaluate(() => document.querySelector('vite-error-overlay')?.remove()).catch(() => {});
  }

  await t.clickButton(/Build Fetch Code/i);

  // Poll until output reflects OUR custom input (placeholder can false-positive waitSettled)
  try {
    await t.page.waitForFunction((expectedUrl) => {
      const el = document.querySelector('[data-wb-output]');
      const txt = el ? (el.textContent || '') : '';
      const err = document.querySelector('[data-wb-error]');
      const errTxt = err && !err.hidden ? (err.textContent || '').trim() : '';
      return (txt.includes(expectedUrl) && txt.includes('BK-7391')) || (errTxt.length > 0 && !txt.includes('Enter input'));
    }, customUrl, { timeout: 20000 });
  } catch (_) {}

  const settled = await t.waitSettled(5000).catch(() => ({ kind: 'unknown' }));
  t.note(`waitSettled after poll: ${settled.kind}`);

  const errTxt = await t.page.evaluate(() => {
    const e = document.querySelector('[data-wb-error]');
    return e && !e.hidden ? (e.textContent || '').trim() : '';
  }).catch(() => '');
  t.assert(!errTxt, `no visible workbench error (got: ${errTxt})`);

  const outRaw = await t.page.locator('[data-wb-output]').textContent().catch(() => '');
  const output = (outRaw || '').trim();
  t.note(`output: ${output.replace(/\s+/g, ' ').slice(0, 700)}`);

  t.assert(output.length > 0, 'output text non-empty');
  t.assert(!/Enter input or click Try sample/.test(output), 'output is not placeholder text');
  t.assert(output.includes(`await fetch(${JSON.stringify(customUrl)}`), 'output contains await fetch with custom URL');
  t.assert(output.includes('const response = await fetch('), 'output declares const response = await fetch(');
  t.assert(output.includes('method: "PUT"'), 'output contains method: "PUT"');
  t.assert(output.includes('"Content-Type": "application/json"'), 'output contains Content-Type application/json header');
  t.assert(output.includes(`body: JSON.stringify(${customBody})`), 'output contains body: JSON.stringify(custom JSON)');
  t.assert(output.includes('"bookingRef":"BK-7391"'), 'output body contains bookingRef BK-7391');
  t.assert(output.includes('"customer":"Maya Chen"'), 'output body contains customer Maya Chen');
  t.assert(output.includes('"guests":2'), 'output body contains guests 2');
  t.assert(output.includes('"paid":true'), 'output body contains paid true');
  t.assert(output.includes('const data = await response.json();'), 'output contains const data = await response.json();');
  // Must NOT be sample output
  t.assert(!output.includes('/v1/documents'), 'output does not contain sample URL /v1/documents');
  t.assert(!output.includes('"format":"pdf"'), 'output does not contain sample body format pdf');

  // Optional download verification: if a download link exists, capture and verify semantically.
  const clicked = await t.clickDownloadLink();
  const saved = await t.saveDownloads();
  t.note(`download clicked=${clicked} saved=${JSON.stringify(saved)}`);
  if (saved.length > 0) {
    t.assert(saved.some((d) => d.bytes > 0), 'download(s) non-empty');
    // Verify first saved file content contains custom values
    for (const d of saved) {
      try {
        const p = path.join(process.cwd(), '.scratch', 'downloads', 'fetch-generator', d.name);
        const txt = fs.readFileSync(p, 'utf8');
        t.assert(txt.includes('BK-7391') && txt.includes(customUrl), `download ${d.name} contains custom URL and BK-7391`);
        t.assert(txt.includes('method: "PUT"') || txt.includes('"PUT"'), `download ${d.name} contains PUT method`);
        break;
      } catch (e) {
        t.note(`read download ${d.name} failed: ${e.message}`);
      }
    }
  } else {
    t.note('no download captured; output text verification above is primary evidence');
  }
}
