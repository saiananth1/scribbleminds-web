export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/gitignore/i.test(heading), `heading mentions gitignore: "${heading}"`);

  // Controls: stack select with expected options + primary action button
  const stackInfo = await t.page.evaluate(() => {
    const sel = document.querySelector('select[name="stack"]');
    if (!sel) return null;
    return {
      value: sel.value,
      options: [...sel.options].map((o) => o.value),
    };
  });
  t.note(`stack control: ${JSON.stringify(stackInfo)}`);
  t.assert(!!stackInfo, 'Tech stack select (name="stack") is present');
  t.assert(
    !!stackInfo && ['node', 'python', 'rust', 'go', 'java', 'macos'].every((v) => stackInfo.options.includes(v)),
    `stack options include node/python/rust/go/java/macos: ${stackInfo ? stackInfo.options.join(',') : 'none'}`
  );

  const genCount = await t.page.getByRole('button', { name: /Generate \.gitignore/i }).count();
  t.assert(genCount > 0, 'Generate .gitignore primary button is present');
  const labelText = await t.page.evaluate(() => document.body.innerText.slice(0, 2000));
  t.assert(/Tech stack/i.test(labelText), 'page shows Tech stack label');

  // PRIMARY custom use case: choose Python (non-default, default is node)
  await t.fill('stack', 'python');
  const chosen = await t.page.evaluate(() => document.querySelector('select[name="stack"]')?.value || '');
  t.assert(chosen === 'python', `selected stack python via fill (actual=${chosen})`);

  await t.clickButton(/Generate \.gitignore/);

  // Poll until output reflects OUR python choice (avoid false-positive on default node output)
  let output = '';
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    output = (await t.outputText()) || '';
    if (!output) {
      // Fallback: scan workbench output region / body text
      output = await t.page.evaluate(() => {
        const el = document.querySelector('[data-wb-output]');
        return el ? (el.textContent || '') : (document.body.innerText || '');
      });
    }
    if (output.includes('__pycache__')) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`python output (first 500): ${output.slice(0, 500)}`);
  t.assert(output.includes('__pycache__/'), 'python output contains __pycache__/ from custom python selection');
  t.assert(output.includes('.venv/'), 'python output contains .venv/');
  t.assert(output.includes('.pytest_cache/'), 'python output contains .pytest_cache/');
  t.assert(output.includes('*.py[cod]'), 'python output contains *.py[cod]');
  t.assert(!output.includes('node_modules/'), 'python output does NOT contain node default node_modules/ (custom input reflected)');

  // No tool error surfaced
  const errText = await t.page.evaluate(() => {
    const e = document.querySelector('#tool-form-error, [data-wb-error], [role="alert"]');
    return e ? (e.textContent || '').trim() : '';
  }).catch(() => '');
  t.note(`error region: ${errText}`);
  t.assert(!errText || !/error|invalid/i.test(errText), 'no error shown after python generation');

  // Second custom stack proves output is dynamic, not static placeholder
  await t.fill('stack', 'rust');
  const chosen2 = await t.page.evaluate(() => document.querySelector('select[name="stack"]')?.value || '');
  t.assert(chosen2 === 'rust', `selected stack rust (actual=${chosen2})`);
  await t.clickButton(/Generate \.gitignore/);
  let output2 = '';
  const deadline2 = Date.now() + 20000;
  while (Date.now() < deadline2) {
    output2 = (await t.outputText()) || '';
    if (!output2) {
      output2 = await t.page.evaluate(() => {
        const el = document.querySelector('[data-wb-output]');
        return el ? (el.textContent || '') : (document.body.innerText || '');
      });
    }
    if (output2.includes('Cargo.lock') || output2.includes('target/')) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`rust output (first 500): ${output2.slice(0, 500)}`);
  t.assert(output2.includes('target/'), 'rust output contains target/');
  t.assert(output2.includes('Cargo.lock'), 'rust output contains Cargo.lock');
  t.assert(output2.includes('**/*.rs.bk'), 'rust output contains **/*.rs.bk');

  // Optional download if offered; output text already verified semantically above
  const clickedDownload = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${clickedDownload}`);
  if (clickedDownload) {
    const dl = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(dl)}`);
    if (dl.length) t.assert(dl.every((d) => d.bytes > 0), 'download(s) non-empty if present');
  }
}
