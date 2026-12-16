import { createHmac } from 'node:crypto';

export default async function run(t) {
  await t.goto();
  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(/HS256 JWT|JWT Signer|JWT Generator/i.test(heading || ''), `heading mentions JWT signer: "${heading}"`);

  // Verify controls exist
  const hasTextarea = await t.page.locator('textarea').count();
  const hasSecret = await t.page.locator('input[name="secret"], input[type="password"], input[type="text"]').count();
  const signBtnCount = await t.page.getByRole('button', { name: /Sign JWT/i }).count();
  t.note(`textareas=${hasTextarea} secretInputs=${hasSecret} signBtn=${signBtnCount}`);
  t.assert(hasTextarea > 0, 'payload textarea present');
  t.assert(hasSecret > 0, 'secret input present');
  t.assert(signBtnCount > 0, 'Sign JWT button present');

  // Custom realistic customer input (NOT the sample)
  const payloadObj = {
    sub: 'alice-nguyen-42',
    name: 'Alice Nguyen',
    role: 'admin',
    iss: 'scribbleminds-test-suite',
    exp: 1893456000,
    scope: 'read:docs write:docs',
  };
  const payloadStr = JSON.stringify(payloadObj);
  const secret = 'qa-customer-secret-2026-long';

  // Fill payload via harness by name, fallback to first textarea
  try {
    await t.fill('input', payloadStr);
  } catch (e) {
    t.note(`fill(input) failed fallback: ${e.message}`);
    await t.fillFirstTextarea(payloadStr);
  }
  // Fill secret
  try {
    await t.fill('secret', secret);
  } catch (e) {
    t.note(`fill(secret) failed: ${e.message}`);
    // fallback: find input with value my-local-dev-secret or second text input
    const loc = t.page.locator('input[name="secret"]').first();
    if (await loc.count()) await loc.fill(secret);
  }

  // Confirm values stuck
  const payloadVal = await t.page.evaluate(() => {
    const ta = document.querySelector('textarea[name="input"], textarea');
    return ta ? ta.value : '';
  }).catch(() => '');
  const secretVal = await t.page.evaluate(() => {
    const el = document.querySelector('input[name="secret"]');
    return el ? el.value : '';
  }).catch(() => '');
  t.note(`payloadVal=${payloadVal} secretVal=${secretVal}`);
  t.assert(payloadVal.includes('alice-nguyen-42'), 'custom payload value entered in field');
  t.assert(secretVal === secret, 'custom secret entered in field');

  // Run primary action like a customer
  await t.clickButton(/Sign JWT/i);

  // Poll until output reflects OUR custom input (avoid placeholder false-positive)
  let token = null;
  let output = '';
  let lastError = '';
  for (let i = 0; i < 60; i++) {
    lastError = await t.errorText().catch(() => '');
    if (lastError) break;
    output = await t.outputText();
    const m = (output || '').match(/eyJ[A-Za-z0-9_=-]+\.[A-Za-z0-9_=-]+\.[A-Za-z0-9_=-]+/);
    if (m) {
      const cand = m[0];
      try {
        const parts = cand.split('.');
        if (parts.length === 3) {
          const decodedPayload = Buffer.from(parts[1], 'base64url').toString('utf8');
          if (decodedPayload.includes('alice-nguyen-42')) { token = cand; break; }
          t.note(`candidate payload not ours yet: ${decodedPayload.slice(0,120)}`);
        }
      } catch {}
    }
    await t.page.waitForTimeout(500);
  }
  t.note(`error=${lastError} outputSnippet=${(output||'').slice(0,300)} token=${token}`);
  t.assert(!lastError, `no tool error after Sign JWT${lastError ? ': ' + lastError : ''}`);
  t.assert(!!token, 'output contains a 3-part JWT token for our custom payload');

  if (token) {
    const parts = token.split('.');
    t.assert(parts.length === 3, 'token has exactly 3 parts');
    let header = null, payload = null;
    try { header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')); } catch (e) { t.note(`header decode err ${e}`); }
    try { payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')); } catch (e) { t.note(`payload decode err ${e}`); }
    t.note(`header=${JSON.stringify(header)} payload=${JSON.stringify(payload)}`);
    t.assert(header && header.alg === 'HS256' && header.typ === 'JWT', 'header decodes to alg=HS256 typ=JWT');
    t.assert(payload && payload.sub === 'alice-nguyen-42', 'payload sub matches custom input');
    t.assert(payload && payload.name === 'Alice Nguyen' && payload.role === 'admin', 'payload name/role match custom input');
    t.assert(payload && payload.iss === 'scribbleminds-test-suite' && payload.exp === 1893456000, 'payload iss/exp match custom input');
    t.assert(payload && payload.scope === 'read:docs write:docs', 'payload scope matches custom input');

    // Independently verify HS256 signature with our custom secret
    const expectedSig = createHmac('sha256', secret).update(`${parts[0]}.${parts[1]}`).digest('base64url');
    t.note(`expectedSig=${expectedSig} actualSig=${parts[2]}`);
    t.assert(parts[2] === expectedSig, 'signature verifies as HMAC-SHA256 with custom secret');
    // And wrong secret should NOT match (sanity that check is meaningful)
    const wrongSig = createHmac('sha256', 'wrong-secret').update(`${parts[0]}.${parts[1]}`).digest('base64url');
    t.assert(parts[2] !== wrongSig, 'signature does not match wrong secret (sanity)');

    // Base64url charset check
    t.assert(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token), 'token uses base64url compact form');
  }

  // Optional download capture if a download link exists — do not fail if absent (primary check is output)
  const hadDownload = await t.clickDownloadLink().catch(() => false);
  if (hadDownload) {
    const dl = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(dl)}`);
    if (dl.length) t.assert(dl.every(d => d.bytes > 0), 'download non-empty if present');
  } else {
    t.note('no download link (text-output tool) — verified via output text');
  }

  await t.screenshot();
}
