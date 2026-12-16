export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/secret/i.test(heading), `heading mentions Secret: ${heading}`);

  // Controls for the primary use case must be present
  const hasBytes = await t.page.locator('input[name="bytes"]').count();
  const hasCount = await t.page.locator('input[name="count"]').count();
  const hasEncoding = await t.page.locator('select[name="encoding"]').count();
  const hasRun = await t.page.getByRole('button', { name: /Secret Key Generator/i }).count();
  t.assert(hasBytes > 0, 'bytes numeric control present');
  t.assert(hasCount > 0, 'count numeric control present');
  t.assert(hasEncoding > 0, 'encoding select present');
  t.assert(hasRun > 0, 'primary run button "Secret Key Generator" present');

  // CUSTOM realistic input distinct from defaults (32 bytes / 5 / hex):
  // 20 bytes, 3 keys, base64  => each key is 28-char base64 ending in one '='
  await t.fill('bytes', '20');
  await t.fill('count', '3');
  await t.fill('encoding', 'base64');
  const bytesVal = await t.page.locator('input[name="bytes"]').inputValue();
  const countVal = await t.page.locator('input[name="count"]').inputValue();
  const encVal = await t.page.locator('select[name="encoding"]').inputValue();
  t.note(`custom inputs bytes=${bytesVal} count=${countVal} encoding=${encVal}`);
  t.assert(bytesVal === '20' && countVal === '3' && encVal === 'base64', 'custom values applied to fields (20 / 3 / base64)');

  await t.clickButton(/Secret Key Generator/i);

  // Poll until output/meta reflect OUR custom input (waitSettled can see placeholder)
  const expectedMeta = '3 secret(s), 20 bytes each (base64).';
  let meta = '';
  let output = '';
  let firstRunLines = [];
  for (let i = 0; i < 40; i++) {
    meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
    output = await t.outputText();
    const lines = (output || '').split('\n').map((s) => s.trim()).filter(Boolean);
    if ((meta || '').trim() === expectedMeta && lines.length === 3) {
      firstRunLines = lines;
      break;
    }
    await t.page.waitForTimeout(500);
  }
  t.note(`meta: ${meta}`);
  t.note(`output lines: ${JSON.stringify(firstRunLines)}`);
  t.assert((meta || '').trim() === expectedMeta, `meta reflects custom 20-byte x3 base64 request: ${expectedMeta}`);
  t.assert(firstRunLines.length === 3, `exactly 3 secret lines produced (got ${firstRunLines.length})`);

  // Semantic verification: 20 bytes -> 28-char canonical base64 with single '=' pad
  const b64re = /^[A-Za-z0-9+/]{27}=$/;
  t.assert(firstRunLines.every((l) => l.length === 28), 'every secret is 28 chars (20 bytes base64)');
  t.assert(firstRunLines.every((l) => b64re.test(l)), 'every secret matches base64 alphabet with trailing = pad');
  let decodeOk = true;
  for (const l of firstRunLines) {
    try {
      const buf = Buffer.from(l, 'base64');
      if (buf.length !== 20 || buf.toString('base64') !== l) decodeOk = false;
    } catch { decodeOk = false; }
  }
  t.assert(decodeOk, 'every secret canonically decodes to exactly 20 bytes');
  t.assert(new Set(firstRunLines).size === 3, 'all 3 secrets are distinct');

  const err = await t.errorText();
  t.assert(!err, `no tool error displayed${err ? ': ' + err : ''}`);

  // Regenerate: fresh randomness should change the keys, same shape/meta
  if (firstRunLines.length === 3) {
    await t.clickButton(/Secret Key Generator/i);
    let secondLines = [];
    for (let i = 0; i < 40; i++) {
      output = await t.outputText();
      secondLines = (output || '').split('\n').map((s) => s.trim()).filter(Boolean);
      if (secondLines.length === 3 && secondLines[0] !== firstRunLines[0]) break;
      await t.page.waitForTimeout(500);
    }
    t.note(`second run lines: ${JSON.stringify(secondLines)}`);
    t.assert(secondLines.length === 3 && secondLines[0] !== firstRunLines[0], 'regeneration produces fresh different secrets');
    t.assert(secondLines.every((l) => b64re.test(l)), 'regenerated secrets retain 20-byte base64 shape');
  }
}
