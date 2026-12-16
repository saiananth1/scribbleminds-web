export default async function run(t) {
  await t.goto();
  const h = ((await t.heading()) || '').trim();
  t.note(`heading: ${h}`);
  t.assert(/whitespace visualizer/i.test(h), `heading mentions Whitespace Visualizer: "${h}"`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, `textarea[name=input] present (count=${textareaCount})`);

  const btnCount = await t.page.getByRole('button', { name: /Whitespace Visualizer/i }).count();
  t.note(`primary button count=${btnCount}`);
  t.assert(btnCount > 0, `primary "Whitespace Visualizer" button present (count=${btnCount})`);

  const getOutput = async () => {
    const pre = t.page.locator('[data-wb-output] pre').first();
    if (await pre.count()) {
      const txt = await pre.innerText().catch(() => '');
      if (txt && txt.trim()) return txt;
    }
    return (await t.page.locator('[data-wb-output]').first().innerText().catch(() => '')) || '';
  };

  const waitForIncludes = async (needle, ms = 20000) => {
    const start = Date.now();
    let out = '';
    while (Date.now() - start < ms) {
      out = await getOutput();
      if (out.includes(needle)) return out;
      const err = await t.errorText().catch(() => '');
      if (err) break;
      await t.page.waitForTimeout(400);
    }
    return out;
  };

  // 1) PRIMARY custom use case (NOT Try sample): realistic code-like text
  // with a tab indent, double spaces, and a trailing space.
  // Tool spec: ' ' -> ␣, '\t' -> ⇥, '\n' -> '⏎\n'
  const custom1 = "ZQXMARKER head\tindented  double\nsecond line\tend\ntrailing space ";
  const expected1 = "ZQXMARKER␣head⇥indented␣␣double⏎\nsecond␣line⇥end⏎\ntrailing␣space␣";
  // sanity: hard-coded expected matches independent transform computation
  const computed1 = custom1.replace(/ /g, '␣').replace(/\t/g, '⇥').replace(/\n/g, '⏎\n').replace(/\r/g, '␍');
  t.assert(computed1 === expected1, 'hard-coded expected1 matches independent transform');
  t.note(`custom1=${JSON.stringify(custom1)} expected1=${JSON.stringify(expected1)}`);

  await t.fill('input', custom1);
  const filled1 = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(filled1.includes('ZQXMARKER'), `custom input applied to textarea (value head: ${JSON.stringify(filled1.slice(0, 60))})`);
  await t.page.waitForTimeout(300);
  await t.clickButton(/Whitespace Visualizer/);
  let out1 = await waitForIncludes(expected1, 20000);
  t.note(`output1=${JSON.stringify(out1)}`);

  t.assert(out1.length > 0, 'output non-empty after Whitespace Visualizer');
  t.assert(out1.includes(expected1), `output contains exactly transformed custom text: ${JSON.stringify(expected1)}`);
  t.assert(out1.includes('ZQXMARKER␣head'), 'space after marker shown as ␣');
  t.assert(out1.includes('head⇥indented'), 'tab shown as ⇥');
  t.assert(out1.includes('indented␣␣double'), 'double space shown as ␣␣');
  t.assert(out1.includes('double⏎'), 'newline shown as ⏎');
  t.assert(out1.includes('second␣line⇥end⏎'), 'second line spaces/tab/newline transformed');
  t.assert(out1.includes('trailing␣space␣'), 'trailing space shown as ␣ at end');
  t.assert(!out1.includes(custom1), 'raw untransformed custom input not present in output');
  t.assert(!out1.includes('\t'), 'no literal tab remains in output');

  const body1 = (await t.page.locator('body').innerText().catch(() => '')) || '';
  t.assert(body1.includes('Spaces shown as ␣, tabs as ⇥, line breaks as ⏎'), 'meta legend explains ␣/⇥/⏎ symbols');
  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error after primary run${err1 ? ': ' + err1 : ''}`);

  // 2) Second distinct custom input: proves output tracks new input
  // (guards against waitSettled false-positive on placeholder/default).
  const custom2 = "Beta\tCHECK42  done\nnext";
  const expected2 = "Beta⇥CHECK42␣␣done⏎\nnext";
  t.note(`custom2=${JSON.stringify(custom2)} expected2=${JSON.stringify(expected2)}`);
  await t.fill('input', custom2);
  await t.page.waitForTimeout(300);
  await t.clickButton(/Whitespace Visualizer/);
  let out2 = await waitForIncludes(expected2, 20000);
  t.note(`output2=${JSON.stringify(out2)}`);

  t.assert(out2.includes(expected2), `second run transforms new input exactly: ${JSON.stringify(expected2)}`);
  t.assert(!out2.includes('ZQXMARKER'), 'second output no longer contains first custom marker');
  t.assert(!out2.includes(custom2), 'raw second input not present in output');
  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error after second run${err2 ? ': ' + err2 : ''}`);
}
