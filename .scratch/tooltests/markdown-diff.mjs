export default async function run(t) {
  await t.goto();

  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/Markdown\s*·\s*Text/i.test(h), `heading is "Markdown · Text" (got: "${h}")`);

  // Controls a customer would see
  t.assert((await t.page.locator('textarea[name="left"]').count()) > 0, 'First text textarea[name=left] present');
  t.assert((await t.page.locator('textarea[name="right"]').count()) > 0, 'Second text textarea[name=right] present');
  t.assert((await t.page.getByRole('button', { name: /Markdown\s*·\s*Text/i }).count()) > 0, 'primary "Markdown · Text" run button present');
  t.assert((await t.page.getByRole('button', { name: 'Try sample' }).count()) > 0, '"Try sample" button present');

  const body0 = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  t.assert(/First text/.test(body0), 'label "First text" visible');
  t.assert(/Second text/.test(body0), 'label "Second text" visible');
  t.assert(/Compare two Markdown documents/i.test(body0), 'description "Compare two Markdown documents" visible');

  const getPre = async () =>
    t.page.evaluate(() => {
      const pre = document.querySelector('[data-wb-output] pre');
      return pre ? (pre.textContent || '').replace(/\s+$/, '') : '';
    }).catch(() => '');

  const getTableText = async () =>
    t.page.evaluate(() => {
      const tbl = document.querySelector('[data-wb-output] table');
      return tbl ? (tbl.textContent || '').replace(/\s+/g, ' ').trim() : '';
    }).catch(() => '');

  const getMeta = async () =>
    t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-meta]');
      return el ? (el.textContent || '').trim() : '';
    }).catch(() => '');

  const waitForOut = async (needles, ms = 20000) => {
    const start = Date.now();
    let pre = '', table = '', meta = '';
    while (Date.now() - start < ms) {
      pre = await getPre();
      table = await getTableText();
      meta = await getMeta();
      const combined = `${pre}\n${table}\n${meta}`;
      if (needles.every((n) => combined.includes(n))) return { pre, table, meta, combined };
      const err = await t.errorText().catch(() => '');
      if (err && Date.now() - start > 5000) { t.note(`poll error: ${err}`); break; }
      await t.page.waitForTimeout(300);
    }
    return { pre, table, meta, combined: `${pre}\n${table}\n${meta}` };
  };

  // ---- PRIMARY real use case: compare v1.2 vs v2.0 of a CLI guide (custom, not sample) ----
  const left = [
    '# Atlas CLI Guide',
    'Welcome to Atlas. This guide covers installation and configuration.',
    '## Installation',
    'Run `npm install atlas@1.2.0` to install Atlas.',
    'Node 16 or newer is required.',
    '## Configuration',
    'Set ATLAS_HOME to choose where projects are stored.',
    '## Legacy Plugins',
    'The legacy plugin loader LegacyTokenXYZ was removed in v2.',
    'Use `atlas plugin list` with the old loader.',
  ].join('\n');

  const right = [
    '# Atlas CLI Guide',
    'Welcome to Atlas. This guide covers installation and configuration.',
    '## Installation',
    'Run `npm install atlas@2.0.0` to install Atlas.',
    'Node 16 or newer is required.',
    'On macOS you can also run `brew install atlas`.',
    '## Configuration',
    'Set ATLAS_HOME to choose where projects are stored.',
    '## Changelog',
    'Atlas 2.0 adds the new command palette ChangelogTokenABC.',
    'See the release notes for breaking changes.',
  ].join('\n');

  const expectedPre = [
    '## Installation — Changed',
    '## Installation',
    'Run `npm install atlas@2.0.0` to install Atlas.',
    'Node 16 or newer is required.',
    'On macOS you can also run `brew install atlas`.',
    '',
    '## Legacy Plugins — Removed',
    '## Legacy Plugins',
    'The legacy plugin loader LegacyTokenXYZ was removed in v2.',
    'Use `atlas plugin list` with the old loader.',
    '',
    '## Changelog — Added',
    '## Changelog',
    'Atlas 2.0 adds the new command palette ChangelogTokenABC.',
    'See the release notes for breaking changes.',
  ].join('\n');

  await t.fill('left', left);
  await t.fill('right', right);

  const filledLeft = await t.page.locator('textarea[name="left"]').inputValue().catch(() => '');
  const filledRight = await t.page.locator('textarea[name="right"]').inputValue().catch(() => '');
  t.assert(filledLeft.includes('atlas@1.2.0'), 'custom left v1 text entered');
  t.assert(filledRight.includes('atlas@2.0.0'), 'custom right v2 text entered');
  t.assert(filledRight.includes('ChangelogTokenABC'), 'custom right changelog token entered');
  t.assert(!filledLeft.includes('alpha') && !filledRight.includes('BETA updated'), 'custom input is not the built-in sample payload');

  await t.clickButton(/Markdown\s*·\s*Text/i);
  await t.waitSettled(8000).catch(() => null);

  let res = await waitForOut(['ChangelogTokenABC', 'Installation', 'Changed', 'Added', 'Removed'], 20000);
  t.note(`primary pre:\n${res.pre}\ntable: ${res.table}\nmeta: ${res.meta}`);

  t.assert(res.pre.length > 0, 'output pre non-empty after run');
  t.assert(res.pre === expectedPre, `exact detail text for changed/removed/added sections (got: ${JSON.stringify(res.pre)})`);
  t.assert(res.pre.includes('## Installation — Changed'), 'detail marks Installation as Changed');
  t.assert(res.pre.includes('Run `npm install atlas@2.0.0`'), 'changed detail shows NEW (right) install line');
  t.assert(!res.pre.includes('atlas@1.2.0'), 'changed detail does not show old install line');
  t.assert(res.pre.includes('## Legacy Plugins — Removed'), 'detail marks Legacy Plugins as Removed');
  t.assert(res.pre.includes('LegacyTokenXYZ'), 'removed detail shows the left-only legacy content');
  t.assert(res.pre.includes('## Changelog — Added'), 'detail marks Changelog as Added');
  t.assert(res.pre.includes('ChangelogTokenABC'), 'added detail shows right-only changelog content');
  t.assert(!res.pre.includes('(preamble)'), 'no spurious (preamble) section when docs start with a heading');
  t.assert(/5 Markdown section\(s\) compared/.test(res.meta), `meta reports 5 sections compared (got: "${res.meta}")`);

  // Table rows: Atlas CLI Guide Unchanged, Installation Changed, Configuration Unchanged, Legacy Plugins Removed, Changelog Added
  t.assert(/Section/.test(res.table) && /Status/.test(res.table), `table header Section/Status present (got: "${res.table}")`);
  t.assert(/Atlas CLI Guide\s*Unchanged/.test(res.table), 'table: Atlas CLI Guide = Unchanged');
  t.assert(/Installation\s*Changed/.test(res.table), 'table: Installation = Changed');
  t.assert(/Configuration\s*Unchanged/.test(res.table), 'table: Configuration = Unchanged');
  t.assert(/Legacy Plugins\s*Removed/.test(res.table), 'table: Legacy Plugins = Removed');
  t.assert(/Changelog\s*Added/.test(res.table), 'table: Changelog = Added');

  // ---- SECOND real use: identical documents -> "No section differences." ----
  const same = [
    '# Release Checklist',
    '## Before shipping',
    '- Run the full test suite',
    '- Update CHANGELOGTokenSame',
  ].join('\n');
  await t.fill('left', same);
  await t.fill('right', same);
  await t.clickButton(/Markdown\s*·\s*Text/i);
  await t.waitSettled(8000).catch(() => null);
  let res2 = await waitForOut(['No section differences.'], 20000);
  t.note(`identical pre:\n${res2.pre}\ntable: ${res2.table}\nmeta: ${res2.meta}`);
  t.assert(res2.pre === 'No section differences.', `identical docs -> "No section differences." (got: ${JSON.stringify(res2.pre)})`);
  t.assert(/Release Checklist\s*Unchanged/.test(res2.table), 'identical: Release Checklist = Unchanged in table');
  t.assert(/Before shipping\s*Unchanged/.test(res2.table), 'identical: Before shipping = Unchanged in table');
  t.assert(/2 Markdown section\(s\) compared/.test(res2.meta), `identical meta reports 2 sections (got: "${res2.meta}")`);
  t.assert(!res2.pre.includes('CHANGELOGTokenSame'), 'identical detail omits unchanged section bodies');

  // Download if offered; this text tool primarily shows output text/copy.
  const hadDownload = await t.clickDownloadLink().catch(() => false);
  if (hadDownload) {
    const dl = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(dl)}`);
    if (dl.length) t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty');
  } else {
    t.note('no download link offered for this text output (output text verified instead)');
  }

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? ': ' + err : ''}`);
}
