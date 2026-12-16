import { createHmac } from 'node:crypto';

function base32Decode(secret) {
  const clean = secret.toUpperCase().replace(/[^A-Z2-7]/g, '');
  const ALPH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0, val = 0;
  const bytes = [];
  for (const ch of clean) {
    val = (val << 5) | ALPH.indexOf(ch);
    bits += 5;
    if (bits >= 8) { bytes.push((val >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(bytes);
}

function totpFor(secret, counter) {
  const key = base32Decode(secret);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac('sha1', key).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const codeInt = ((hmac[offset] & 0x7f) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
  return String(codeInt % 1000000).padStart(6, '0');
}

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(h && /totp|2fa/i.test(h), `heading mentions TOTP/2FA: ${h}`);

  const bodyText = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/Base32 secret/.test(bodyText), 'Base32 secret label present');
  t.assert(/Generate TOTP/.test(bodyText), 'Generate TOTP action present');
  const btnCount = await t.page.getByRole('button', { name: 'Generate TOTP' }).count();
  t.assert(btnCount > 0, 'Generate TOTP button present');

  const initialVal = await t.page.evaluate(() => {
    const el = document.querySelector('input[name="input"], textarea[name="input"]');
    return el ? el.value : '';
  });
  t.note(`initial field value: ${initialVal}`);

  // Custom realistic input: RFC 4226/6238 SHA-1 test secret ("12345678901234567890"),
  // distinct from the prefilled default JBSWY3DPEHPK3PXP.
  const customSecret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  await t.fill('input', customSecret);
  const filledVal = await t.page.evaluate(() => {
    const el = document.querySelector('input[name="input"], textarea[name="input"]');
    return el ? el.value : '';
  });
  t.assert(filledVal === customSecret, `field filled with custom secret: ${filledVal}`);

  // Customer primary action
  await t.clickButton(/Generate TOTP/);

  // Poll until output reflects OUR custom secret (not placeholder / default auto-run).
  // Accept current or immediately previous 30s window to survive boundary rollover.
  let lastOut = '';
  let lastMeta = '';
  let matchedExpected = null;
  let lastExpecteds = [];
  for (let i = 0; i < 40; i++) {
    lastOut = (await t.outputText()).trim();
    lastMeta = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-meta]');
      return el ? (el.textContent || '').trim() : '';
    }).catch(() => '');
    const counter = Math.floor(Date.now() / 1000 / 30);
    lastExpecteds = [totpFor(customSecret, counter), totpFor(customSecret, counter - 1)];
    if (/^\d{6}$/.test(lastOut) && lastExpecteds.includes(lastOut)) {
      matchedExpected = lastOut;
      break;
    }
    const err = await t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-error]');
      return el && !el.hidden ? (el.textContent || '').trim() : '';
    }).catch(() => '');
    if (err) { t.note(`error during poll: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }

  t.note(`customSecret=${customSecret} output=${JSON.stringify(lastOut)} meta=${JSON.stringify(lastMeta)} expecteds=${lastExpecteds.join(',')}`);

  t.assert(/^\d{6}$/.test(lastOut), `output is exactly 6 digits: ${JSON.stringify(lastOut)}`);
  t.assert(matchedExpected !== null && matchedExpected === lastOut, `output equals expected TOTP for custom secret (current/prev window): expected one of ${lastExpecteds.join(',')}, got ${lastOut}`);
  t.assert(/6-digit TOTP/.test(lastMeta), `meta describes 6-digit TOTP: ${lastMeta}`);
  t.assert(/valid for ~\d+s/.test(lastMeta), `meta shows remaining validity: ${lastMeta}`);

  const errText = await t.page.evaluate(() => {
    const el = document.querySelector('#tool-form-error, [data-wb-error], [role="alert"]');
    if (!el || el.hidden) return '';
    return (el.textContent || '').trim();
  }).catch(() => '');
  t.assert(!errText, `no error shown: ${errText}`);

  // Secondary sanity: formatting a secret with spaces/different case (common paste from authenticator apps)
  // should clean to same alpha set. Use lowercase spaced version of a second secret and verify its expected code.
  const custom2 = 'jbsw y3dp ehpk 3pxp';
  const custom2Clean = 'JBSWY3DPEHPK3PXP';
  await t.fill('input', custom2);
  await t.clickButton(/Generate TOTP/);
  let lastOut2 = '';
  let matched2 = false;
  let exp2 = [];
  for (let i = 0; i < 30; i++) {
    lastOut2 = (await t.outputText()).trim();
    const counter = Math.floor(Date.now() / 1000 / 30);
    exp2 = [totpFor(custom2Clean, counter), totpFor(custom2Clean, counter - 1)];
    if (/^\d{6}$/.test(lastOut2) && exp2.includes(lastOut2)) { matched2 = true; break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`second secret cleaned output=${lastOut2} expecteds=${exp2.join(',')}`);
  t.assert(matched2, `lowercase/spaced secret cleans and yields expected TOTP: got ${lastOut2}, expected ${exp2.join('/')}`);
}
