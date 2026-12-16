export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.assert(/sort lines/i.test(h), `heading is Sort Lines (got: ${h})`);
  t.note(`heading: ${h}`);

  // Controls present: lines textarea, sort-order select, primary button
  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, 'Lines to sort textarea present');

  const selectInfo = await t.page.evaluate(() => {
    const sel = document.querySelector('select[name="order"]');
    if (!sel) return null;
    return {
      value: sel.value,
      options: [...sel.options].map((o) => o.value),
    };
  });
  t.assert(!!selectInfo, 'Sort order select present');
  t.assert(
    selectInfo && ['asc', 'desc', 'length', 'reverse'].every((v) => selectInfo.options.includes(v)),
    `sort order options asc/desc/length/reverse present (got: ${selectInfo ? selectInfo.options.join(',') : 'none'})`,
  );

  const runBtnCount = await t.page.getByRole('button', { name: 'Sort Lines' }).count();
  t.assert(runBtnCount > 0, 'primary Sort Lines button present');

  const getOutput = async () =>
    t.page
      .evaluate(() => {
        const pre = document.querySelector('[data-wb-output] pre');
        return pre ? (pre.textContent || '').trim() : '';
      })
      .catch(() => '');

  const waitForOutput = async (expected, label) => {
    let out = '';
    for (let i = 0; i < 60; i++) {
      out = await getOutput();
      if (out === expected) return out;
      const err =
        typeof t.errorText === 'function'
          ? await t.errorText().catch(() => '')
          : await t.page
              .evaluate(() => {
                const el = document.querySelector('[data-wb-error]');
                return el && !el.hidden ? (el.textContent || '').trim() : '';
              })
              .catch(() => '');
      if (err && i > 5) {
        t.note(`${label}: error shown: ${err}`);
        break;
      }
      await t.page.waitForTimeout(200);
    }
    return out;
  };

  // ---- Primary real use case: sort an attendee list A -> Z ----
  const input = ['Zoe Alvarez', 'Marcus Chen', 'Priya Nair', 'Tom Becker', 'Ana Ruiz'].join('\n');
  const expectedAsc = ['Ana Ruiz', 'Marcus Chen', 'Priya Nair', 'Tom Becker', 'Zoe Alvarez'].join('\n');
  const expectedDesc = [...expectedAsc.split('\n')].reverse().join('\n');

  await t.fill('input', input);
  await t.fill('order', 'asc');
  await t.clickButton('Sort Lines');
  await t.waitSettled(5000).catch(() => null);
  const outAsc = await waitForOutput(expectedAsc, 'asc');
  t.note(`asc output:\n${outAsc}`);
  t.assert(outAsc === expectedAsc, `A->Z output exactly sorted (got: ${JSON.stringify(outAsc)})`);

  // Semantic order check (indices increasing)
  if (outAsc) {
    const idx = expectedAsc.split('\n').map((n) => outAsc.indexOf(n));
    t.assert(idx.every((v) => v >= 0) && idx.every((v, i) => i === 0 || v > idx[i - 1]), 'names appear in strictly ascending order in output');
  }

  // ---- Second real use: same list Z -> A ----
  await t.fill('order', 'desc');
  await t.clickButton('Sort Lines');
  await t.waitSettled(5000).catch(() => null);
  const outDesc = await waitForOutput(expectedDesc, 'desc');
  t.note(`desc output:\n${outDesc}`);
  t.assert(outDesc === expectedDesc, `Z->A output exactly reverse-sorted (got: ${JSON.stringify(outDesc)})`);

  const errText = typeof t.errorText === 'function' ? await t.errorText().catch(() => '') : '';
  t.assert(!errText, `no tool error shown after runs (got: ${errText})`);
}
