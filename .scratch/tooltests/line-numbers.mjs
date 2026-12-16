export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.assert(/add line numbers/i.test(h), `heading is Add Line Numbers to Text (got: ${h})`);
  t.note(`heading: ${h}`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  const anyTextarea = await t.page.locator('textarea').count();
  t.assert(textareaCount > 0 || anyTextarea > 0, `Input text textarea present (named=${textareaCount}, any=${anyTextarea})`);

  const runBtnCount = await t.page.getByRole('button', { name: 'Number Lines' }).count();
  t.assert(runBtnCount > 0, 'primary Number Lines button present');

  const getOutputRaw = async () =>
    t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      if (!out) return '';
      const pre = out.querySelector('pre');
      return pre ? (pre.textContent || '') : (out.textContent || '');
    }).catch(() => '');

  const waitForOutput = async (expected, label) => {
    let out = '';
    for (let i = 0; i < 75; i++) {
      out = await getOutputRaw();
      if (out === expected) return out;
      const err = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
      if (err && i > 10) { t.note(`${label}: error shown: ${err}`); break; }
      await t.page.waitForTimeout(200);
    }
    return out;
  };

  // Primary: realistic 12-line checklist -> pad width 2, aligned numbers
  const inputLines = [
    'Project Atlas launch checklist — week of 14 December 2026',
    'Owner: Priya Sharma (product lead)',
    'Confirm venue booking for 120 attendees',
    'Print badges and welcome packs',
    'QA the live demo on the staging server',
    'Freeze feature scope at noon on Friday',
    'Send rehearsal invite to all speakers',
    'Back up slides to the shared drive',
    'Check AV cables, clicker and spare laptop',
    'Publish the run-of-show to the team channel',
    'Book caterer vegetarian options for 30 guests',
    'Ship release v1.2 and monitor dashboards',
  ];
  const pad = String(inputLines.length).length; // 2
  const expected = inputLines.map((l, i) => `${String(i + 1).padStart(pad, ' ')}  ${l}`).join('\n');

  if (textareaCount > 0) await t.fill('input', inputLines.join('\n'));
  else await t.fillFirstTextarea(inputLines.join('\n'));
  await t.clickButton('Number Lines');
  const out = await waitForOutput(expected, 'primary');
  t.note(`primary output:\n${out}`);
  t.assert(out === expected, `output exactly numbered with aligned pad=2 (got: ${JSON.stringify(out)})`);
  t.assert(out.includes(' 1  Project Atlas launch checklist'), 'line 1 prefixed " 1  " (space-padded)');
  t.assert(out.includes(' 2  Owner: Priya Sharma'), 'line 2 prefixed correctly with custom content');
  t.assert(out.includes('10  Publish the run-of-show'), 'line 10 prefixed "10  " without leading pad');
  t.assert(out.includes('12  Ship release v1.2 and monitor dashboards'), 'line 12 prefixed correctly, last line present');
  t.assert(out.split('\n').length === 12, `output has 12 lines (got: ${out.split('\n').length})`);

  // Secondary: 3-line code snippet -> pad width 1, re-run replaces output
  const codeLines = [
    'const offline = true;',
    'export const ready = offline;',
    'console.log("Atlas ready");',
  ];
  const expected2 = codeLines.map((l, i) => `${i + 1}  ${l}`).join('\n');
  if (textareaCount > 0) await t.fill('input', codeLines.join('\n'));
  else await t.fillFirstTextarea(codeLines.join('\n'));
  await t.clickButton('Number Lines');
  const out2 = await waitForOutput(expected2, 'secondary');
  t.note(`secondary output:\n${out2}`);
  t.assert(out2 === expected2, `second run pad=1 numbered exactly (got: ${JSON.stringify(out2)})`);
  t.assert(!out2.includes('Priya Sharma'), 'second run replaced previous output (no stale Priya line)');

  const errText = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
  t.assert(!errText, `no tool error shown after runs (got: ${errText})`);
}
