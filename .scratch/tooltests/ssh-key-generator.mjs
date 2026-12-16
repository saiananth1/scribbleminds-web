export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading.trim()}`);
  t.assert(/SSH Key Generator/i.test(heading), `heading is SSH Key Generator (got: ${heading.trim()})`);

  // Controls present: comment input (name=comment) and primary run button
  const commentCount = await t.page.locator('input[name="comment"]').count();
  t.assert(commentCount > 0, 'comment input present (input[name="comment"])');

  const runBtnCount = await t.page.getByRole('button', { name: /SSH Key Generator/i }).count();
  t.assert(runBtnCount > 0, 'primary "SSH Key Generator" button present');

  const initialVal = commentCount
    ? await t.page.locator('input[name="comment"]').first().inputValue().catch(() => '')
    : '';
  t.note(`initial comment value: ${initialVal}`);

  // Realistic customer input: a personal key comment with spaces.
  // Tool replaces whitespace runs with '-' (see dev-extras), so expected:
  const customInput = 'alice@mbp-workflow test key';
  const expectedComment = 'alice@mbp-workflow-test-key';

  await t.fill('comment', customInput);
  const filledVal = await t.page.locator('input[name="comment"]').first().inputValue().catch(() => '');
  t.assert(filledVal === customInput, `comment field filled with custom value (got: ${filledVal})`);

  // Run the way a customer would: click the primary action button.
  // (liveRun may also auto-run on input; clicking ensures our custom value is used.)
  await t.clickButton(/SSH Key Generator/i);

  // Poll until output reflects OUR custom comment (not placeholder/default scribbleminds-browser)
  async function pollFor(predicate, timeoutMs = 30000) {
    const started = Date.now();
    let last = '';
    while (Date.now() - started < timeoutMs) {
      const out = await t.outputText();
      last = out;
      if (predicate(out)) return { ok: true, out };
      const err = await t.errorText();
      if (err && !out.includes('ecdsa-sha2-nistp256')) {
        // keep polling a bit in case a transient error clears, but record it
        t.note(`poll saw error: ${err}`);
      }
      await t.page.waitForTimeout(500);
    }
    return { ok: false, out: last };
  }

  const first = await pollFor((o) => o.includes(expectedComment) && o.includes('ecdsa-sha2-nistp256'));
  t.assert(first.ok, 'output appears containing custom comment alice@mbp-workflow-test-key and ecdsa-sha2-nistp256');
  if (!first.ok) {
    t.note(`output after timeout (first 500 chars): ${first.out.slice(0, 500)}`);
    const err = await t.errorText();
    t.assert(false, `timed out waiting for custom-comment output; error=${err || 'none'}`);
    return;
  }

  const out1 = first.out;
  t.note(`output first line: ${out1.split('\n')[0].slice(0, 220)}`);
  t.assert(!out1.includes('scribbleminds-browser'), 'output does not use default comment scribbleminds-browser');

  // Meta line is outside [data-wb-output]
  const meta = await t.page.evaluate(() => {
    const el = document.querySelector('[data-wb-meta]');
    return el ? (el.textContent || '').trim() : '';
  }).catch(() => '');
  t.note(`meta: ${meta}`);
  t.assert(/OpenSSH ECDSA/.test(meta), 'meta mentions OpenSSH ECDSA (nistp256)');

  // --- Semantic parse of authorized_keys line ---
  const firstLine = out1.split('\n').map((s) => s.trim()).find((s) => s.startsWith('ecdsa-sha2-nistp256')) || '';
  const tokens = firstLine.split(/\s+/).filter(Boolean);
  t.assert(tokens.length === 3, `authorized_keys line has 3 tokens (got ${tokens.length}: ${tokens.map((x) => x.slice(0, 30)).join(' | ')})`);
  t.assert(tokens[0] === 'ecdsa-sha2-nistp256', 'token0 is ecdsa-sha2-nistp256');
  t.assert(tokens[2] === expectedComment, `token2 is transformed custom comment ${expectedComment} (got ${tokens[2]})`);

  const blob = tokens[1] ? Buffer.from(tokens[1], 'base64') : Buffer.alloc(0);
  t.assert(blob.length === 104, `decoded public-key blob is 104 bytes (got ${blob.length})`);

  let embeddedOk = false;
  let pointPrefixOk = false;
  if (blob.length >= 104) {
    const len1 = blob.readUInt32BE(0);
    const s1 = blob.subarray(4, 4 + len1).toString('utf8');
    const off2 = 4 + len1;
    const len2 = blob.readUInt32BE(off2);
    const s2 = blob.subarray(off2 + 4, off2 + 4 + len2).toString('utf8');
    const off3 = off2 + 4 + len2;
    const len3 = blob.readUInt32BE(off3);
    const pointStart = off3 + 4;
    pointPrefixOk = len3 === 65 && blob[pointStart] === 0x04;
    embeddedOk = s1 === 'ecdsa-sha2-nistp256' && s2 === 'nistp256' && len1 === 19 && len2 === 8;
    t.note(`embedded: len1=${len1} s1=${s1} len2=${len2} s2=${s2} len3=${len3} pointPrefix=0x${(blob[pointStart] || 0).toString(16)}`);
  }
  t.assert(embeddedOk, 'blob embeds length-prefixed "ecdsa-sha2-nistp256" and "nistp256" strings');
  t.assert(pointPrefixOk, 'blob point is 65-byte uncompressed P-256 point (0x04 prefix)');

  // --- Private JWK section ---
  let jwk = null;
  const jwkMatch = out1.match(/Private key material \(JWK\):\s*(\{[\s\S]*\})/);
  t.assert(!!jwkMatch, 'output contains "Private key material (JWK): {...}" section');
  if (jwkMatch) {
    try { jwk = JSON.parse(jwkMatch[1].trim()); } catch (e) { t.note(`JWK parse failed: ${e}`); }
  }
  t.assert(!!jwk, 'private JWK parses as JSON');
  if (jwk) {
    t.assert(jwk.kty === 'EC', `JWK kty is EC (got ${jwk.kty})`);
    t.assert(jwk.crv === 'P-256', `JWK crv is P-256 (got ${jwk.crv})`);
    const lenOf = (v) => (typeof v === 'string' ? Buffer.from(v, 'base64url').length : 0);
    t.assert(lenOf(jwk.x) === 32 && lenOf(jwk.y) === 32 && lenOf(jwk.d) === 32,
      `JWK x/y/d each decode to 32 bytes (x=${lenOf(jwk.x)} y=${lenOf(jwk.y)} d=${lenOf(jwk.d)})`);

    // Public blob point must match JWK x/y exactly
    let xyMatch = false;
    if (blob.length >= 104) {
      const pt = blob.subarray(39, 104); // after 4+19 + 4+8 + 4 header bytes
      xyMatch = pt.subarray(1, 33).equals(Buffer.from(jwk.x, 'base64url'))
        && pt.subarray(33, 65).equals(Buffer.from(jwk.y, 'base64url'));
    }
    t.assert(xyMatch, 'public-key blob X/Y coordinates match private JWK x/y');
  }

  // Copy button appears for text output (customer can copy the key)
  const copyCount = await t.page.getByRole('button', { name: /Copy output/i }).count();
  t.assert(copyCount > 0, '"Copy output" button present after generation');

  const errAfter = await t.errorText();
  t.assert(!errAfter, `no tool error after generation (got: ${errAfter || 'none'})`);

  // --- Freshness: generating again yields a NEW key, same custom comment ---
  const firstB64 = tokens[1] || '';
  await t.clickButton(/SSH Key Generator/i);
  const second = await pollFor(
    (o) => {
      const line = o.split('\n').map((s) => s.trim()).find((s) => s.startsWith('ecdsa-sha2-nistp256')) || '';
      const tk = line.split(/\s+/).filter(Boolean);
      return tk.length === 3 && tk[2] === expectedComment && tk[1] && tk[1] !== firstB64;
    },
    30000
  );
  t.assert(second.ok, 'second generation produces a DIFFERENT public key blob with same custom comment');
  if (second.ok) {
    const line2 = second.out.split('\n').map((s) => s.trim()).find((s) => s.startsWith('ecdsa-sha2-nistp256')) || '';
    t.note(`second key differs: firstB64prefix=${firstB64.slice(0, 24)}... secondLine=${line2.slice(0, 120)}`);
    t.assert(Buffer.from(line2.split(/\s+/)[1], 'base64').length === 104, 'second key blob also decodes to 104 bytes');
  }

  const dl = await t.saveDownloads();
  t.note(`downloads captured: ${JSON.stringify(dl)} (tool returns text output, no file download expected)`);
}
