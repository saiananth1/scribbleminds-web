import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/CSV Sort Filter/i.test(h || ''), `heading is CSV Sort Filter: ${h}`);

  const hasTextarea = await t.page.locator('textarea').count();
  const hasSort = await t.page.locator('input[name="sortColumn"], #sortColumn, input[placeholder*="sort" i]').first().count().catch(() => 0);
  const btnCount = await t.page.getByRole('button', { name: /CSV Sort Filter/i }).count();
  t.assert(hasTextarea > 0, 'has input textarea');
  t.note(`sortColumn candidates=${hasSort} actionButtonCount=${btnCount}`);
  t.assert(btnCount > 0, 'has primary CSV Sort Filter button');

  // Custom realistic inventory/team data, distinct from sample (Alice/Bob/Carol).
  // Deliberately unsorted: Zoe (72, Berlin) first, Elena (95, Berlin) last.
  const csv = [
    'name,team,score',
    'Zoe Becker,Berlin,72',
    'Marcus Wright,London,91',
    'Priya Nair,Tokyo,88',
    'Elena Rossi,Berlin,95',
  ].join('\n');

  // Fill by field name; fall back to id/first elements if name attr differs.
  try { await t.fill('input', csv); } catch (e) { t.note(`fill input by name failed, fallback textarea: ${e.message}`); await t.fillFirstTextarea(csv); }
  try { await t.fill('sortColumn', 'score'); } catch (e) {
    t.note(`fill sortColumn by name failed, fallback id: ${e.message}`);
    await t.page.locator('#sortColumn').first().fill('score');
  }
  try { await t.fill('direction', 'desc'); } catch (e) {
    t.note(`fill direction by name failed, fallback id: ${e.message}`);
    await t.page.locator('#direction').first().selectOption('desc');
  }
  try { await t.fill('filterText', 'Berlin'); } catch (e) {
    t.note(`fill filterText by name failed, fallback id: ${e.message}`);
    await t.page.locator('#filterText').first().fill('Berlin');
  }

  // Verify the form actually holds our custom values before running.
  const vals = await t.page.evaluate(() => {
    const get = (sel) => { const el = document.querySelector(sel); return el ? el.value : null; };
    return {
      input: get('textarea[name="input"], #input, textarea'),
      sortColumn: get('input[name="sortColumn"], #sortColumn'),
      direction: get('select[name="direction"], #direction'),
      filterText: get('input[name="filterText"], #filterText'),
    };
  }).catch(() => ({}));
  t.note(`form values: sort=${vals.sortColumn} dir=${vals.direction} filter=${vals.filterText} csvStart=${String(vals.input || '').slice(0, 40)}`);
  t.assert(String(vals.input || '').includes('Elena Rossi'), 'input textarea holds custom Elena row');
  t.assert(vals.sortColumn === 'score', `sortColumn=score (got ${vals.sortColumn})`);
  t.assert(vals.direction === 'desc', `direction=desc (got ${vals.direction})`);
  t.assert(/Berlin/i.test(vals.filterText || ''), `filterText=Berlin (got ${vals.filterText})`);

  await t.clickButton(/CSV Sort Filter/i);

  // Poll until output reflects OUR custom input (avoid placeholder false-positive).
  let out = '';
  for (let i = 0; i < 40; i++) {
    out = (await t.outputText()) || '';
    // outputText only reads [data-wb-output]; also gather full result-area text as backup
    if (!out.includes('Elena')) {
      const body = await t.page.evaluate(() => document.body.innerText || '').catch(() => '');
      // keep body as candidate only if it contains result meta
      if (body.includes('Elena Rossi') && body.includes('descending')) out = body;
    }
    if (out.includes('Elena') && out.includes('Zoe')) break;
    const err = await t.errorText().catch(() => '');
    if (err) { t.note(`error during poll: ${err}`); break; }
    await t.page.waitForTimeout(500);
  }
  // If t.outputText was empty/narrow, fall back to body text for assertions
  let bodyText = '';
  try { bodyText = await t.page.evaluate(() => document.body.innerText || ''); } catch {}
  const combined = out && out.includes('Elena') ? out : (bodyText || out);
  t.note(`output snippet: ${combined.slice(0, 400).replace(/\s+/g, ' ')}`);

  const errText = await t.errorText().catch(() => '');
  t.assert(!errText, `no tool error (got: ${errText || 'none'})`);
  t.assert(combined.includes('Elena Rossi'), 'output contains Elena Rossi (custom row)');
  t.assert(combined.includes('Zoe Becker'), 'output contains Zoe Becker (custom row)');
  t.assert(combined.includes('95'), 'output contains Elena score 95');
  t.assert(combined.includes('72'), 'output contains Zoe score 72');

  const idxElena = combined.indexOf('Elena');
  const idxZoe = combined.indexOf('Zoe');
  t.assert(idxElena >= 0 && idxZoe >= 0 && idxElena < idxZoe, `descending sort: Elena(95) before Zoe(72) [idx ${idxElena} < ${idxZoe}]`);

  // Filter Berlin should exclude London/Tokyo rows from result output.
  // Check only the result output if available; body contains our input textarea value
  // in DOM text? textarea value is not innerText, so body innerText should be result-only for rows.
  const resultText = out.includes('Elena') ? out : combined;
  t.assert(!resultText.includes('Marcus'), 'filter Berlin excludes Marcus (London)');
  t.assert(!resultText.includes('Priya'), 'filter Berlin excludes Priya (Tokyo)');

  t.note(`body contains descending word: ${/descending/i.test(bodyText || '')}`);
  t.assert(combined.indexOf('95') >= 0 && combined.indexOf('95') < combined.indexOf('72'), 'numeric descending order: score 95 appears before 72 in output');
  t.assert(/score/i.test(combined), 'output mentions score column / header');

  // Optional download verification (stronger evidence if a download link exists)
  const clicked = await t.clickDownloadLink().catch(() => false);
  t.note(`download link clicked: ${clicked}`);
  if (clicked) {
    await t.page.waitForTimeout(800);
    const saved = await t.saveDownloads();
    t.note(`saved downloads: ${JSON.stringify(saved)}`);
    if (saved.length) {
      t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
      const first = saved.find((d) => d.bytes > 0);
      if (first) {
        const dest = path.join(process.cwd(), '.scratch', 'downloads', 'csv-sort-filter', first.name);
        try {
          const content = fs.readFileSync(dest, 'utf8');
          t.note(`download content snippet: ${first.name} :: ${content.slice(0, 300).replace(/\s+/g, ' ')}`);
          t.assert(content.includes('Elena Rossi'), 'download contains Elena Rossi');
          t.assert(content.indexOf('Elena Rossi') < content.indexOf('Zoe Becker'), 'download sorted Elena before Zoe');
          t.assert(!content.includes('Marcus'), 'download filtered out Marcus');
        } catch (e) {
          t.note(`could not read download file ${dest}: ${e.message}`);
        }
      }
    }
  }
}
