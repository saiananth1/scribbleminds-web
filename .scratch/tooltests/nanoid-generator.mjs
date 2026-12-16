export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading() || '').trim();
  t.assert(/NanoID/i.test(heading), `heading is NanoID generator: "${heading}"`);

  const bodyText = await t.page.locator('body').innerText();
  t.assert(/ID length/.test(bodyText), 'shows ID length control label');
  t.assert(/Quantity/.test(bodyText), 'shows Quantity control label');
  t.assert(/Character set/.test(bodyText), 'shows Character set control label');
  t.assert(/Generate NanoIDs/.test(bodyText), 'shows Generate NanoIDs action button');
  t.assert(/URL-safe|Hexadecimal|Alphanumeric/.test(bodyText), 'shows character-set choices');

  const controls = await t.page.evaluate(() =>
    [...document.querySelectorAll('[data-wb-field], input[name], select[name]')].map(
      (el) => `${el.name}:${el.tagName}/${el.type || ''} val=${el.value} opts=${el.tagName === 'SELECT' ? [...el.options].map(o=>o.value).join(',') : ''}`,
    ),
  );
  t.note(`controls: ${controls.join(' | ')}`);
  t.assert(controls.some((c) => c.startsWith('length:')), 'length field present');
  t.assert(controls.some((c) => c.startsWith('count:')), 'count field present');
  t.assert(controls.some((c) => c.startsWith('alphabet:')), 'alphabet field present');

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
  async function waitForShape(expectedCount, expectedLen, expectedMetaRe, label) {
    const started = Date.now();
    let lines = await outputLines();
    let meta = await metaText();
    while (Date.now() - started < 15000) {
      lines = await outputLines();
      meta = await metaText();
      if (lines.length === expectedCount && lines.every((l) => l.length === expectedLen) && expectedMetaRe.test(meta)) break;
      await t.page.waitForTimeout(250);
    }
    t.note(`${label}: lines=${lines.length} lens=${lines.map((l) => l.length).join(',')} meta="${meta}" firstTwo=${JSON.stringify(lines.slice(0,2))}`);
    return lines;
  }
  async function generateAndWait(count, len, label) {
    await t.clickButton(/Generate NanoIDs/i);
    await t.page.waitForTimeout(400);
    const settled = await t.waitSettled(15000).catch(() => ({ kind: 'timeout' }));
    t.note(`${label} settled=${settled.kind}${settled.error ? ` error=${settled.error}` : ''}`);
    return waitForShape(count, len, new RegExp(`Generated ${count} ID\\(s\\) \\(${len} chars\\)`), label);
  }

  // --- Primary real customer use: 12-char URL-safe IDs, 3 at a time (non-default: default 21 x 8) ---
  // e.g. short session/token suffixes for a web app.
  await t.fill('length', '12');
  await t.fill('count', '3');
  await t.fill('alphabet', 'standard');
  const lenVal1 = await t.page.locator('input[name="length"]').first().inputValue().catch(() => '');
  const countVal1 = await t.page.locator('input[name="count"]').first().inputValue().catch(() => '');
  const alphVal1 = await t.page.locator('select[name="alphabet"]').first().inputValue().catch(() => '');
  t.assert(lenVal1 === '12', `length field holds custom value 12 (got "${lenVal1}")`);
  t.assert(countVal1 === '3', `count field holds custom value 3 (got "${countVal1}")`);
  t.assert(alphVal1 === 'standard', `alphabet field holds standard (got "${alphVal1}")`);

  const lines1 = await generateAndWait(3, 12, 'run1 12x3 standard');
  t.assert(lines1.length === 3, `run1: exactly 3 IDs (got ${lines1.length})`);
  t.assert(lines1.every((l) => l.length === 12), `run1: every ID is 12 chars (got ${lines1.map((l) => l.length).join(',')})`);
  t.assert(lines1.every((l) => /^[A-Za-z0-9_-]{12}$/.test(l)), `run1: every ID uses only URL-safe alphabet A-Za-z0-9_- : ${JSON.stringify(lines1)}`);
  t.assert(new Set(lines1).size === lines1.length, 'run1: all IDs distinct');
  const meta1 = await metaText();
  t.assert(/Generated 3 ID\(s\) \(12 chars\)/.test(meta1), `run1 meta confirms 3 x 12: "${meta1}"`);
  const err1 = await t.errorText();
  t.assert(!err1, `run1: no tool error${err1 ? `: ${err1}` : ''}`);

  // --- Second run: longer IDs, more of them, proves length/count drive output ---
  await t.fill('length', '24');
  await t.fill('count', '4');
  await t.fill('alphabet', 'standard');
  const lines2 = await generateAndWait(4, 24, 'run2 24x4 standard');
  t.assert(lines2.length === 4, `run2: exactly 4 IDs (got ${lines2.length})`);
  t.assert(lines2.every((l) => l.length === 24), `run2: every ID is 24 chars (got ${lines2.map((l) => l.length).join(',')})`);
  t.assert(lines2.every((l) => /^[A-Za-z0-9_-]{24}$/.test(l)), `run2: every ID uses only URL-safe alphabet : ${JSON.stringify(lines2)}`);
  t.assert(new Set(lines2).size === lines2.length && lines2.every((l) => !lines1.includes(l)), 'run2: IDs distinct and fresh vs run1');
  const meta2 = await metaText();
  t.assert(/Generated 4 ID\(s\) \(24 chars\)/.test(meta2), `run2 meta confirms 4 x 24: "${meta2}"`);

  // --- Third run: Hexadecimal character set as offered in the UI (e.g. hex tokens) ---
  // UI promises "Hexadecimal" (0-9a-f). A customer choosing it must not get letters g-z / -_ .
  await t.fill('length', '16');
  await t.fill('count', '3');
  await t.fill('alphabet', 'hex');
  const alphVal3 = await t.page.locator('select[name="alphabet"]').first().inputValue().catch(() => '');
  t.assert(alphVal3 === 'hex', `alphabet field holds hex for run3 (got "${alphVal3}")`);
  const lines3 = await generateAndWait(3, 16, 'run3 16x3 hex');
  t.assert(lines3.length === 3, `run3: exactly 3 IDs (got ${lines3.length})`);
  t.assert(lines3.every((l) => l.length === 16), `run3: every ID is 16 chars (got ${lines3.map((l) => l.length).join(',')})`);
  t.assert(lines3.every((l) => /^[0-9a-f]+$/.test(l)), `run3: every ID is hexadecimal only (0-9a-f) as UI promises: ${JSON.stringify(lines3)}`);
  const meta3 = await metaText();
  t.assert(/Generated 3 ID\(s\) \(16 chars\)/.test(meta3), `run3 meta confirms 3 x 16: "${meta3}"`);
  const err3 = await t.errorText();
  t.assert(!err3, `run3: no tool error${err3 ? `: ${err3}` : ''}`);

  t.note(`sample run1[0]=${lines1[0] || ''} run2[0]=${lines2[0] || ''} run3[0]=${lines3[0] || ''}`);
}
