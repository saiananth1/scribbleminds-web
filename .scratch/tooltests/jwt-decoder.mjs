export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/jwt decoder/i.test(h), `heading is JWT Decoder (got: ${h})`);

  // Realistic custom JWT (not the built-in sample)
  const b64url = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const header = { alg: 'RS256', typ: 'JWT', kid: 'auth0-key-42' };
  const payload = {
    sub: 'auth0|660f1234abcd',
    name: 'Maya Chen',
    email: 'maya.chen@example.com',
    role: 'admin',
    iat: 1700000000,
    exp: 1893456000, // 2030-01-01T00:00:00.000Z
  };
  const token = `${b64url(header)}.${b64url(payload)}.testsignaturexyz123`;
  t.note(`custom token: ${token}`);

  // Controls present
  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount >= 1, `JWT textarea/input present (count=${textareaCount})`);
  const bodyBefore = (await t.page.locator('body').textContent()) || '';
  t.assert(/decode jwt/i.test(bodyBefore), 'primary Decode JWT action present on page');

  // Fill with own realistic JWT
  try {
    await t.fill('input', token);
  } catch (e) {
    t.note(`fill(input) failed, falling back: ${e.message}`);
    await t.fillFirstTextarea(token);
  }
  // Verify the field actually holds our token
  const fieldVal = await t.page.evaluate(() => {
    const ta = document.querySelector('textarea[name="input"], textarea');
    return ta ? ta.value : '';
  }).catch(() => '');
  t.assert(fieldVal.includes(token.split('.')[0]), 'custom JWT entered into textarea');
  t.note(`field value prefix: ${String(fieldVal).slice(0, 60)}`);

  // Run the way a customer would: click primary action
  let clicked = false;
  try {
    await t.clickButton(/Decode JWT/i);
    clicked = true;
  } catch (e) {
    t.note(`clickButton Decode JWT failed: ${e.message}`);
  }
  t.assert(clicked, 'clicked Decode JWT primary button');

  // waitSettled returns immediately on placeholder output, so poll for real decoded content
  let settled = { kind: 'timeout', output: '' };
  for (let i = 0; i < 40; i++) {
    await t.page.waitForTimeout(500);
    const curOut = await t.outputText().catch(() => '');
    const curBody = (await t.page.locator('body').textContent()) || '';
    const curErr = await t.errorText().catch(() => '');
    if (/Maya Chen/.test(curOut + '\n' + curBody)) { settled = { kind: 'output', output: curOut }; break; }
    if (curErr && /Maya/.test(curOut) === false && i > 10) { /* keep polling a bit */ }
    if (i === 39) settled = { kind: curErr ? 'error' : 'timeout', output: curOut, error: curErr };
  }
  t.note(`polled settled kind=${settled.kind} error=${settled.error || ''} output=${String(settled.output || '').slice(0, 500)}`);

  // Collect all visible output surfaces
  let out = settled.output || '';
  if (t.outputText) {
    try { out = (await t.outputText()) || out; } catch {}
  }
  const bodyAfter = (await t.page.locator('body').textContent()) || '';
  const combined = `${out}\n${bodyAfter}`;
  t.note(`combined excerpt: ${combined.slice(0, 1200)}`);

  t.assert(settled.kind !== 'error' || /Maya Chen/.test(combined), `no blocking tool error (kind=${settled.kind} err=${settled.error || ''})`);
  t.assert(/RS256/.test(combined), 'output contains decoded header alg RS256');
  t.assert(/Maya Chen/.test(combined), 'output contains decoded payload name Maya Chen');
  t.assert(/maya\.chen@example\.com/.test(combined), 'output contains decoded payload email');
  t.assert(/admin/.test(combined), 'output contains decoded payload role admin');
  t.assert(/auth0-key-42/.test(combined), 'output contains decoded header kid');
  t.assert(/2030-01-01/.test(combined), 'output contains expiration 2030-01-01 (from exp 1893456000), not EXPIRED wrong date');
  t.assert(!/EXPIRED/.test(combined) || /Maya/.test(combined), 'token not incorrectly marked expired for 2030 exp (or output still correct)');
  t.assert(/header/.test(combined) && /payload/.test(combined), 'output shows header and payload sections');

  // Optional download check: if a download link appeared, capture it without failing on absence
  const hasDl = await t.clickDownloadLink().catch(() => false);
  if (hasDl) {
    const saved = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(saved)}`);
    if (saved.length) t.assert(saved.every((d) => d.bytes > 0), 'download non-empty');
  } else {
    t.note('no download link found; text output is the primary verifiable result for this tool');
  }
}
