export default async function run(t) {
  const secret = 'Project Aurora confidential launch code: FALCON-42-BLUE, valid only 2026-12-12.';
  const passphrase = 'moonlight-velvet-42!';
  const wrongPassphrase = 'wrong-passphrase-99';

  async function out() {
    try {
      if (typeof t.outputText === 'function') return ((await t.outputText()) || '').trim();
    } catch {}
    return (((await t.page.locator('[data-wb-output]').textContent().catch(() => '')) || '').trim());
  }
  async function errText() {
    try {
      if (typeof t.errorText === 'function') return ((await t.errorText()) || '').trim();
    } catch {}
    return (((await t.page.locator('[data-wb-error]').textContent().catch(() => '')) || '').trim());
  }
  async function poll(timeoutMs, fn, retryClick) {
    const start = Date.now();
    let lastRetry = 0;
    while (Date.now() - start < timeoutMs) {
      const v = await fn();
      if (v) return v;
      if (retryClick && Date.now() - lastRetry > 3500) {
        lastRetry = Date.now();
        try { await retryClick(); } catch {}
      }
      await t.page.waitForTimeout(300);
    }
    return null;
  }

  // (1) Open decrypt-text page and verify heading / controls
  await t.goto();
  let origin = 'http://127.0.0.1:4361';
  try { origin = new URL(t.page.url()).origin; } catch {}
  const h = await t.heading();
  t.note(`decrypt url=${t.page.url()} heading=${h}`);
  t.assert(!!h && /decrypt/i.test(h), `decrypt-text heading present: ${h}`);
  t.assert((await t.page.locator('textarea[name="input"]').count()) >= 1, 'ciphertext textarea (name=input) present');
  t.assert((await t.page.locator('input[name="passphrase"][type="password"]').count()) >= 1, 'decryption passphrase password field present');
  t.assert((await t.page.getByRole('button', { name: /Decrypt Text/i }).count()) >= 1, 'Decrypt Text primary button present');
  t.assert((await t.page.getByRole('button', { name: /Try sample/i }).count()) >= 1, 'Try sample button present');
  const inputLabel = await t.page.locator('label[for="wb-decrypt-text-input"]').textContent().catch(() => '');
  t.assert(/ciphertext/i.test(inputLabel || ''), `ciphertext label present: ${(inputLabel || '').trim()}`);

  // (2) Encrypt a CUSTOM secret via the paired encrypt-text page (real customer flow)
  await t.page.goto(`${origin}/security-tools/encrypt-text/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await t.page.waitForTimeout(900);
  const eh = await t.heading();
  t.note(`encrypt url=${t.page.url()} heading=${eh}`);
  t.assert(!!eh && /encrypt/i.test(eh), `encrypt-text heading present: ${eh}`);
  await t.fill('input', secret);
  await t.fill('passphrase', passphrase);
  await t.clickButton(/Encrypt Text/i);

  const cipher = await poll(30000, async () => {
    const o = await out();
    const m = o.match(/sm1:[A-Za-z0-9\-_]+/);
    return m ? m[0] : null;
  }, async () => { await t.clickButton(/Encrypt Text/i); });

  const encOut = await out();
  const encErr = await errText();
  t.note(`encrypt output=${encOut.slice(0, 140)} err=${encErr}`);
  t.assert(!!cipher, `encrypt-text produced sm1: ciphertext (len=${cipher ? cipher.length : 0})`);
  t.assert(!!cipher && cipher.length > 40, `ciphertext non-trivial length: ${cipher ? cipher.length : 0}`);
  t.assert(!!cipher && !cipher.includes('FALCON-42') && !encOut.includes(secret), 'ciphertext does not leak plaintext secret');
  if (!cipher) {
    t.assert(false, `could not obtain ciphertext to decrypt; encrypt output="${encOut.slice(0, 200)}" err="${encErr}"`);
    return;
  }

  // (3) Back to decrypt-text, paste OUR ciphertext, run with correct passphrase
  await t.goto();
  await t.page.waitForTimeout(700);
  const h2 = await t.heading();
  t.assert(!!h2 && /decrypt/i.test(h2), `returned to decrypt-text heading: ${h2}`);

  // Wrong passphrase must be rejected (semantic negative check)
  await t.fill('input', cipher);
  await t.fill('passphrase', wrongPassphrase);
  await t.clickButton(/Decrypt Text/i);
  const wrongErr = await poll(25000, async () => {
    const e = await errText();
    return /Decryption failed/i.test(e) ? e : null;
  }, async () => { await t.clickButton(/Decrypt Text/i); });
  t.assert(!!wrongErr, `wrong passphrase rejected with error: ${wrongErr || (await errText())}`);
  t.assert(!(await out()).includes(secret), 'wrong-passphrase output does not reveal secret');

  // Correct passphrase (customer primary action)
  await t.fill('passphrase', passphrase);
  await t.clickButton(/Decrypt Text/i);
  const plain = await poll(30000, async () => {
    const o = await out();
    return o.includes(secret) ? o : null;
  }, async () => { await t.clickButton(/Decrypt Text/i); });

  const finalOut = await out();
  const finalErr = await errText();
  const meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
  t.note(`decrypt output="${finalOut.slice(0, 200)}" meta="${(meta || '').trim()}" err="${finalErr}" cipherPrefix="${cipher.slice(0, 40)}..."`);
  t.assert(!!plain, `decrypt-text output contains exact custom secret: ${finalOut.slice(0, 160)}`);
  t.assert(finalOut.trim() === secret, 'decrypted output exactly equals original custom secret (trimmed)');
  t.assert(/Decrypted successfully/i.test(meta || ''), `decrypt success meta present: ${(meta || '').trim()}`);
  t.assert(!finalErr, `no final error after correct decrypt: ${finalErr}`);
}
