export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/random string/i.test(h), `heading mentions Random String (got: ${h.trim()})`);

  // Primary controls present
  const countOf = async (sel) => t.page.locator(sel).count();
  t.assert(await countOf('input[name="length"][type="number"]') === 1, 'length number field present');
  t.assert(await countOf('input[name="count"][type="number"]') === 1, 'count number field present');
  t.assert(await countOf('select[name="alphabet"]') === 1, 'alphabet/Charset select present');
  const runBtns = await t.page.getByRole('button', { name: /Generate Strings/i }).count();
  t.assert(runBtns >= 1, 'Generate Strings primary button present');

  const metaText = async () => t.page.locator('[data-wb-meta]').textContent().catch(() => '');
  const outLines = async () => {
    const txt = await t.outputText();
    return txt.split('\n').map((s) => s.trim()).filter(Boolean);
  };

  // Poll until meta/output reflect a specific expected state (avoids placeholder/auto-run false positives)
  async function pollFor(label, predicate) {
    let last = { meta: '', lines: [] };
    for (let i = 0; i < 60; i++) {
      const meta = (await metaText()) || '';
      const lines = await outLines();
      last = { meta, lines };
      if (predicate(meta, lines)) { t.note(`poll ok ${label}: meta=${meta} lines=${JSON.stringify(lines)}`); return last; }
      await t.page.waitForTimeout(250);
    }
    t.note(`poll timeout ${label}: meta=${last.meta} lines=${JSON.stringify(last.lines)}`);
    return last;
  }

  // --- Phase 1: custom length/count with standard charset (works in isolation) ---
  // Distinctive values vs defaults (default 32 chars x5): 24 chars x3
  await t.fill('length', '24');
  await t.fill('count', '3');
  await t.fill('alphabet', 'standard');
  await t.clickButton(/Generate Strings/i);

  const p1 = await pollFor('phase1-standard-24x3', (meta, lines) =>
    /Generated 3 ID\(s\) \(24 chars\)/.test(meta) && lines.length === 3 && lines.every((l) => l.length === 24));

  t.assert(/Generated 3 ID\(s\) \(24 chars\)/.test(p1.meta), `meta reflects custom count=3 length=24 (got: ${p1.meta.trim()})`);
  t.assert(p1.lines.length === 3, `phase1 output has exactly 3 lines (got ${p1.lines.length})`);
  t.assert(p1.lines.every((l) => l.length === 24), `phase1 each line exactly 24 chars (got ${p1.lines.map((l) => l.length).join(',')})`);
  t.assert(p1.lines.every((l) => /^[A-Za-z0-9_-]+$/.test(l)), 'phase1 lines use standard URL-safe charset A-Za-z0-9_-');
  t.assert(new Set(p1.lines).size === p1.lines.length && p1.lines.length > 0, 'phase1 lines are distinct/non-empty');
  const err1 = await t.errorText();
  t.assert(!err1, `phase1 no error shown (got: ${err1})`);

  const phase1Snapshot = p1.lines.join('\n');

  // --- Phase 2: same custom size, but select Hex charset — customer expects hex-only output ---
  await t.fill('alphabet', 'hex');
  await t.clickButton(/Generate Strings/i);

  const p2 = await pollFor('phase2-hex-24x3-changed', (meta, lines) =>
    /Generated 3 ID\(s\) \(24 chars\)/.test(meta) &&
    lines.length === 3 && lines.every((l) => l.length === 24) &&
    lines.join('\n') !== phase1Snapshot);

  t.assert(/Generated 3 ID\(s\) \(24 chars\)/.test(p2.meta), `phase2 meta still 3x24 (got: ${p2.meta.trim()})`);
  t.assert(p2.lines.length === 3 && p2.lines.every((l) => l.length === 24), `phase2 output 3 lines x 24 chars (got ${p2.lines.length} lines lens ${p2.lines.map((l) => l.length).join(',')})`);
  t.assert(p2.lines.length > 0 && p2.lines.every((l) => /^[0-9a-fA-F]+$/.test(l)),
    `phase2 hex charset only [0-9a-f] (got: ${p2.lines.join(' / ')})`);
  const err2 = await t.errorText();
  t.assert(!err2, `phase2 no error shown (got: ${err2})`);
}
