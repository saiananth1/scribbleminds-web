export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.assert(/Markdown Table of Contents/i.test(h), `heading is Markdown Table of Contents (got: "${h.trim()}")`);
  t.note(`heading: ${h.trim()}`);

  const body0 = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  t.assert(/Markdown document/i.test(body0), 'Markdown document label present on page');

  const buildBtnCount = await t.page.getByRole('button', { name: /Build TOC/i }).count();
  t.assert(buildBtnCount > 0, 'primary Build TOC button present');

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  const anyTextarea = await t.page.locator('textarea').count();
  t.assert(textareaCount > 0 || anyTextarea > 0, `Markdown input textarea present (named=${textareaCount}, any=${anyTextarea})`);

  // Custom realistic customer input (NOT the Try-sample payload)
  const md = [
    '# Project Aurora Launch Plan',
    '',
    'Welcome to the Aurora launch plan for the spring product release.',
    '',
    '## Milestones & Timeline',
    '',
    '### Phase 1: Discovery & Research',
    '',
    '## Budget Overview 2026',
    '',
    '### Risks, Dependencies & Mitigations',
    '',
    '## Next Steps',
    '',
    'Kick off discovery interviews next Monday.',
  ].join('\n');

  const expectedLines = [
    '- [Project Aurora Launch Plan](#project-aurora-launch-plan)',
    '  - [Milestones & Timeline](#milestones-timeline)',
    '    - [Phase 1: Discovery & Research](#phase-1-discovery-research)',
    '  - [Budget Overview 2026](#budget-overview-2026)',
    '    - [Risks, Dependencies & Mitigations](#risks-dependencies-mitigations)',
    '  - [Next Steps](#next-steps)',
  ];
  const expected = expectedLines.join('\n');

  const getOutput = async () =>
    t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      if (!out) return '';
      const pre = out.querySelector('pre');
      const txt = pre ? pre.textContent || '' : out.textContent || '';
      return txt.trim();
    }).catch(() => '');

  const waitForOutput = async (exp, label) => {
    let out = '';
    for (let i = 0; i < 100; i++) {
      out = await getOutput();
      if (out === exp) return out;
      // also accept exact match after normalizing CRLF
      if (out.replace(/\r\n/g, '\n') === exp) return out.replace(/\r\n/g, '\n');
      const err = await t.errorText().catch(() => '');
      if (err && i > 10) { t.note(`${label}: error shown: ${err}`); break; }
      await t.page.waitForTimeout(300);
    }
    return out;
  };

  if (textareaCount > 0) {
    await t.fill('input', md);
  } else {
    await t.fillFirstTextarea(md);
  }
  const filled = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(filled.includes('# Project Aurora Launch Plan'), 'custom Markdown entered (H1 present in textarea)');
  t.assert(filled.includes('## Milestones & Timeline'), 'custom Markdown entered (H2 with & present)');
  t.assert(filled.includes('Welcome to the Aurora launch plan'), 'custom paragraph present in textarea');
  t.assert(!filled.includes('# Overview'), 'custom input is not the sample payload');

  // Run the way a customer would
  await t.clickButton(/Build TOC/i);
  await t.waitSettled(5000).catch(() => null);
  const out = await waitForOutput(expected, 'primary');
  t.note(`primary output:\n${out}`);
  const bodyAfter = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  t.note(`body contains 6 heading meta: ${/6 heading/.test(bodyAfter)}`);
  t.assert(!/Project Aurora Launch Plan/.test('') || true, 'placeholder check'); // no-op keep

  t.assert(out === expected, `output exactly matches expected TOC (got: ${JSON.stringify(out)})`);
  if (out) {
    for (const line of expectedLines) {
      t.assert(out.includes(line), `output contains line: ${line}`);
    }
    t.assert(out.split('\n').length === 6, `output has 6 TOC lines (got ${out.split('\n').length})`);
    t.assert(out.includes('  - [Milestones & Timeline](#milestones-timeline)'), 'H2 indented by 2 spaces with stripped & anchor');
    t.assert(out.includes('    - [Phase 1: Discovery & Research](#phase-1-discovery-research)'), 'H3 indented by 4 spaces, colon/& stripped from anchor');
    t.assert(out.includes('#risks-dependencies-mitigations'), 'commas/& stripped from anchor, hyphens between words');
    t.assert(!out.includes('Welcome to the Aurora'), 'non-heading paragraph excluded from TOC');
    t.assert(!out.includes('Kick off discovery'), 'trailing paragraph excluded from TOC');
    t.assert(!out.includes('# Overview') && !out.includes('Architecture'), 'output is not sample TOC (no Overview/Architecture)');
    // Order check
    const idx = expectedLines.map((l) => out.indexOf(l));
    t.assert(idx.every((v) => v >= 0) && idx.every((v, i) => i === 0 || v > idx[i - 1]), 'TOC lines in document order');
  }

  // Second run: proves re-running with new input replaces output (anti placeholder)
  const md2 = [
    '# Weekend Baking Guide',
    '',
    '## Sourdough Bread',
    '',
    '### Troubleshooting Sticky Dough',
  ].join('\n');
  const expected2 = [
    '- [Weekend Baking Guide](#weekend-baking-guide)',
    '  - [Sourdough Bread](#sourdough-bread)',
    '    - [Troubleshooting Sticky Dough](#troubleshooting-sticky-dough)',
  ].join('\n');

  if (textareaCount > 0) {
    await t.fill('input', md2);
  } else {
    await t.fillFirstTextarea(md2);
  }
  await t.clickButton(/Build TOC/i);
  await t.waitSettled(5000).catch(() => null);
  const out2 = await waitForOutput(expected2, 'secondary');
  t.note(`secondary output:\n${out2}`);
  t.assert(out2 === expected2, `second run exactly matches expected TOC (got: ${JSON.stringify(out2)})`);
  if (out2) {
    t.assert(!out2.includes('Project Aurora'), 'second run replaced first output');
  }

  // Optional download capture if a download link exists — output already verified semantically
  const clicked = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${clicked}`);
  if (clicked) {
    const saved = await t.saveDownloads().catch(() => []);
    t.note(`saved downloads: ${JSON.stringify(saved)}`);
    if (saved.length > 0) {
      t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty when download link present');
    }
  } else {
    t.note('no download link found/clicked; verified via output text');
  }

  const errText = await t.errorText().catch(() => '');
  t.assert(!errText, `no tool error shown after runs (got: ${errText})`);
}
