export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.assert(/Lorem Ipsum Placeholder Generator/i.test(h || ''), `heading is "Lorem Ipsum Placeholder Generator" (got: ${h})`);

  const unitOptions = await t.page.locator('select[name="unit"] option').count();
  const hasCount = await t.page.locator('input[name="count"][type="number"]').count();
  const hasGenerate = await t.page.getByRole('button', { name: /Generate Lorem/i }).count();
  t.assert(unitOptions === 2, `Unit select has 2 options paragraphs/sentences (got: ${unitOptions})`);
  t.assert(hasCount > 0, 'Count number input present');
  t.assert(hasGenerate > 0, '"Generate Lorem" primary button present');
  t.note(`initial heading=${h} unitOptions=${unitOptions} countInput=${hasCount} generateBtn=${hasGenerate}`);

  const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();

  // --- Custom run 1: sentences, count=2 (non-default; default is paragraphs=3) ---
  const expectedSentences =
    'Lorem ipsum dolor sit amet, consectetur adipiscing elit. ' +
    'Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.';

  await t.fill('unit', 'sentences');
  await t.fill('count', '2');
  const unitVal1 = await t.page.locator('select[name="unit"]').inputValue().catch(() => '');
  const countVal1 = await t.page.locator('input[name="count"]').inputValue().catch(() => '');
  t.assert(unitVal1 === 'sentences', `Unit set to sentences (got: ${unitVal1})`);
  t.assert(countVal1 === '2', `Count set to 2 (got: ${countVal1})`);

  await t.clickButton(/Generate Lorem/i);

  let out1 = '';
  for (let i = 0; i < 40; i++) {
    out1 = await t.outputText();
    if (norm(out1) === norm(expectedSentences)) break;
    const err = await t.errorText();
    if (err) { t.note(`error during sentences run: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  t.note(`sentences=2 output: ${norm(out1).slice(0, 300)}`);
  t.assert(norm(out1) === norm(expectedSentences), 'sentences=2 output is exactly the first 2 lorem sentences');
  t.assert(!norm(out1).includes('Ut enim ad minim'), 'sentences=2 output excludes 3rd sentence (not default)');
  const err1 = await t.errorText();
  t.assert(!err1, `no error after sentences run${err1 ? ': ' + err1 : ''}`);

  // --- Custom run 2: paragraphs, count=2 ---
  const s0 = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit.';
  const s1 = 'Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.';
  const s2 = 'Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.';
  const s3 = 'Duis aute irure dolor in reprehenderit in voluptate velit esse cillum.';
  const s4 = 'Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia.';
  const para1 = [s0, s1, s2, s3].join(' ');
  const para2 = [s1, s2, s3, s4].join(' ');
  const expectedParas = `${para1}\n\n${para2}`;

  await t.fill('unit', 'paragraphs');
  await t.fill('count', '2');
  const unitVal2 = await t.page.locator('select[name="unit"]').inputValue().catch(() => '');
  const countVal2 = await t.page.locator('input[name="count"]').inputValue().catch(() => '');
  t.assert(unitVal2 === 'paragraphs', `Unit set back to paragraphs (got: ${unitVal2})`);
  t.assert(countVal2 === '2', `Count set to 2 for paragraphs (got: ${countVal2})`);

  await t.clickButton(/Generate Lorem/i);

  let out2 = '';
  for (let i = 0; i < 40; i++) {
    out2 = await t.outputText();
    if (norm(out2) === norm(expectedParas)) break;
    const err = await t.errorText();
    if (err) { t.note(`error during paragraphs run: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  const paras = String(out2 || '').trim().split(/\n\s*\n/).filter(Boolean);
  t.note(`paragraphs=2 output paras=${paras.length} normStart=${norm(out2).slice(0, 200)}`);
  t.assert(norm(out2) === norm(expectedParas), 'paragraphs=2 output is exactly 2 paragraphs (4 sentences each, second starts at sentence 2)');
  t.assert(paras.length === 2, `paragraphs=2 splits into 2 paragraphs (got: ${paras.length})`);
  t.assert(norm(out2).includes(s4), 'paragraphs=2 second paragraph includes Excepteur sentence');
  t.assert(norm(out2).startsWith(s0), 'paragraphs=2 output starts with Lorem ipsum sentence');
  const err2 = await t.errorText();
  t.assert(!err2, `no error after paragraphs run${err2 ? ': ' + err2 : ''}`);
}
