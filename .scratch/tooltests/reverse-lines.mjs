export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.assert(/reverse line order/i.test(h), `heading is Reverse Line Order (got: ${h})`);
  t.note(`heading: ${h}`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  // fallback to first textarea if name differs
  const anyTextarea = await t.page.locator('textarea').count();
  t.assert(textareaCount > 0 || anyTextarea > 0, `Input lines textarea present (named=${textareaCount}, any=${anyTextarea})`);

  // Label check if visible
  const bodyText = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
  t.assert(/input lines/i.test(bodyText), 'Input lines label/text present on page');

  const runBtnCount = await t.page.getByRole('button', { name: 'Reverse Lines' }).count();
  t.assert(runBtnCount > 0, 'primary Reverse Lines button present');

  const getOutput = async () =>
    t.page
      .evaluate(() => {
        const out = document.querySelector('[data-wb-output]');
        if (!out) return '';
        const pre = out.querySelector('pre');
        const txt = pre ? pre.textContent || '' : out.textContent || '';
        return txt.trim();
      })
      .catch(() => '');

  const waitForOutput = async (expected, label) => {
    let out = '';
    for (let i = 0; i < 75; i++) {
      out = await getOutput();
      if (out === expected) return out;
      const err = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
      if (err && i > 10) {
        t.note(`${label}: error shown: ${err}`);
        break;
      }
      await t.page.waitForTimeout(200);
    }
    return out;
  };

  // ---- Primary real use case: reverse a task list (bottom-to-top) ----
  const inputLines = [
    'Q3 planning notes — draft outline',
    'Book venue for Saturday workshop',
    'Email Ana the vendor quotes',
    'Publish changelog v2.4',
  ];
  const input = inputLines.join('\n');
  const expected = [...inputLines].reverse().join('\n');

  if (textareaCount > 0) {
    await t.fill('input', input);
  } else {
    await t.fillFirstTextarea(input);
  }
  await t.clickButton('Reverse Lines');
  // waitSettled may return on placeholder output; poll specifically for our expected value
  await t.waitSettled(5000).catch(() => null);
  const out = await waitForOutput(expected, 'primary');
  t.note(`primary output:\n${out}`);
  t.assert(out === expected, `output exactly reversed lines (got: ${JSON.stringify(out)})`);

  if (out) {
    const idx = expected.split('\n').map((n) => out.indexOf(n));
    t.assert(idx.every((v) => v >= 0) && idx.every((v, i) => i === 0 || v > idx[i - 1]), 'lines appear in reverse order (strictly increasing positions)');
    t.assert(out.split('\n')[0] === inputLines[inputLines.length - 1], 'first output line is last input line');
    t.assert(out.split('\n')[out.split('\n').length - 1] === inputLines[0], 'last output line is first input line');
  }

  // ---- Second real use case: reverse recipe steps, proving re-run with new input works ----
  const input2Lines = [
    'Preheat oven to 180C',
    'Mix flour, sugar and butter',
    'Fold in beaten eggs',
    'Bake 25 minutes',
  ];
  const input2 = input2Lines.join('\n');
  const expected2 = [...input2Lines].reverse().join('\n');

  if (textareaCount > 0) {
    await t.fill('input', input2);
  } else {
    await t.fillFirstTextarea(input2);
  }
  await t.clickButton('Reverse Lines');
  await t.waitSettled(5000).catch(() => null);
  const out2 = await waitForOutput(expected2, 'secondary');
  t.note(`secondary output:\n${out2}`);
  t.assert(out2 === expected2, `second run exactly reversed (got: ${JSON.stringify(out2)})`);

  // Optional download capture if a download link exists — do not fail if absent, output already verified
  const clicked = await t.clickDownloadLink().catch(() => false);
  if (clicked) {
    const dl = await t.saveDownloads();
    t.note(`download attempted: ${JSON.stringify(dl)}`);
    if (dl.length) {
      t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty when download link present');
    }
  } else {
    t.note('no download link found/clicked; verified via output text');
  }

  const errText = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
  t.assert(!errText, `no tool error shown after runs (got: ${errText})`);
}
