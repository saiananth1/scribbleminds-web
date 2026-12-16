export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/paragraph counter/i.test(h), `heading mentions Paragraph Counter: ${h.trim()}`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, `input textarea present (count=${textareaCount})`);

  const btnCount = await t.page.getByRole('button', { name: 'Paragraph Counter' }).count();
  t.assert(btnCount > 0, `primary "Paragraph Counter" button present (count=${btnCount})`);

  const bodyBefore = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/paragraph counter/i.test(bodyBefore), 'visible Paragraph Counter label present');

  // Realistic custom input: 3 paragraphs separated by blank lines.
  // Para2 deliberately spans two lines with a single \n (must still count as ONE paragraph).
  // Para1 = 19 words, Para2 = 12 words, Para3 = 20 words (hand-counted and cross-checked below).
  const para1 = 'The quarterly newsletter from Harbor Books opens with a warm welcome to forty new members who joined last month.';
  const para2 = 'Second paragraph spans two lines:\nour workshop series begins on Tuesday evening.';
  const para3 = 'Finally, the editor notes that renewals close on Friday and late forms will be reviewed next week by the board.';
  const custom = `${para1}\n\n${para2}\n\n${para3}`;

  const paras = custom.split(/\n\s*\n/).filter((p) => p.trim());
  const expectedCount = paras.length;
  const expectedWords = paras.map((p) => p.trim().split(/\s+/).length);
  t.note(`expectedCount=${expectedCount} expectedWords=${JSON.stringify(expectedWords)}`);
  t.assert(expectedCount === 3, `fixture sanity: 3 paragraphs (got ${expectedCount})`);
  t.assert(JSON.stringify(expectedWords) === JSON.stringify([19, 12, 20]), `fixture sanity: word counts [19,12,20] (got ${JSON.stringify(expectedWords)})`);

  await t.fill('input', custom);
  const filled = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filled === custom, 'textarea accepted custom realistic text');

  await t.clickButton('Paragraph Counter');

  const getRows = async () => t.page.evaluate(() => {
    const trs = [...document.querySelectorAll('[data-wb-output] table tr')];
    return trs.map((tr) => [...tr.querySelectorAll('th,td')].map((c) => (c.textContent || '').trim()));
  }).catch(() => []);

  // Poll until output reflects OUR custom input (waitSettled false-positives on placeholder)
  let found = false;
  let lastBody = '';
  let lastRows = [];
  for (let i = 0; i < 40 && !found; i++) {
    await t.page.waitForTimeout(500);
    lastBody = await t.page.locator('body').innerText().catch(() => '');
    lastRows = await getRows();
    const paraRow = lastRows.find((r) => r[0] === 'Paragraphs');
    const p1Row = lastRows.find((r) => r[0] && /^Paragraph 1\b/.test(r[0]));
    if (paraRow && paraRow[1] === String(expectedCount) && p1Row && /\(19 words\)/.test(p1Row[0])) found = true;
    const err = await t.errorText().catch(() => '');
    if (err) break;
  }
  t.note(`rows: ${JSON.stringify(lastRows)}`);
  t.note(`body excerpt: ${(lastBody || '').slice(0, 1500)}`);
  t.assert(found, `tool produced output reflecting custom input (Paragraphs=${expectedCount}, Paragraph 1 (19 words))`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error shown${err ? `: ${err}` : ''}`);

  const out = (await t.outputText().catch(() => '')) || '';
  t.note(`output[0:800]: ${out.slice(0, 800)}`);
  t.assert(out.length > 0, 'output panel is non-empty');

  const rowVal = (label, rows) => {
    const r = (rows || lastRows).find((x) => x[0] && x[0].toLowerCase().includes(label.toLowerCase()));
    return r ? (r[1] || '') : null;
  };
  const rowLabel = (prefix, rows) => {
    const r = (rows || lastRows).find((x) => x[0] && x[0].startsWith(prefix));
    return r ? r : null;
  };

  t.assert(rowVal('Paragraphs') === String(expectedCount), `Paragraphs row = ${expectedCount} (got ${rowVal('Paragraphs')})`);

  // Per-paragraph word counts in row labels
  for (let i = 0; i < 3; i++) {
    const r = rowLabel(`Paragraph ${i + 1} (${expectedWords[i]} words)`);
    t.assert(!!r, `row "Paragraph ${i + 1} (${expectedWords[i]} words)" present (got label=${r ? r[0] : 'missing'})`);
  }
  // Excerpts: first 60 chars of each paragraph (trimmed)
  t.assert((rowLabel('Paragraph 1')?.[1] || '').includes('The quarterly newsletter from Harbor Books'), `Paragraph 1 excerpt starts with custom text (got ${rowLabel('Paragraph 1')?.[1]})`);
  t.assert((rowLabel('Paragraph 2')?.[1] || '').includes('Second paragraph spans two lines:'), `Paragraph 2 excerpt starts with custom text (got ${rowLabel('Paragraph 2')?.[1]})`);
  t.assert((rowLabel('Paragraph 3')?.[1] || '').includes('Finally, the editor notes that renewals close'), `Paragraph 3 excerpt starts with custom text (got ${rowLabel('Paragraph 3')?.[1]})`);

  // Meta line: "3 paragraph(s)"
  t.assert(lastBody.includes(`${expectedCount} paragraph(s)`), `meta shows "${expectedCount} paragraph(s)"`);

  // Second custom pass: proves counts update dynamically, not sample/static residue
  const custom2 = 'Alpha beta gamma delta.\n\nEpsilon zeta.';
  const paras2 = custom2.split(/\n\s*\n/).filter((p) => p.trim());
  const words2 = paras2.map((p) => p.trim().split(/\s+/).length);
  t.note(`custom2 expected paras=${paras2.length} words=${JSON.stringify(words2)}`);
  await t.fill('input', custom2);
  await t.clickButton('Paragraph Counter');
  let updated = false;
  let rows2 = [];
  let body2 = '';
  for (let i = 0; i < 30 && !updated; i++) {
    await t.page.waitForTimeout(400);
    rows2 = await getRows();
    body2 = await t.page.locator('body').innerText().catch(() => '');
    const paraRow = rows2.find((r) => r[0] === 'Paragraphs');
    const p2Row = rows2.find((r) => r[0] && /^Paragraph 2 \(2 words\)/.test(r[0]));
    if (paraRow && paraRow[1] === '2' && p2Row) updated = true;
  }
  t.note(`rows2: ${JSON.stringify(rows2)}`);
  t.assert(updated, 'second run updates Paragraphs to 2 with Paragraph 2 (2 words)');
  if (updated) {
    t.assert(rowVal('Paragraphs', rows2) === '2', `custom2 Paragraphs = 2 (got ${rowVal('Paragraphs', rows2)})`);
    t.assert(!!rowLabel('Paragraph 1 (4 words)', rows2), `custom2 has Paragraph 1 (4 words) (rows=${JSON.stringify(rows2.map(r=>r[0]))})`);
    t.assert((rowLabel('Paragraph 1', rows2)?.[1] || '').includes('Alpha beta gamma'), `custom2 Paragraph 1 excerpt (got ${rowLabel('Paragraph 1', rows2)?.[1]})`);
    t.assert(body2.includes('2 paragraph(s)'), 'custom2 meta shows "2 paragraph(s)"');
  }
}
