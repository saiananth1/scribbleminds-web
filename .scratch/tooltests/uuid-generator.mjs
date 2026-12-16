export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/UUID/i.test(h), `heading mentions UUID: ${h}`);

  // Controls present
  const genCount = await t.page.getByRole('button', { name: 'Generate UUIDs' }).count();
  t.assert(genCount > 0, 'Generate UUIDs button present');

  const controls = await t.page.evaluate(() => {
    const get = (n) => document.querySelector(`[name="${n}"]`);
    return {
      version: get('version') ? get('version').value : null,
      count: get('count') ? get('count').value : null,
      format: get('format') ? get('format').value : null,
      hasVersion: !!get('version'),
      hasCount: !!get('count'),
      hasFormat: !!get('format'),
    };
  });
  t.note(`initial controls: ${JSON.stringify(controls)}`);
  t.assert(controls.hasVersion && controls.hasCount && controls.hasFormat, 'version/count/format controls present');
  t.assert(controls.version === 'v4' && controls.format === 'lower', 'defaults are v4/lowercase');

  const v4Lower = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const v7Upper = /^[0-9A-F]{8}-[0-9A-F]{4}-7[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/;

  async function pollOutput(predicate, timeoutMs = 10000) {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < timeoutMs) {
      out = await t.outputText();
      const lines = out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      if (predicate(lines, out)) return { lines, out };
      const err = await t.errorText();
      if (err) return { lines, out, error: err };
      await t.page.waitForTimeout(300);
    }
    out = await t.outputText();
    return { lines: out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean), out };
  }

  // PRIMARY custom use case: generate 12 lowercase v4 UUIDs for seeding records
  await t.fill('version', 'v4');
  await t.fill('count', '12');
  await t.fill('format', 'lower');
  const set1 = await t.page.evaluate(() => ({
    version: document.querySelector('[name="version"]')?.value,
    count: document.querySelector('[name="count"]')?.value,
    format: document.querySelector('[name="format"]')?.value,
  }));
  t.note(`custom set1: ${JSON.stringify(set1)}`);
  t.assert(set1.version === 'v4' && set1.count === '12' && set1.format === 'lower', 'custom v4/12/lower values applied');

  await t.clickButton('Generate UUIDs');
  const r1 = await pollOutput((lines) => lines.length === 12 && lines.every((l) => v4Lower.test(l)));
  t.note(`run1 output (${r1.lines.length} lines): ${r1.lines.slice(0, 3).join(' | ')}`);
  if (r1.error) t.note(`run1 error: ${r1.error}`);
  t.assert(!r1.error, `no error on v4 run: ${r1.error || ''}`);
  t.assert(r1.lines.length === 12, `generated exactly 12 UUIDs (got ${r1.lines.length})`);
  t.assert(r1.lines.every((l) => v4Lower.test(l)), 'all 12 are valid lowercase UUID v4 (version nibble 4, variant 8/9/a/b)');
  t.assert(new Set(r1.lines).size === 12, 'all 12 UUIDs are unique');
  t.assert(r1.lines.every((l) => l === l.toLowerCase() && l.length === 36), 'all v4 UUIDs lowercase hyphenated length 36');

  // SECOND custom use case: 3 uppercase time-ordered v7 UUIDs
  await t.fill('version', 'v7');
  await t.fill('count', '3');
  await t.fill('format', 'upper');
  const set2 = await t.page.evaluate(() => ({
    version: document.querySelector('[name="version"]')?.value,
    count: document.querySelector('[name="count"]')?.value,
    format: document.querySelector('[name="format"]')?.value,
  }));
  t.note(`custom set2: ${JSON.stringify(set2)}`);
  t.assert(set2.version === 'v7' && set2.count === '3' && set2.format === 'upper', 'custom v7/3/upper values applied');

  await t.clickButton('Generate UUIDs');
  const r2 = await pollOutput(
    (lines) => lines.length === 3 && lines.every((l) => v7Upper.test(l)),
    10000
  );
  t.note(`run2 output (${r2.lines.length} lines): ${r2.lines.join(' | ')}`);
  if (r2.error) t.note(`run2 error: ${r2.error}`);
  t.assert(!r2.error, `no error on v7 run: ${r2.error || ''}`);
  t.assert(r2.lines.length === 3, `generated exactly 3 UUID v7 (got ${r2.lines.length})`);
  t.assert(r2.lines.every((l) => v7Upper.test(l)), 'all 3 are valid uppercase UUID v7 (version nibble 7, variant 8/9/A/B)');
  t.assert(new Set(r2.lines).size === 3, 'all 3 v7 UUIDs unique');
  t.assert(r2.lines.every((l) => l === l.toUpperCase()), 'v7 UUIDs are uppercase as requested');

  t.assert((await t.errorText()) === '', 'no final tool error displayed');
}
