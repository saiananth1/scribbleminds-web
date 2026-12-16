export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading() || '').trim();
  t.assert(/Random Hex & Base64 Keys/i.test(heading), `heading is Random Hex & Base64 Keys: "${heading}"`);

  const bodyText = await t.page.locator('body').innerText();
  t.assert(/Byte length \(8–256\)|Byte length/.test(bodyText), 'shows Byte length control label');
  t.assert(/How many/.test(bodyText), 'shows How many control label');
  t.assert(/Output format/.test(bodyText), 'shows Output format control label');
  t.assert(/Hexadecimal/.test(bodyText), 'shows Hexadecimal encoding choice');
  t.assert(/URL-safe Base64URL/.test(bodyText), 'shows Base64URL encoding choice');
  t.assert(/Generate Keys/.test(bodyText), 'shows Generate Keys action button');

  const controls = await t.page.evaluate(() =>
    [...document.querySelectorAll('[data-wb-field], input, select, textarea')].map((el) => `${el.name || '?'}:${el.type || el.tagName} val=${el.value}`),
  );
  t.note(`controls: ${controls.join(' | ')}`);
  const present = (name) => controls.some((c) => c.startsWith(`${name}:`));
  t.assert(present('bytes'), 'bytes field present');
  t.assert(present('count'), 'count field present');
  t.assert(present('encoding'), 'encoding field present');

  async function outputLines() {
    const out = await t.outputText();
    return out.split('\n').map((s) => s.trim()).filter(Boolean);
  }
  async function metaText() {
    return t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-meta]');
      return el ? (el.textContent || '').trim() : '';
    }).catch(() => '');
  }
  async function waitForLines(expectedCount, label, matchFn) {
    const started = Date.now();
    let lines = await outputLines();
    while (Date.now() - started < 12000) {
      lines = await outputLines();
      if (lines.length === expectedCount && lines.every(matchFn)) break;
      await t.page.waitForTimeout(250);
    }
    t.note(`${label}: lines=${lines.length} lens=${lines.map((l) => l.length).join(',')} meta="${await metaText()}" first="${lines[0] || ''}"`);
    return lines;
  }
  async function generate(label) {
    await t.clickButton(/Generate Keys/i);
    await t.page.waitForTimeout(400);
    const settled = await t.waitSettled(15000).catch(() => ({ kind: 'timeout' }));
    t.note(`${label} settled=${settled.kind}${settled.error ? ` error=${settled.error}` : ''}`);
  }
  function decodedLen(line, encoding) {
    try {
      if (encoding === 'hex') return Buffer.from(line, 'hex').length;
      return Buffer.from(line, 'base64url').length; // node accepts both std base64url chars for base64 too; for std we use base64 below
    } catch { return -1; }
  }
  function decodedLenStd(line) {
    try { return Buffer.from(line, 'base64').length; } catch { return -1; }
  }

  // --- Run 1 (primary): realistic API secret — 3x 32-byte (256-bit) hex keys ---
  await t.fill('bytes', '32');
  await t.fill('count', '3');
  await t.fill('encoding', 'hex');
  const enc1 = await t.page.locator('select[name="encoding"], [name="encoding"]').first().inputValue().catch(() => '');
  const bytesVal1 = await t.page.locator('input[name="bytes"]').first().inputValue().catch(() => '');
  const countVal1 = await t.page.locator('input[name="count"]').first().inputValue().catch(() => '');
  t.assert(bytesVal1 === '32', `bytes field holds custom 32 (got "${bytesVal1}")`);
  t.assert(countVal1 === '3', `count field holds custom 3 (got "${countVal1}")`);
  t.assert(enc1 === 'hex', `encoding field holds hex (got "${enc1}")`);

  await generate('run1');
  const lines1 = await waitForLines(3, 'run1 32-byte hex x3', (l) => /^[0-9a-f]+$/.test(l) && l.length === 64);
  t.assert(lines1.length === 3, `run1: exactly 3 keys (got ${lines1.length})`);
  t.assert(lines1.every((l) => /^[0-9a-f]{64}$/.test(l)), `run1: every key is 64 lowercase hex chars = 32 bytes (got ${lines1.map((l) => l.length).join(',')})`);
  t.assert(lines1.every((l) => decodedLen(l, 'hex') === 32), 'run1: every hex key decodes to exactly 32 bytes');
  t.assert(new Set(lines1).size === lines1.length && lines1.length > 0, 'run1: all keys distinct/non-empty');
  const meta1 = await metaText();
  t.assert(/3\s*×\s*32-byte key\(s\) \(hex\)/.test(meta1), `run1 meta confirms 3 x 32-byte (hex): "${meta1}"`);
  const err1 = await t.errorText();
  t.assert(!err1, `run1: no tool error${err1 ? `: ${err1}` : ''}`);

  // --- Run 2: 4x 16-byte URL-safe Base64URL keys (e.g. tokens safe in URLs) ---
  await t.fill('bytes', '16');
  await t.fill('count', '4');
  await t.fill('encoding', 'base64url');
  await generate('run2');
  const lines2 = await waitForLines(4, 'run2 16-byte base64url x4', (l) => /^[A-Za-z0-9_-]+$/.test(l) && l.length === 22);
  t.assert(lines2.length === 4, `run2: exactly 4 keys (got ${lines2.length})`);
  t.assert(lines2.every((l) => /^[A-Za-z0-9_-]{22}$/.test(l)), `run2: every key is 22-char base64url (16 bytes, no padding) (got ${lines2.map((l) => l.length).join(',')})`);
  t.assert(lines2.every((l) => !/[+/=]/.test(l)), 'run2: no standard-base64-only chars (+/=) — URL-safe');
  t.assert(lines2.every((l) => decodedLen(l, 'base64url') === 16), 'run2: every base64url key decodes to exactly 16 bytes');
  t.assert(new Set(lines2).size === lines2.length && lines2.length > 0, 'run2: all keys distinct/non-empty');
  const meta2 = await metaText();
  t.assert(/4\s*×\s*16-byte key\(s\) \(base64url\)/.test(meta2), `run2 meta confirms 4 x 16-byte (base64url): "${meta2}"`);
  t.assert(lines2.every((l) => !lines1.includes(l)), 'run2: keys freshly generated (not reused from run1)');

  // --- Run 3: 2x 24-byte standard Base64 keys ---
  await t.fill('bytes', '24');
  await t.fill('count', '2');
  await t.fill('encoding', 'base64');
  await generate('run3');
  const lines3 = await waitForLines(2, 'run3 24-byte base64 x2', (l) => /^[A-Za-z0-9+/]+={0,2}$/.test(l) && l.length === 32);
  t.assert(lines3.length === 2, `run3: exactly 2 keys (got ${lines3.length})`);
  t.assert(lines3.every((l) => /^[A-Za-z0-9+/]+={0,2}$/.test(l) && l.length === 32), `run3: every key is 32-char standard Base64 (24 bytes) (got ${lines3.map((l) => l.length).join(',')})`);
  t.assert(lines3.every((l) => decodedLenStd(l) === 24), 'run3: every Base64 key decodes to exactly 24 bytes');
  t.assert(new Set(lines3).size === lines3.length && lines3.length > 0, 'run3: all keys distinct/non-empty');
  const meta3 = await metaText();
  t.assert(/2\s*×\s*24-byte key\(s\) \(base64\)/.test(meta3), `run3 meta confirms 2 x 24-byte (base64): "${meta3}"`);
  const err3 = await t.errorText();
  t.assert(!err3, `run3: no tool error${err3 ? `: ${err3}` : ''}`);

  t.note(`run1[0]=${lines1[0] || ''} run2[0]=${lines2[0] || ''} run3[0]=${lines3[0] || ''}`);
}
