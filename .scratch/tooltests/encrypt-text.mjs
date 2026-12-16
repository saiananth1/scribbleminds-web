export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/Encrypt Text/i.test(heading), `heading is Encrypt Text: "${heading}"`);
  t.assert(/AES-GCM/i.test(heading), `heading mentions AES-GCM: "${heading}"`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Plaintext message/i.test(bodyText), 'shows Plaintext message label');
  t.assert(/Encryption passphrase/i.test(bodyText), 'shows Encryption passphrase label');
  t.assert(/Encrypt Text/.test(bodyText), 'shows Encrypt Text action button in page text');

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount === 1, `plaintext textarea[name=input] present (count=${textareaCount})`);

  const passLoc = t.page.locator('input[name="passphrase"]').first();
  t.assert((await passLoc.count()) === 1, 'passphrase input present');
  const passType = await passLoc.getAttribute('type').catch(() => '');
  t.assert(passType === 'password', `passphrase input is type=password (got "${passType}")`);

  const encBtnCount = await t.page.getByRole('button', { name: 'Encrypt Text' }).count();
  t.assert(encBtnCount > 0, `primary "Encrypt Text" button present (count=${encBtnCount})`);

  // Realistic customer secret (own input, NOT Try sample)
  const secret = 'Vault recovery note for Maya Chen: midnight-orchid-7419, backup code 842-119. Rotate after Dec 31, 2026.';
  const passphrase = 'Tr0pic!Lantern-42';
  const wrongPassphrase = 'WrongPassphrase-99';
  t.note(`secret len=${secret.length} bytes=${Buffer.byteLength(secret, 'utf8')} passphraseLen=${passphrase.length}`);

  // --- Negative check first: too-short passphrase must be rejected ---
  await t.fill('input', secret);
  await t.fill('passphrase', 'abc');
  await t.clickButton('Encrypt Text');
  let shortErr = '';
  const shortStart = Date.now();
  while (Date.now() - shortStart < 10000) {
    shortErr = await t.errorText().catch(() => '');
    if (shortErr) break;
    // also check body for the validation wording
    const bt = await t.page.locator('body').innerText().catch(() => '');
    if (/at least 4 characters/i.test(bt)) { shortErr = 'body: at least 4 characters'; break; }
    await t.page.waitForTimeout(300);
  }
  t.note(`short-passphrase error: "${shortErr}"`);
  t.assert(/passphrase/i.test(shortErr) && /4/.test(shortErr), `short passphrase (<4) rejected with passphrase/4 error (got "${shortErr}")`);

  // --- Primary real use: encrypt custom secret with strong passphrase ---
  await t.fill('input', secret);
  await t.fill('passphrase', passphrase);
  const inputVal = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  const passVal = await passLoc.inputValue().catch(() => '');
  t.assert(inputVal === secret, 'plaintext field holds exact custom secret');
  t.assert(passVal === passphrase, 'passphrase field holds exact custom passphrase');

  await t.clickButton('Encrypt Text');

  // Poll specifically for sm1: ciphertext (waitSettled alone might trip on placeholder)
  async function waitForCiphertext(previous, timeoutMs = 20000) {
    const started = Date.now();
    let out = '';
    while (Date.now() - started < timeoutMs) {
      out = (await t.outputText().catch(() => '')) || '';
      const m = out.match(/sm1:[A-Za-z0-9\-_]+/);
      if (m && m[0] !== previous) return { out, cipher: m[0] };
      const err = await t.errorText().catch(() => '');
      if (err && !m) { t.note(`error while waiting for ciphertext: ${err}`); break; }
      await t.page.waitForTimeout(300);
    }
    return { out, cipher: ((out || '').match(/sm1:[A-Za-z0-9\-_]+/) || [])[0] || '' };
  }

  const first = await waitForCiphertext(null);
  t.note(`first output[0:300]: ${(first.out || '').slice(0, 300)}`);
  const cipher1 = first.cipher || '';
  t.assert(cipher1.startsWith('sm1:'), `output contains sm1: ciphertext prefix (got "${cipher1.slice(0, 40)}...")`);
  t.assert(cipher1.length > 20, `ciphertext is non-trivial length (len=${cipher1.length})`);
  t.assert(/^sm1:[A-Za-z0-9\-_]+$/.test(cipher1), 'ciphertext payload is base64url characters only');

  const errAfterEnc = await t.errorText().catch(() => '');
  t.assert(!errAfterEnc || !/passphrase|encrypt/i.test(errAfterEnc), `no encryption error after valid run${errAfterEnc ? `: ${errAfterEnc}` : ''}`);

  // Semantic: ciphertext must NOT leak plaintext or passphrase
  t.assert(!cipher1.includes(secret), 'ciphertext does not contain the full plaintext secret');
  t.assert(!cipher1.includes('midnight-orchid'), 'ciphertext does not contain distinctive plaintext substring midnight-orchid');
  t.assert(!cipher1.includes('Maya Chen'), 'ciphertext does not contain distinctive plaintext substring "Maya Chen"');
  t.assert(!cipher1.includes(passphrase), 'ciphertext does not contain the passphrase');

  // Semantic: decoded packed length = 16 salt + 12 IV + plaintext bytes + 16 GCM tag
  const payload = cipher1.slice(4);
  let decodedLen = -1;
  try { decodedLen = Buffer.from(payload, 'base64url').length; } catch (e) { t.note(`decode failed: ${e.message}`); }
  const expectedLen = 16 + 12 + Buffer.byteLength(secret, 'utf8') + 16;
  t.note(`decodedLen=${decodedLen} expected=${expectedLen} payloadLen=${payload.length}`);
  t.assert(decodedLen === expectedLen, `decoded ciphertext length = salt16+iv12+plaintext(${Buffer.byteLength(secret, 'utf8')})+tag16 = ${expectedLen} (got ${decodedLen})`);

  // Meta should disclose algorithm (check meta element / body)
  const metaText = await t.page.evaluate(() => {
    const el = document.querySelector('[data-wb-meta]');
    return el ? (el.textContent || '').trim() : '';
  }).catch(() => '');
  const bodyAfter = await t.page.locator('body').innerText().catch(() => '');
  t.note(`meta: "${metaText}"`);
  t.assert(/AES-256-GCM/.test(metaText) || /AES-256-GCM/.test(bodyAfter), 'meta/body mentions AES-256-GCM after encryption');
  t.assert(/PBKDF2/.test(metaText) || /PBKDF2/.test(bodyAfter), 'meta/body mentions PBKDF2 after encryption');

  // --- Re-encrypt same input: random salt/IV must yield different ciphertext ---
  await t.fill('input', secret);
  await t.fill('passphrase', passphrase);
  await t.clickButton('Encrypt Text');
  const second = await waitForCiphertext(cipher1);
  const cipher2 = second.cipher || '';
  t.note(`second cipher prefix: ${cipher2.slice(0, 40)}...`);
  t.assert(cipher2.startsWith('sm1:'), 'second encryption also produces sm1: ciphertext');
  t.assert(cipher2 !== cipher1 && cipher2.length > 0, 're-encryption of same plaintext+passphrase yields different ciphertext (random salt/IV)');

  // --- Round-trip verification on paired decrypt-text page ---
  await t.page.goto('http://127.0.0.1:4361/security-tools/decrypt-text/', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await t.page.waitForTimeout(800);
  const decHeading = ((await t.heading()) || '').trim();
  t.note(`decrypt heading: ${decHeading}`);
  t.assert(/Decrypt Text/i.test(decHeading), `decrypt page heading correct: "${decHeading}"`);

  // Correct passphrase must restore exact secret
  await t.fill('input', cipher1);
  await t.fill('passphrase', passphrase);
  await t.clickButton('Decrypt Text');
  let plain = '';
  const decStart = Date.now();
  while (Date.now() - decStart < 20000) {
    plain = ((await t.outputText().catch(() => '')) || '').trim();
    if (plain === secret) break;
    const err = await t.errorText().catch(() => '');
    if (err) { t.note(`decrypt error: ${err}`); break; }
    await t.page.waitForTimeout(300);
  }
  t.note(`decrypted: "${plain.slice(0, 200)}"`);
  t.assert(plain === secret, `decrypt-text round-trip restores exact custom secret (got "${plain.slice(0, 120)}")`);

  // Wrong passphrase must fail on decrypt page
  await t.fill('input', cipher1);
  await t.fill('passphrase', wrongPassphrase);
  await t.clickButton('Decrypt Text');
  let wrongErr = '';
  const wrongStart = Date.now();
  while (Date.now() - wrongStart < 15000) {
    wrongErr = await t.errorText().catch(() => '');
    if (wrongErr) break;
    await t.page.waitForTimeout(300);
  }
  t.note(`wrong-passphrase decrypt error: "${wrongErr}"`);
  t.assert(/Decryption failed|passphrase|ciphertext/i.test(wrongErr), `wrong passphrase decryption is rejected with an error (got "${wrongErr}")`);

  t.note(`cipher1=${cipher1}`);
  t.note(`cipher2=${cipher2}`);
}
