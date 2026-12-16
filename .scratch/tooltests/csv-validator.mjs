export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/csv validator/i.test(h), `heading is_csv_validator: ${h}`);

  const body0 = await t.page.evaluate(() => document.body.innerText || '');
  t.assert(/ragged rows|duplicate headers|parse errors/i.test(body0), 'page describes validation (duplicate/ragged)');
  const textareaCount = await t.page.locator('textarea').count();
  t.assert(textareaCount > 0, `textarea present count=${textareaCount}`);
  const fileCount = await t.page.locator('input[type="file"]').count();
  t.note(`file inputs=${fileCount} body-start=${body0.slice(0, 300).replace(/\n/g, ' | ')}`);

  // PRIMARY custom use case: deliberately invalid CSV
  // 4 columns, duplicate header "name", row2 short (3 cells), row4 short (2 cells), 3 data rows
  const bad = [
    'id,name,name,codeQQQ',
    '1,ZaraQQQ,Paris',
    '2,MiloQQQ,Rome,extraOK',
    '3,NiaQQQ',
  ].join('\n');

  await t.fillFirstTextarea(bad);
  const filled = await t.page.locator('textarea').first().inputValue().catch(() => '');
  t.assert(filled.includes('ZaraQQQ') && filled.includes('codeQQQ'), 'custom invalid CSV filled into textarea');

  // Click primary action button (liveRun=false, so button required)
  await t.clickButton(/CSV Validator/i);

  async function pollFor(predicate, ms = 20000) {
    const start = Date.now();
    let last = '';
    while (Date.now() - start < ms) {
      last = await t.page.evaluate(() => {
        const out = document.querySelector('[data-wb-output]');
        return ((out ? out.innerText || out.textContent || '' : '') + '\n---BODY---\n' + (document.body.innerText || ''));
      }).catch(() => '');
      if (predicate(last)) return last;
      await t.page.waitForTimeout(400);
    }
    return last;
  }

  const out1 = await pollFor((s) =>
    /Duplicate header/i.test(s) && /Row 2 has 3/.test(s) && /Row 4 has 2/.test(s)
  );
  t.note(`output1=${out1.slice(0, 800).replace(/\n/g, ' | ')}`);
  t.assert(/Duplicate header/i.test(out1) && /name/.test(out1), 'flags duplicate header name');
  t.assert(/Row 2 has 3/.test(out1), 'flags row2 ragged 3 cells expected 4');
  t.assert(/Row 4 has 2/.test(out1), 'flags row4 ragged 2 cells expected 4');
  // Columns / Data rows reflected in a table-like output (allow flattened text)
  t.assert(/Columns/.test(out1) && /4/.test(out1), 'reports 4 columns for custom CSV');
  t.assert(/Data rows/i.test(out1) && /3/.test(out1), 'reports 3 data rows for custom CSV');
  const err1 = await t.errorText().catch(() => '');
  t.note(`errorText1=${err1}`);
  // A problem report is a success result, not a tool error; error box should be empty
  t.assert(!err1 || !/Enter CSV|Error/i.test(err1), 'no tool error on invalid-but-parseable CSV');

  // SECOND custom run: valid rectangular CSV should clear problems
  const good = [
    'id,name,city',
    '10,ZaraQQQ,Paris',
    '11,MiloQQQ,Rome',
  ].join('\n');
  await t.fillFirstTextarea(good);
  await t.clickButton(/CSV Validator/i);
  const out2 = await pollFor((s) =>
    /Problems/i.test(s) && /\bNone\b/.test(s) && /Data rows/i.test(s) && !/Duplicate header/i.test(s.split('---BODY---')[0] || '')
    // predicate against output portion: easiest is check whole poll string contains None and row counts changed handled below
  , 20000);
  // The poll predicate above may match body copy; do stricter semantic check on [data-wb-output] / body section after run
  const settled2 = await t.waitSettled(8000).catch(() => ({ kind: 'unknown' }));
  t.note(`settled2=${settled2.kind} out2=${out2.slice(0, 800).replace(/\n/g, ' | ')}`);
  const outputOnly2 = out2.split('---BODY---')[0] || out2;
  t.assert(/None/.test(outputOnly2) || /CSV looks valid/i.test(out2) || (/Problems[\s\S]{0,40}None/.test(out2) && /Data rows[\s\S]{0,20}2/.test(out2.replace(/\n/g, ' '))), 'valid CSV reports Problems None / valid');
  t.assert(!/Row 2 has 3/.test(outputOnly2), 'valid run no longer shows previous ragged row2 error in output');

  await t.screenshot().catch(() => {});
}
