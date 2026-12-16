export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/diff/i.test(h), `heading is Text Diff Checker (got: "${h}")`);

  // Controls present as a customer would see them
  t.assert((await t.page.locator('textarea[name="left"]').count()) > 0, 'Original text textarea[name=left] present');
  t.assert((await t.page.locator('textarea[name="right"]').count()) > 0, 'Modified text textarea[name=right] present');
  t.assert((await t.page.locator('input[name="ignoreWhitespace"]').count()) > 0, 'ignoreWhitespace checkbox present');
  t.assert((await t.page.getByRole('button', { name: 'Compare Text' }).count()) > 0, 'primary "Compare Text" button present');

  const bodyHas = async (re) => {
    const txt = await t.page.locator('body').innerText().catch(() => '');
    return re.test(txt);
  };
  t.assert(await bodyHas(/Original text/), 'label "Original text" visible');
  t.assert(await bodyHas(/Modified text/), 'label "Modified text" visible');

  const getPre = async () =>
    t.page
      .evaluate(() => {
        const pre = document.querySelector('[data-wb-output] pre');
        // Do NOT trim leading whitespace: unchanged first line is "  1: ..." by design.
        return pre ? (pre.textContent || '').replace(/\s+$/, '') : '';
      })
      .catch(() => '');

  const getMeta = async () =>
    t.page
      .evaluate(() => {
        const el = document.querySelector('[data-wb-meta]');
        return el ? (el.textContent || '').trim() : '';
      })
      .catch(() => '');

  const waitForPre = async (expected, ms = 15000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getPre();
      if (out === expected) return out;
      await t.page.waitForTimeout(300);
    }
    return out;
  };

  const waitForContains = async (needles, ms = 15000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getPre();
      if (needles.every((n) => out.includes(n))) return out;
      await t.page.waitForTimeout(300);
    }
    return out;
  };

  // ---- PRIMARY real use case: compare two versions of meeting notes (custom input, not Try sample) ----
  const left = [
    'Meeting: Project Atlas kickoff',
    'Date: Tuesday 9am',
    'Budget: $12,000 approved',
    'Action: Priya to send proposal Friday',
  ].join('\n');
  const right = [
    'Meeting: Project Atlas kickoff',
    'Date: Wednesday 10am',
    'Budget: $15,500 approved',
    'Action: Priya to send proposal Friday',
    'Action: Marco to book venue by Monday',
  ].join('\n');

  const expected = [
    '  1: Meeting: Project Atlas kickoff',
    '- 2: Date: Tuesday 9am',
    '+ 2: Date: Wednesday 10am',
    '- 3: Budget: $12,000 approved',
    '+ 3: Budget: $15,500 approved',
    '  4: Action: Priya to send proposal Friday',
    '+ 5: Action: Marco to book venue by Monday',
  ].join('\n');

  await t.fill('left', left);
  await t.fill('right', right);
  // Ensure ignoreWhitespace off for this primary case (positional exact compare)
  const wsBox = t.page.locator('input[name="ignoreWhitespace"]').first();
  if ((await wsBox.count()) > 0 && (await wsBox.isChecked().catch(() => false))) {
    await wsBox.click();
  }
  await t.page.waitForTimeout(200);
  await t.clickButton('Compare Text');
  await t.waitSettled(8000).catch(() => null);
  let out = await waitForPre(expected, 15000);
  if (!out) out = await waitForContains(['Marco to book venue'], 5000);
  t.note(`primary output:\n${out}`);
  const meta = await getMeta();
  t.note(`meta: ${meta}`);

  t.assert(out.length > 0, 'output non-empty after Compare Text');
  t.assert(out === expected, `exact line-diff output (got: ${JSON.stringify(out)})`);
  if (out !== expected) {
    // Semantic fallback assertions so evidence is still granular
    t.assert(out.includes('- 2: Date: Tuesday 9am'), 'removed old Date line shown with "- 2:"');
    t.assert(out.includes('+ 2: Date: Wednesday 10am'), 'added new Date line shown with "+ 2:"');
    t.assert(out.includes('- 3: Budget: $12,000 approved'), 'removed old Budget line shown');
    t.assert(out.includes('+ 3: Budget: $15,500 approved'), 'added new Budget line shown');
    t.assert(out.includes('+ 5: Action: Marco to book venue by Monday'), 'added line 5 shown with "+ 5:"');
    t.assert(out.includes('1: Meeting: Project Atlas kickoff'), 'unchanged line 1 shown');
  } else {
    t.assert(out.includes('- 2: Date: Tuesday 9am'), 'removed old Date line shown with "- 2:"');
    t.assert(out.includes('+ 2: Date: Wednesday 10am'), 'added new Date line shown with "+ 2:"');
    t.assert(out.includes('+ 5: Action: Marco to book venue by Monday'), 'added line 5 shown with "+ 5:"');
  }
  t.assert(/3 changed line\(s\) across 5 total lines/.test(meta), `meta reports 3 changed lines across 5 total (got: "${meta}")`);

  // ---- SECOND real use: identical texts produce 0 changes ----
  const same = 'Quarterly report is ready\nAll totals balance\nThank you';
  const expectedSame = ['  1: Quarterly report is ready', '  2: All totals balance', '  3: Thank you'].join('\n');
  await t.fill('left', same);
  await t.fill('right', same);
  await t.clickButton('Compare Text');
  await t.waitSettled(8000).catch(() => null);
  const out2 = await waitForPre(expectedSame, 15000);
  const meta2 = await getMeta();
  t.note(`identical output:\n${out2}\nInteresting meta: ${meta2}`);
  t.assert(out2 === expectedSame, `identical texts: all lines unchanged, no +/- (got: ${JSON.stringify(out2)})`);
  t.assert(/0 changed line\(s\) across 3 total lines/.test(meta2), `meta reports 0 changed lines (got: "${meta2}")`);
  t.assert(!/^[+-] /m.test(out2), 'no +/- markers for identical texts');

  // ---- THIRD check: ignoreLeading/trailing whitespace option ----
  // With option on, "  hello  " vs "hello" should be treated as unchanged (norm trims both sides).
  await t.fill('left', '  hello world  \nStatus: shipped');
  await t.fill('right', 'hello world\nStatus: shipped');
  if ((await wsBox.count()) > 0 && !(await wsBox.isChecked().catch(() => false))) {
    await wsBox.click();
  }
  await t.page.waitForTimeout(200);
  await t.clickButton('Compare Text');
  await t.waitSettled(8000).catch(() => null);
  const out3 = await waitForContains(['Status: shipped'], 15000);
  const meta3 = await getMeta();
  t.note(`ignoreWhitespace output:\n${out3}\nmeta: ${meta3}`);
  t.assert(out3.length > 0 && out3.includes('hello world'), 'ignoreWhitespace output contains hello world line');
  t.assert(/0 changed line\(s\)/.test(meta3), `ignoreWhitespace: trimmed-equal lines counted as 0 changes (got meta: "${meta3}", out: ${JSON.stringify(out3)})`);

  // Download if offered; text output already verified semantically above.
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
