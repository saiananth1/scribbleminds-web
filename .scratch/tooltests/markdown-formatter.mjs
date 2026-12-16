export default async function run(t) {
  await t.goto();

  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/Markdown Formatter/i.test(h), `heading is Markdown Formatter (got: "${h.trim()}")`);

  const body0 = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  t.assert(/Markdown Formatter/i.test(body0), 'page body mentions Markdown Formatter');
  t.assert(/Consistent headings/i.test(body0), 'description mentions consistent headings/bullets/spacing');

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  const anyTextarea = await t.page.locator('textarea').count();
  t.assert(textareaCount > 0 || anyTextarea > 0, `Markdown input textarea present (named=${textareaCount}, any=${anyTextarea})`);

  const btnCount = await t.page.getByRole('button', { name: /Markdown Formatter/i }).count().catch(() => 0);
  t.note(`primary button count (Markdown Formatter): ${btnCount}`);
  // Primary action may be a run button; if count is 0, body check above suffices but note it
  t.assert(btnCount > 0 || /Markdown Formatter/i.test(body0), 'primary Markdown Formatter action/UI present');

  // Custom realistic messy Markdown (NOT sample payload), unique tokens
  const custom = [
    '# Project Notes',
    'Weekly sync intro for the Aurora team',
    '## Tasks',
    '* Draft release notes ZebraTaskOne',
    '+ Review budget spreadsheet ZebraTaskTwo',
    '\t* Nested follow-up ZebraNested',
    '',
    '',
    '',
    'Closing paragraph for ZebraXYZ987.',
  ].join('\n');

  const getOutput = async () =>
    t.page.evaluate(() => {
      const out = document.querySelector('[data-wb-output]');
      if (!out) return '';
      const pre = out.querySelector('pre');
      const txt = pre ? pre.textContent || '' : out.textContent || '';
      return txt;
    }).catch(() => '');

  // Fill by name if available, else first textarea
  try {
    if (textareaCount > 0) await t.fill('input', custom);
    else await t.fillFirstTextarea(custom);
  } catch (e) {
    t.note(`fill by name failed, fallback fillFirstTextarea: ${e.message}`);
    await t.fillFirstTextarea(custom);
  }

  const filled = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(filled.includes('# Project Notes'), 'custom Markdown entered (H1 in textarea)');
  t.assert(filled.includes('* Draft release notes ZebraTaskOne'), 'custom input has * bullet before formatting');
  t.assert(filled.includes('+ Review budget spreadsheet ZebraTaskTwo'), 'custom input has + bullet before formatting');
  t.assert(filled.includes('ZebraXYZ987'), 'custom closing token in textarea');
  t.assert(!filled.includes('Scribbleminds runs locally'), 'custom input is not the sample payload');

  // Run the way a customer would: click primary button if present
  let clicked = false;
  try {
    if (btnCount > 0) {
      await t.clickButton(/Markdown Formatter/i);
      clicked = true;
    }
  } catch (e) {
    t.note(`primary click failed (may be live-run): ${e.message}`);
  }
  t.note(`clicked primary button: ${clicked}`);

  // Poll until output reflects OUR custom input (avoid waitSettled placeholder false-positive)
  let out = '';
  let found = false;
  for (let i = 0; i < 60; i++) {
    out = await getOutput();
    if (out && out.includes('ZebraXYZ987') && out.includes('ZebraTaskOne')) { found = true; break; }
    const err = await t.errorText().catch(() => '');
    if (err && i > 8) { t.note(`error during poll: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`output:\n${out}`);

  t.assert(found, 'output reflects custom Zebra input (not placeholder/sample)');
  t.assert(out.length > 0, 'output non-empty');
  if (out) {
    t.assert(out.includes('# Project Notes'), 'output preserves H1 "# Project Notes"');
    t.assert(out.includes('## Tasks'), 'output preserves H2 "## Tasks"');
    t.assert(out.includes('Weekly sync intro for the Aurora team'), 'output preserves intro paragraph verbatim');
    t.assert(out.includes('- Draft release notes ZebraTaskOne'), '* bullet normalized to "- Draft release notes ZebraTaskOne"');
    t.assert(out.includes('- Review budget spreadsheet ZebraTaskTwo'), '+ bullet normalized to "- Review budget spreadsheet ZebraTaskTwo"');
    t.assert(out.includes('- Nested follow-up ZebraNested'), 'tab-indented * bullet normalized to "- Nested follow-up ZebraNested"');
    t.assert(!out.includes('* Draft release notes'), 'output no longer contains "* Draft" bullet');
    t.assert(!out.includes('+ Review budget'), 'output no longer contains "+ Review" bullet');
    t.assert(!out.includes('* Nested follow-up'), 'output no longer contains "* Nested" bullet');
    t.assert(out.includes('Closing paragraph for ZebraXYZ987.'), 'output contains closing paragraph with unique token');
    t.assert(out.includes('- Nested follow-up ZebraNested\n\nClosing paragraph'), 'excess blank lines before closing collapsed to a single blank line');
    t.assert(!out.includes('\n\n\n\nClosing'), 'no 4-newline run before closing paragraph');
    t.assert(!out.includes('Scribbleminds runs locally'), 'output is not the built-in sample payload');
    const idxH1 = out.indexOf('# Project Notes');
    const idxIntro = out.indexOf('Weekly sync intro');
    const idxTasks = out.indexOf('## Tasks');
    const idxOne = out.indexOf('- Draft release notes ZebraTaskOne');
    const idxClosing = out.indexOf('Closing paragraph for ZebraXYZ987');
    t.assert(idxH1 >= 0 && idxH1 < idxIntro && idxIntro < idxTasks && idxTasks < idxOne && idxOne < idxClosing, 'output order: H1 < intro < H2 < first task < closing');
  }

  // Optional download capture if a download link exists — output already verified semantically
  try {
    const dlClicked = await t.clickDownloadLink().catch(() => false);
    t.note(`download link clicked: ${dlClicked}`);
    if (dlClicked) {
      const saved = await t.saveDownloads().catch(() => []);
      t.note(`saved downloads: ${JSON.stringify(saved)}`);
      if (saved.length > 0) {
        t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty when download link present');
      }
    } else {
      t.note('no download link found/clicked; verified via output text');
    }
  } catch (e) {
    t.note(`download attempt error (non-fatal if output verified): ${e.message}`);
  }

  const errText = await t.errorText().catch(() => '');
  t.assert(!errText, `no tool error shown after run (got: ${errText})`);
}
