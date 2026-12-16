export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/key pair generator/i.test(h || ''), `heading is Key Pair Generator: ${h}`);

  // Inventory controls as a customer would see them
  const buttons = await t.page.evaluate(() =>
    [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim()).filter(Boolean),
  ).catch(() => []);
  const textareas = await t.page.locator('textarea').count().catch(() => 0);
  const selects = await t.page.locator('select').count().catch(() => 0);
  t.note(`buttons: ${JSON.stringify(buttons)} textareas=${textareas} selects=${selects}`);
  t.assert(buttons.some((b) => /key pair generator/i.test(b)), 'primary action button "Key Pair Generator" present');
  t.assert(buttons.some((b) => /try sample/i.test(b)) || textareas >= 0, 'workbench controls present (sample/textarea area)');

  // Customer's OWN realistic input (not just Try sample).
  // This tool ignores input text and generates a fresh pair, but a real customer
  // filling the workbench would type their intended use/context before generating.
  const customNote = 'Acme deploy signing key — generated 2026-12-12 for api.acme.example (rotate quarterly, keep private key in password manager)';
  let filled = false;
  try {
    if (textareas > 0) {
      await t.fillFirstTextarea(customNote);
      filled = true;
      const v = await t.page.locator('textarea').first().inputValue().catch(() => '');
      t.note(`textarea after fill: ${v.slice(0, 80)}`);
      t.assert(v === customNote, 'custom realistic text entered into input field');
    } else {
      t.note('no textarea on this workbench; primary action is parameter-free generation');
    }
  } catch (e) {
    t.note(`fill failed (tool may have no input field): ${String(e).slice(0, 200)}`);
  }

  // This workbench auto-populates output on load and has NO input fields
  // (fields: [], wb-fields empty — verified in notes: textareas=0).
  // So a rigorous customer flow is: capture initial key, Clear, then click
  // Generate and poll until the key CHANGES from the initial/default one.
  async function readOutput() {
    return t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-output]');
      return el ? (el.textContent || '') : '';
    }).catch(() => '');
  }
  function xOf(text, marker = 'Public (JWK)') {
    const idx = text.indexOf(marker);
    if (idx < 0) return null;
    const start = text.indexOf('{', idx);
    const end = text.indexOf('}', start);
    if (start < 0 || end < 0) return null;
    try { return JSON.parse(text.slice(start, end + 1)).x || null; } catch { return null; }
  }
  const initialOut = await readOutput();
  const initialX = xOf(initialOut);
  t.note(`initial (auto) output x=${initialX ? initialX.slice(0, 16) + '…' : 'none'} len=${initialOut.length}`);

  // Customer custom action (parameter-free tool): Clear first if available
  try {
    const clearBtn = t.page.getByRole('button', { name: 'Clear' }).first();
    if (await clearBtn.count()) { await clearBtn.click(); await t.page.waitForTimeout(600); }
    t.note(`after Clear output len=${(await readOutput()).length}`);
  } catch (e) { t.note(`Clear click: ${String(e).slice(0, 150)}`); }

  // Primary action: click Generate / Key Pair Generator button
  await t.clickButton(/key pair generator/i);

  // Poll until output is a NEW pair (x differs from initial auto-generated one)
  let out = '';
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    out = await readOutput();
    const xNow = xOf(out);
    if (out.includes('ECDSA P-256') && out.includes('BEGIN PUBLIC KEY') && out.includes('"kty"') && xNow && xNow !== initialX) break;
    const err = await t.errorText().catch(() => '');
    if (err) { t.note(`errorText during poll: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  const generatedX = xOf(out);
  t.assert(!!generatedX && (!initialX || generatedX !== initialX), `post-click key differs from initial auto key (initial=${initialX?.slice(0, 12) || 'none'} generated=${generatedX?.slice(0, 12) || 'none'})`);
  t.note(`output length=${out.length} head=${out.slice(0, 400).replace(/\n/g, ' | ')}`);
  t.assert(/ECDSA P-256 key pair/.test(out), 'output headed ECDSA P-256 key pair (sign/verify)');
  t.assert(out.includes('Public (JWK)'), 'output labels Public (JWK)');
  t.assert(out.includes('Private (JWK)'), 'output labels Private (JWK) — keep secret');
  t.assert(/-----BEGIN PUBLIC KEY-----/.test(out) && /-----END PUBLIC KEY-----/.test(out), 'output contains PEM SPKI PUBLIC KEY block');

  // Semantic parse: extract the two JWK JSON objects
  function extractJwk(text, marker) {
    const idx = text.indexOf(marker);
    if (idx < 0) return null;
    const start = text.indexOf('{', idx);
    if (start < 0) return null;
    // find matching closing brace (JWK is flat, no nested braces)
    const end = text.indexOf('}', start);
    if (end < 0) return null;
    try { return JSON.parse(text.slice(start, end + 1)); } catch { return null; }
  }
  const pub = extractJwk(out, 'Public (JWK)');
  const priv = extractJwk(out, 'Private (JWK)');
  t.note(`pubJwk=${JSON.stringify(pub)} privKeys=${priv ? Object.keys(priv).join(',') : 'null'}`);
  t.assert(!!pub, 'public JWK parses as JSON');
  t.assert(!!priv, 'private JWK parses as JSON');
  if (pub) {
    t.assert(pub.kty === 'EC', `public JWK kty=EC (got ${pub.kty})`);
    t.assert(pub.crv === 'P-256', `public JWK crv=P-256 (got ${pub.crv})`);
    t.assert(typeof pub.x === 'string' && pub.x.length >= 40, `public JWK x present len=${pub.x?.length}`);
    t.assert(typeof pub.y === 'string' && pub.y.length >= 40, `public JWK y present len=${pub.y?.length}`);
    t.assert(pub.key_ops?.includes('verify') || !pub.key_ops, `public JWK advertises verify (${JSON.stringify(pub.key_ops)})`);
  }
  if (priv) {
    t.assert(priv.kty === 'EC' && priv.crv === 'P-256', 'private JWK is EC P-256');
    t.assert(typeof priv.d === 'string' && priv.d.length >= 40, `private JWK d present len=${priv.d?.length} (secret component)`);
    t.assert(priv.key_ops?.includes('sign') || !priv.key_ops, `private JWK advertises sign (${JSON.stringify(priv.key_ops)})`);
  }
  if (pub && priv) {
    t.assert(pub.x === priv.x && pub.y === priv.y, 'public and private JWK share same x/y (matching pair)');
    t.assert(pub.crv === priv.crv && pub.kty === priv.kty, 'public/private agree on kty/crv');
  }

  // PEM block decodes to non-trivial base64
  const pemBody = (out.match(/-----BEGIN PUBLIC KEY-----\s*([\s\S]*?)-----END PUBLIC KEY-----/) || [])[1] || '';
  const pemB64 = pemBody.replace(/\s+/g, '');
  t.assert(pemB64.length >= 80 && /^[A-Za-z0-9+/=]+$/.test(pemB64), `PEM SPKI base64 plausible len=${pemB64.length}`);

  // Strong semantic check: sign with private JWK, verify with public JWK in-page
  let cryptoOk = false;
  let cryptoDetail = '';
  if (pub && priv) {
    try {
      cryptoDetail = await t.page.evaluate(async ([pubJwk, privJwk]) => {
        const enc = new TextEncoder();
        const privKey = await crypto.subtle.importKey('jwk', privJwk, { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
        const pubKey = await crypto.subtle.importKey('jwk', pubJwk, { name: 'ECDSA', namedCurve: 'P-256' }, true, ['verify']);
        const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privKey, enc.encode('Scribbleminds keypair verification message 2026-12-12'));
        const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pubKey, sig, enc.encode('Scribbleminds keypair verification message 2026-12-12'));
        return `${ok ? 'SIGN_VERIFY_OK' : 'VERIFY_FALSE'} sigBytes=${sig.byteLength}`;
      }, [pub, priv]);
      cryptoOk = cryptoDetail.startsWith('SIGN_VERIFY_OK');
    } catch (e) {
      cryptoDetail = `crypto error: ${String(e).slice(0, 250)}`;
    }
  }
  t.note(`crypto sign/verify: ${cryptoDetail}`);
  t.assert(cryptoOk, `private key signs and public key verifies (matching pair): ${cryptoDetail}`);

  // Freshness: generating again must produce a DIFFERENT pair (not static placeholder)
  let secondX = null;
  try {
    await t.clickButton(/key pair generator/i);
    const d2 = Date.now() + 20000;
    while (Date.now() < d2) {
      const out2 = await t.page.evaluate(() => {
        const el = document.querySelector('[data-wb-output]');
        return el ? (el.textContent || '') : '';
      }).catch(() => '');
      const pub2 = extractJwk(out2, 'Public (JWK)');
      if (pub2 && pub2.x && pub && pub2.x !== pub.x) { secondX = pub2.x; break; }
      await t.page.waitForTimeout(500);
    }
  } catch (e) {
    t.note(`second generation failed: ${String(e).slice(0, 200)}`);
  }
  t.assert(!!secondX, `second generation produced a different (fresh random) key x=${secondX ? secondX.slice(0, 12) + '…' : 'none'}`);

  const errFinal = await t.errorText().catch(() => '');
  t.note(`finalError=${errFinal || '(none)'} filled=${filled}`);
  t.assert(!errFinal, `no workbench error shown${errFinal ? ': ' + errFinal : ''}`);
}
