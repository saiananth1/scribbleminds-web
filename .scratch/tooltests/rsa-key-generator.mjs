import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const heading = await t.heading();
  t.note(`heading: ${heading}`);
  t.assert(heading && /RSA Key Generator/i.test(heading), `heading is RSA Key Generator: ${heading}`);

  // Controls: bits number field + primary action button
  const bitsCount = await t.page.locator('input[name="bits"]').count();
  t.assert(bitsCount > 0, `bits field present count=${bitsCount}`);
  const initialBits = bitsCount ? await t.page.locator('input[name="bits"]').first().inputValue().catch(() => '') : '';
  t.note(`initial bits value: ${initialBits}`);
  const btnCount = await t.page.getByRole('button', { name: 'RSA Key Generator' }).count();
  t.assert(btnCount > 0, 'RSA Key Generator primary button present');

  // PRIMARY real use case (custom, not Try sample):
  // A developer needs a stronger-than-default 3072-bit RSA-OAEP key pair
  // for a service, in PEM (SPKI public / PKCS#8 private) form to save.
  // 3072 is one of the supported sizes (2048/3072/4096) and differs from
  // the 2048 default, so output reflecting 3072 proves our input was used.
  await t.fill('bits', '3072');
  const setBits = await t.page.locator('input[name="bits"]').first().inputValue().catch(() => '');
  t.note(`bits after fill: ${setBits}`);
  t.assert(setBits === '3072', `bits input set to custom 3072 (got ${setBits})`);

  // Run the way a customer would: click the primary action button.
  // (Tool is liveRun, so it may also auto-run on change; clicking is still the customer path.)
  let clicked = false;
  try {
    await t.clickButton('RSA Key Generator');
    clicked = true;
    t.note('clicked primary button: RSA Key Generator');
  } catch (e) {
    t.note(`primary button click failed: ${String(e).slice(0, 200)}`);
  }
  t.assert(clicked, 'primary action button clicked');

  // Poll until output reflects OUR custom 3072 input (avoid default/placeholder false-positive).
  let out = '';
  let err = '';
  let found = false;
  for (let i = 0; i < 80; i++) {
    out = await t.outputText();
    err = await t.errorText();
    if (out.includes('RSA-3072') && out.includes('BEGIN PUBLIC KEY') && out.includes('BEGIN PRIVATE KEY')) {
      found = true;
      break;
    }
    if (err && i > 6) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`poll found3072=${found} error=${err || 'none'}`);
  t.note(`output head: ${(out || '').slice(0, 300).replace(/\n/g, ' | ')}`);
  t.note(`output length: ${(out || '').length}`);

  t.assert(found, 'output appeared reflecting custom 3072-bit input (RSA-3072 + both PEM headers)');
  t.assert(out.includes('RSA-3072 OAEP (SHA-256) key pair'), 'output title is RSA-3072 OAEP (SHA-256) key pair');
  t.assert(out.includes('-----BEGIN PUBLIC KEY-----'), 'output contains PEM PUBLIC KEY header');
  t.assert(out.includes('-----END PUBLIC KEY-----'), 'output contains PEM PUBLIC KEY footer');
  t.assert(out.includes('-----BEGIN PRIVATE KEY-----'), 'output contains PEM PRIVATE KEY header');
  t.assert(out.includes('-----END PRIVATE KEY-----'), 'output contains PEM PRIVATE KEY footer');
  t.assert(out.includes('Public key:') && out.includes('Private key'), 'output labels public and private sections');

  // PEM body sanity: base64 lines between BEGIN/END, substantial length for 3072-bit keys.
  const pubMatch = out.match(/-----BEGIN PUBLIC KEY-----\s+([A-Za-z0-9+/=\s]+?)\s+-----END PUBLIC KEY-----/);
  const privMatch = out.match(/-----BEGIN PRIVATE KEY-----\s+([A-Za-z0-9+/=\s]+?)\s+-----END PRIVATE KEY-----/);
  t.assert(!!pubMatch, 'public PEM block parses with base64 body');
  t.assert(!!privMatch, 'private PEM block parses with base64 body');
  const pubB64 = pubMatch ? pubMatch[1].replace(/\s+/g, '') : '';
  const privB64 = privMatch ? privMatch[1].replace(/\s+/g, '') : '';
  t.note(`pub b64 len=${pubB64.length} priv b64 len=${privB64.length}`);
  // 3072-bit SPKI ~392 DER bytes (~524 b64 chars); PKCS#8 private much larger.
  // Use conservative thresholds well above 2048 sizes would also need care:
  // priv for 3072 should be >2000 b64 chars, pub >400.
  t.assert(pubB64.length > 400, `public key base64 substantial for 3072-bit (>400, got ${pubB64.length})`);
  t.assert(privB64.length > 1500, `private key base64 substantial for 3072-bit (>1500, got ${privB64.length})`);
  t.assert(/^[A-Za-z0-9+/=]+$/.test(pubB64), 'public PEM body is valid base64 characters');
  t.assert(/^[A-Za-z0-9+/=]+$/.test(privB64), 'private PEM body is valid base64 characters');
  t.assert(pubB64 !== privB64, 'public and private key material differ');

  t.assert(!err, `no tool error banner (got: ${err || 'none'})`);

  // Download path: customer saves the generated .pem file.
  const dlClicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink returned: ${dlClicked}`);
  let saved = [];
  try { saved = await t.saveDownloads(); } catch (e) { t.note(`saveDownloads error: ${String(e).slice(0, 200)}`); }
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'at least one download captured via Download link');
  if (saved.length > 0) {
    t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
    const pem = saved.find((d) => /rsa-3072\.pem/i.test(d.name)) || saved[0];
    t.assert(/rsa-3072\.pem/i.test(pem.name), `download filename is rsa-3072.pem (got ${pem.name})`);
    t.assert(pem.bytes > 2000, `download size substantial for 3072-bit PEM pair (got ${pem.bytes})`);

    // Verify downloaded file content semantically (not just bytes/magic).
    const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'rsa-key-generator', pem.name);
    let content = '';
    try { content = fs.readFileSync(dlPath, 'utf8'); } catch (e) { t.note(`read download failed ${dlPath}: ${String(e).slice(0, 200)}`); }
    t.note(`download head: ${content.slice(0, 200).replace(/\n/g, ' | ')}`);
    t.assert(content.includes('RSA-3072'), 'downloaded PEM contains RSA-3072 label');
    t.assert(content.includes('-----BEGIN PUBLIC KEY-----') && content.includes('-----END PUBLIC KEY-----'), 'downloaded PEM has complete PUBLIC KEY block');
    t.assert(content.includes('-----BEGIN PRIVATE KEY-----') && content.includes('-----END PRIVATE KEY-----'), 'downloaded PEM has complete PRIVATE KEY block');
    // Downloaded content should match what was shown on screen (same generation).
    const dlPub = content.match(/-----BEGIN PUBLIC KEY-----\s+([A-Za-z0-9+/=\s]+?)\s+-----END PUBLIC KEY-----/);
    const dlPubB64 = dlPub ? dlPub[1].replace(/\s+/g, '') : '';
    t.assert(dlPubB64 === pubB64, 'downloaded public key matches on-screen public key');
  }

  const finalErr = await t.errorText().catch(() => '');
  t.assert(!finalErr, `no final error shown: ${finalErr || 'none'}`);
}
