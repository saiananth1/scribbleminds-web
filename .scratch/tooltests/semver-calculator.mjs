export default async function run(t) {
  await t.goto();
  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/SemVer Calculator/i.test(heading), `page heading is SemVer Calculator: ${heading}`);

  // Verify controls exist by field name
  const controls = await t.page.evaluate(() => {
    const names = [...document.querySelectorAll('[data-wb-field]')].map((e) => e.getAttribute('name'));
    const labels = [...document.querySelectorAll('label')].map((e) => (e.textContent || '').trim());
    const runBtn = document.querySelector('[data-wb-run]');
    return { names, labels, runText: runBtn ? (runBtn.textContent || '').trim() : '' };
  });
  t.note(`controls: ${JSON.stringify(controls)}`);
  t.assert(controls.names.includes('input'), 'input field present');
  t.assert(controls.names.includes('bump'), 'bump select present');
  t.assert(controls.names.includes('compare'), 'compare field present');
  t.assert(controls.names.includes('range'), 'range field present');
  t.assert(/SemVer Calculator/i.test(controls.runText), `primary run button present: ${controls.runText}`);

  // Custom realistic scenario (distinct from default 1.2.3 and sample 1.4.2)
  // Input: 2.7.9-beta.1+build.42, bump=minor => 2.8.0
  // Compare: 2.7.8 => greater than
  // Range: >=2.0.0 => satisfies yes
  await t.fill('input', '2.7.9-beta.1+build.42');
  await t.fill('bump', 'minor');
  await t.fill('compare', '2.7.8');
  await t.fill('range', '>=2.0.0');

  // Verify fills stuck
  const values = await t.page.evaluate(() => {
    const get = (n) => {
      const el = document.querySelector(`[name="${n}"]`);
      return el ? (el.value || '') : '';
    };
    return { input: get('input'), bump: get('bump'), compare: get('compare'), range: get('range') };
  });
  t.note(`filled values: ${JSON.stringify(values)}`);
  t.assert(values.input === '2.7.9-beta.1+build.42', 'input value filled');
  t.assert(values.bump === 'minor', 'bump set to minor');
  t.assert(values.compare === '2.7.8', 'compare value filled');
  t.assert(values.range === '>=2.0.0', 'range value filled');

  await t.clickButton('SemVer Calculator');

  // Poll until output reflects OUR custom input (waitSettled can false-positive on placeholder)
  let output = '';
  let lastBody = '';
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    output = await t.page.locator('[data-wb-output]').first().textContent().catch(() => '');
    output = (output || '').trim();
    if (output.includes('major=2') && output.includes('2.8.0')) break;
    // also check whole body as fallback for meta/text rendering locations
    lastBody = await t.page.locator('body').innerText().catch(() => '');
    if (lastBody.includes('bump (minor) -> 2.8.0') || lastBody.includes('major=2 minor=7 patch=9')) {
      output = lastBody;
      break;
    }
    const err = await t.errorText().catch(() => '');
    if (err && err.length > 0 && !/Enter input/i.test(err)) {
      // may be error region holding stale text; break if error mentions Invalid
      if (/Invalid/i.test(err)) break;
    }
    await t.page.waitForTimeout(500);
  }
  t.note(`output after run: ${output.slice(0, 800)}`);

  // Semantic assertions
  t.assert(output.includes('major=2'), 'output parses major=2');
  t.assert(output.includes('minor=7'), 'output parses minor=7');
  t.assert(output.includes('patch=9'), 'output parses patch=9');
  t.assert(output.includes('prerelease=beta.1'), 'output parses prerelease=beta.1');
  t.assert(output.includes('build=build.42'), 'output parses build=build.42');
  t.assert(output.includes('bump (minor) -> 2.8.0'), 'bump minor yields 2.8.0');
  t.assert(output.includes('is greater than 2.7.8'), 'compare correctly says greater than 2.7.8');
  t.assert(/Satisfies.*>=2\.0\.0.*:\s*yes/i.test(output.replace(/\s+/g, ' ')) || output.includes('Satisfies “>=2.0.0”: yes') || output.includes('Satisfies ">=2.0.0": yes'), 'range >=2.0.0 satisfied yes');

  const errFinal = await t.errorText().catch(() => '');
  t.note(`final error text: ${JSON.stringify(errFinal)}`);
  // Only assert no error if error element visible content is not placeholder-ish; check pageerror via body
  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(!/Invalid version:\s*2\.7\.9/i.test(bodyText), 'no Invalid version error for custom input');
}
