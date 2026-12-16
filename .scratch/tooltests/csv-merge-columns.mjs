import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = (await t.heading()) || '';
  t.note(`heading=${heading}`);
  t.assert(/CSV Merge Columns/i.test(heading), `heading is CSV Merge Columns (got: ${heading})`);

  // Controls present (workflow workbench fields)
  const controlChecks = [
    ['textarea[name="input"]', 'input textarea'],
    ['input[name="columns"]', 'columns input'],
    ['input[name="separator"]', 'separator input'],
    ['input[name="mergedName"]', 'mergedName input'],
    ['button[data-wb-sample]', 'Try sample button'],
    ['button[data-wb-run]', 'primary run button'],
  ];
  for (const [sel, label] of controlChecks) {
    const count = await t.page.locator(sel).count();
    t.assert(count > 0, `control present: ${label} (${sel} count=${count})`);
  }

  // PRIMARY real use case with OWN realistic input (not sample, not fixture)
  // Merge non-adjacent first+city with custom separator into person_city
  const csv = [
    'first,last,city,score',
    'Maya,Patel,Paris,88',
    'Jonas,Keller,Berlin,92',
    'Priya,Nair,Mumbai,95',
  ].join('\n');

  await t.fill('input', csv);
  await t.fill('columns', 'first,city');
  await t.fill('separator', ' @ ');
  await t.fill('mergedName', 'person_city');

  // Verify fields actually took our values before running
  const inputVal = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(inputVal.includes('Maya,Patel,Paris,88'), 'input textarea holds custom CSV');
  const sepVal = await t.page.locator('input[name="separator"]').first().inputValue().catch(() => '');
  t.assert(sepVal === ' @ ', `separator set to " @ " (got "${sepVal}")`);

  // Run the way a customer would
  await t.clickButton('CSV Merge Columns');

  // Poll until output reflects OUR custom input (avoid placeholder false-positive)
  let output = '';
  let error = '';
  for (let i = 0; i < 40; i++) {
    await t.page.waitForTimeout(500);
    output = (await t.outputText()) || '';
    // t.outputText reads [data-wb-output]; also gather full output panel text as fallback
    if (!output.includes('Maya')) {
      const panel = await t.page.evaluate(() => {
        const el = document.querySelector('[data-wb-output]');
        const meta = document.querySelector('[data-wb-meta]');
        return ((meta ? meta.textContent || '' : '') + '\n' + (el ? el.textContent || '' : ''));
      }).catch(() => output);
      if (panel && panel.length > output.length) output = panel;
    }
    error = (await t.errorText()) || '';
    if (error) break;
    if (output.includes('Maya @ Paris') && output.includes('Priya @ Mumbai')) break;
  }
  t.note(`error=${error} output=${output.slice(0, 500)}`);
  t.assert(!error, `no tool error (got: ${error || 'none'})`);

  // Semantic verification of correctly transformed expected values
  t.assert(output.includes('person_city'), 'output contains merged column header person_city');
  t.assert(output.includes('Maya @ Paris'), 'output contains Maya @ Paris (first @ city)');
  t.assert(output.includes('Jonas @ Berlin'), 'output contains Jonas @ Berlin');
  t.assert(output.includes('Priya @ Mumbai'), 'output contains Priya @ Mumbai');
  t.assert(output.includes('Patel'), 'output retains kept column value Patel (last)');
  t.assert(output.includes('88'), 'output retains kept column value 88 (score)');

  // Try download if present; verify non-empty and content if captured
  const clicked = await t.clickDownloadLink();
  t.note(`clickDownloadLink=${clicked}`);
  if (clicked) {
    const saved = await t.saveDownloads();
    t.note(`savedDownloads=${JSON.stringify(saved)}`);
    t.assert(saved.length > 0 && saved.every((d) => d.bytes > 0), 'download captured and non-empty');
    if (saved.length > 0) {
      try {
        const dest = path.join(process.cwd(), '.scratch', 'downloads', 'csv-merge-columns', saved[0].name);
        const content = fs.readFileSync(dest, 'utf8');
        t.note(`download head=${content.slice(0, 300)}`);
        t.assert(content.includes('Maya @ Paris'), 'download content contains Maya @ Paris');
        t.assert(content.includes('person_city'), 'download content contains person_city header');
      } catch (e) {
        t.note(`download read failed (non-fatal if output passed): ${e.message}`);
      }
    }
  } else {
    t.note('no download link present; output-text verification above is primary evidence');
  }
}
