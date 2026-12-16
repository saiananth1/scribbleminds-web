export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h.trim()}`);
  t.assert(/text cleaner/i.test(h), `heading is Text Cleaner (got: ${h.trim()})`);

  // Controls: messy-text textarea, cleaning-mode select, primary button
  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, 'Messy text textarea[name=input] present');

  const selectInfo = await t.page.evaluate(() => {
    const sel = document.querySelector('select[name="mode"]');
    if (!sel) return null;
    return { value: sel.value, options: [...sel.options].map((o) => o.value) };
  });
  t.assert(!!selectInfo, 'Cleaning mode select[name=mode] present');
  t.assert(
    selectInfo &&
      ['standard', 'dedupe', 'strip-html', 'strip-links'].every((v) => selectInfo.options.includes(v)),
    `mode options standard/dedupe/strip-html/strip-links present (got: ${selectInfo ? selectInfo.options.join(',') : 'none'})`,
  );

  const btnCount = await t.page.getByRole('button', { name: 'Clean Text' }).count();
  t.assert(btnCount > 0, 'primary Clean Text button present');

  const bodyBefore = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Messy text/i.test(bodyBefore), 'label "Messy text" visible on page');
  t.assert(/Cleaning mode/i.test(bodyBefore), 'label "Cleaning mode" visible on page');

  const getOutput = async () =>
    t.page
      .evaluate(() => {
        const pre = document.querySelector('[data-wb-output] pre');
        return pre ? (pre.textContent || '').trim() : '';
      })
      .catch(() => '');

  const waitForOutput = async (expected, label) => {
    let out = '';
    for (let i = 0; i < 80; i++) {
      out = await getOutput();
      if (out === expected) return out;
      if (i > 5) {
        const err = await t.errorText().catch(() => '');
        if (err) {
          t.note(`${label}: error shown: ${err}`);
          break;
        }
      }
      await t.page.waitForTimeout(200);
    }
    return out;
  };

  // ---- Pass 1 (PRIMARY): standard clean of messy PDF/email copy-paste ----
  const messy1 = [
    '  Quarterly   Sales  Report   2026  ',
    '',
    '',
    '   Revenue   grew   18%   year   over   year   ',
    '  Costs   fell\t\t thanks   to   automation   ',
    '',
    '  Next   steps:   hire   two   engineers  ',
  ].join('\n');
  const expected1 = [
    'Quarterly Sales Report 2026',
    'Revenue grew 18% year over year',
    'Costs fell thanks to automation',
    'Next steps: hire two engineers',
  ].join('\n');

  await t.fill('input', messy1);
  await t.fill('mode', 'standard');
  await t.clickButton('Clean Text');
  const out1 = await waitForOutput(expected1, 'standard');
  t.note(`standard output: ${JSON.stringify(out1)}`);
  t.assert(out1 === expected1, `standard mode exactly trims/collapses/removes blanks (got: ${JSON.stringify(out1)})`);
  t.assert(out1.split('\n').length === 4, `standard keeps 4 non-empty lines (got ${out1 ? out1.split('\n').length : 0})`);
  t.assert(!/\n\n/.test(out1), 'standard output has no blank lines');
  t.assert(out1.includes('Quarterly Sales Report 2026'), 'standard output contains cleaned title line');

  // ---- Pass 2: strip-html mode on copied web snippet ----
  const messy2 = '<h1>  Welcome   to   Scribbleminds  </h1>\n\n<p>Tools   that   run  <strong>locally</strong>  in   your   browser.</p>';
  const expected2 = 'Welcome to Scribbleminds\nTools that run locally in your browser.';

  await t.fill('input', messy2);
  await t.fill('mode', 'strip-html');
  await t.clickButton('Clean Text');
  const out2 = await waitForOutput(expected2, 'strip-html');
  t.note(`strip-html output: ${JSON.stringify(out2)}`);
  t.assert(out2 === expected2, `strip-html exactly removes tags and normalizes (got: ${JSON.stringify(out2)})`);
  t.assert(!/<[^>]+>/.test(out2), 'strip-html output contains no HTML tags');

  // ---- Pass 3: strip-links mode removes URLs and emails ----
  const messy3 = '  Contact   alice@example.com   or   visit   https://example.com/docs   for   details  ';
  const expected3 = 'Contact or visit for details';

  await t.fill('input', messy3);
  await t.fill('mode', 'strip-links');
  await t.clickButton('Clean Text');
  const out3 = await waitForOutput(expected3, 'strip-links');
  t.note(`strip-links output: ${JSON.stringify(out3)}`);
  t.assert(out3 === expected3, `strip-links exactly removes email/URL and trims (got: ${JSON.stringify(out3)})`);
  t.assert(!/https?:\/\//.test(out3) && !/@/.test(out3), 'strip-links output has no URL or email');

  // ---- Pass 4: dedupe mode removes duplicate cleaned lines ----
  const messy4 = '  Alpha   line  \n\n  Alpha   line   \n Beta   line \nAlpha line';
  const expected4 = 'Alpha line\nBeta line';

  await t.fill('input', messy4);
  await t.fill('mode', 'dedupe');
  await t.clickButton('Clean Text');
  const out4 = await waitForOutput(expected4, 'dedupe');
  t.note(`dedupe output: ${JSON.stringify(out4)}`);
  t.assert(out4 === expected4, `dedupe exactly removes duplicate lines after cleaning (got: ${JSON.stringify(out4)})`);

  const errText = await t.errorText().catch(() => '');
  t.assert(!errText, `no tool error shown after runs (got: ${errText})`);
}
