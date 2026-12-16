export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(h && /CSS/i.test(h) && /minif/i.test(h), `heading mentions CSS minifier: ${h}`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, 'CSS source textarea (name=input) present');

  const runBtnCount = await t.page.getByRole('button', { name: /Minify CSS/i }).count();
  t.assert(runBtnCount > 0, 'Minify CSS primary button present');

  const customCSS = `/* QA Hero banner comment 42XYZ */
.hero-banner {
  background-color: #1a73e8;
  color: white;
  padding: 20px 40px;
  font-size: 24px;
}

.pricing-card {
  margin: 10px auto;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
}
`;
  const expected = '.hero-banner{background-color:#1a73e8;color:white;padding:20px 40px;font-size:24px;}.pricing-card{margin:10px auto;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,0.15);}';

  await t.fill('input', customCSS);
  // Click primary action like a customer (live-run may also fire, click is explicit)
  try { await t.clickButton(/Minify CSS/i); } catch (e) { t.note(`clickButton failed, relying on live run: ${e}`); }

  // Poll until output reflects OUR custom input (avoid placeholder/sample false positives)
  let output = '';
  for (let i = 0; i < 40; i++) {
    output = (await t.outputText()) || '';
    if (output.includes('.hero-banner') && output.includes('#1a73e8')) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output: ${output.slice(0, 400)}`);

  const err = await t.errorText().catch(() => '');
  t.assert(!err, `no tool error${err ? `: ${err}` : ''}`);
  t.assert(output.includes('.hero-banner'), 'output contains .hero-banner selector');
  t.assert(output.includes('background-color:#1a73e8'), 'output contains minified background-color:#1a73e8');
  t.assert(output.includes('padding:20px 40px'), 'output preserves space in padding:20px 40px value');
  t.assert(output.includes('.pricing-card'), 'output contains .pricing-card selector');
  t.assert(output.includes('box-shadow:0 2px 8px rgba(0,0,0,0.15)'), 'output contains minified box-shadow with rgba commas collapsed');
  t.assert(!output.includes('/*') && !output.includes('42XYZ') && !output.includes('QA Hero'), 'output strips CSS comment');
  t.assert(!output.includes('\n'), 'output is single-line minified (no newlines)');
  t.assert(output.trim().length > 0 && output.trim().length < customCSS.length, `output shorter than input (${output.trim().length} < ${customCSS.length})`);
  t.assert(output.trim() === expected, `output exactly equals expected minified CSS: ${output.trim()}`);

  const meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
  t.note(`meta: ${meta}`);
  if (meta) t.assert(/Minified/i.test(meta), `meta reports minification: ${meta}`);
}
