import crypto from 'node:crypto';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/HMAC/i.test(h || ''), `heading mentions HMAC: ${h}`);

  // Verify controls exist by field name / label presence
  const inputCount = await t.page.locator('textarea[name="input"]').count();
  const secretCount = await t.page.locator('input[name="secret"]').count();
  const algCount = await t.page.locator('select[name="algorithm"]').count();
  t.assert(inputCount === 1, `message payload textarea present (count=${inputCount})`);
  t.assert(secretCount === 1, `secret key input present (count=${secretCount})`);
  t.assert(algCount === 1, `algorithm select present (count=${algCount})`);
  const algOptions = await t.page.locator('select[name="algorithm"] option').allTextContents();
  t.note(`algorithm options: ${algOptions.join(',')}`);
  t.assert(algOptions.some((o) => /SHA-256/.test(o)) && algOptions.some((o) => /SHA-512/.test(o)), 'algorithm offers SHA-256 and SHA-512');

  // Custom realistic webhook payload (NOT the built-in sample)
  const message = '{"event":"order.shipped","order_id":"ORD-84291","amount":12999,"currency":"USD"}';
  const secret = 'whsec_live_7Qp2xR9mK4vT8nB3sD6fH1jL5';

  async function pollFor(hex, label) {
    let out = '';
    let meta = '';
    for (let i = 0; i < 40; i++) {
      out = await t.outputText();
      meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
      if (out && out.includes(hex)) break;
      await t.page.waitForTimeout(500);
    }
    t.note(`${label} output: ${out.slice(0, 300)} | meta: ${meta}`);
    return { out, meta: meta || '' };
  }

  // --- Run 1: SHA-256 (default algorithm) ---
  const expected256Buf = crypto.createHmac('sha256', secret).update(message, 'utf8').digest();
  const hex256 = expected256Buf.toString('hex');
  const b64_256 = expected256Buf.toString('base64');
  t.note(`expected SHA256 hex=${hex256} b64=${b64_256}`);

  await t.fill('input', message);
  await t.fill('secret', secret);
  await t.fill('algorithm', 'SHA-256');
  await t.clickButton(/Compute HMAC/);
  const r1 = await pollFor(hex256, 'SHA-256 run');
  t.assert(r1.out.includes(hex256), `SHA-256 output contains correct hex ${hex256.slice(0, 32)}...`);
  t.assert(r1.out.includes(b64_256), 'SHA-256 output contains correct Base64 signature');
  t.assert(/Hex:/.test(r1.out) && /Base64:/.test(r1.out), 'SHA-256 output labels Hex and Base64 lines');
  t.assert(/HMAC-SHA-256/.test(r1.meta), `SHA-256 meta shows HMAC-SHA-256 (meta=${r1.meta})`);
  t.assert(!/Enter input or click Try sample/.test(r1.out), 'SHA-256 placeholder replaced by real output');
  const noErr = await t.errorText();
  t.assert(!noErr, `no error after SHA-256 run (err=${noErr || 'none'})`);

  // --- Run 2: SHA-512 with same custom payload/secret (customer switches algorithm) ---
  const expected512Buf = crypto.createHmac('sha512', secret).update(message, 'utf8').digest();
  const hex512 = expected512Buf.toString('hex');
  const b64_512 = expected512Buf.toString('base64');
  t.note(`expected SHA512 hex=${hex512.slice(0, 64)}... len=${hex512.length}`);
  t.assert(hex512.length === 128, 'expected SHA-512 hex is 128 chars');

  await t.fill('algorithm', 'SHA-512');
  // re-fill message/secret defensively (in case switching clears nothing, values persist)
  await t.fill('input', message);
  await t.fill('secret', secret);
  await t.clickButton(/Compute HMAC/);
  const r2 = await pollFor(hex512, 'SHA-512 run');
  t.assert(r2.out.includes(hex512), 'SHA-512 output contains correct 128-char hex');
  t.assert(r2.out.includes(b64_512), 'SHA-512 output contains correct Base64 signature');
  t.assert(/HMAC-SHA-512/.test(r2.meta), `SHA-512 meta shows HMAC-SHA-512 (meta=${r2.meta})`);
  t.assert(!r2.out.includes(hex256) || hex256 === hex512, 'SHA-512 output is not stale SHA-256 hex');

  const err2 = await t.errorText();
  t.assert(!err2, `no error after SHA-512 run (err=${err2 || 'none'})`);
  t.note('custom payload+secret verified for both SHA-256 and SHA-512 independently via node:crypto');
}
