export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.assert(/CSV Analyzer/i.test(heading), `heading is CSV Analyzer (got: ${heading.trim() || '(empty)'})`);
  t.note(`heading: ${heading.trim()}`);

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  const fileCount = await t.page.locator('input[type="file"]').count();
  const runBtnCount = await t.page.getByRole('button', { name: /CSV Analyzer/i }).count();
  t.assert(textareaCount > 0, `CSV textarea[name=input] present (count=${textareaCount})`);
  t.assert(fileCount > 0, `file import input present (count=${fileCount})`);
  t.assert(runBtnCount > 0, `primary CSV Analyzer button present (count=${runBtnCount})`);

  async function pollOutput(needle, timeoutMs = 20000) {
    const start = Date.now();
    let out = '';
    let meta = '';
    while (Date.now() - start < timeoutMs) {
      out = await t.outputText().catch(() => '');
      meta = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
      const combined = `${meta || ''}\n${out || ''}`;
      if (combined.includes(needle)) return { combined, out, meta: meta || '' };
      const err = await t.errorText().catch(() => '');
      if (err) return { combined, out, meta: meta || '', error: err };
      await t.page.waitForTimeout(400);
    }
    return { combined: `${meta || ''}\n${out || ''}`, out, meta: meta || '' };
  }

  // ---- PRIMARY: own typed realistic CSV ----
  // Distinctive inventory data:
  // qty 10,20,30 -> min 10 max 30 mean/median 20.00
  // revenue 100,300,200 -> min 100 max 300 mean/median 200.00
  // warehouse -> text, distinct 2 ; series -> text distinct 3
  const customCsv = [
    'series,warehouse,qty,revenue',
    'AlphaQ1,Denver,10,100',
    'BetaQ2,Austin,20,300',
    'GammaQ3,Denver,30,200',
  ].join('\n');

  try {
    await t.fill('input', customCsv);
  } catch (e) {
    t.note(`t.fill(input) failed (${e.message}), falling back to first textarea`);
    await t.fillFirstTextarea(customCsv);
  }

  const taVal1 = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.assert(taVal1.includes('AlphaQ1') && taVal1.includes('GammaQ3'), 'custom CSV typed into textarea (AlphaQ1/GammaQ3 present)');

  await t.clickButton(/CSV Analyzer/);
  const r1 = await pollOutput('20.00');
  t.note(`after custom run meta: ${(r1.meta || '').trim()} | output head: ${(r1.out || '').slice(0, 300).replace(/\s+/g, ' ')}`);
  t.assert(!r1.error, `no tool error on custom run${r1.error ? ': ' + r1.error : ''}`);
  t.assert(/4 column/i.test(r1.combined), `meta/output reports 4 columns (got meta: ${(r1.meta || '').trim()})`);
  t.assert(/3 data row/i.test(r1.combined), `meta/output reports 3 data rows (got meta: ${(r1.meta || '').trim()})`);
  t.assert(r1.combined.includes('qty'), 'output column row for qty');
  t.assert(r1.combined.includes('revenue'), 'output column row for revenue');
  t.assert(r1.combined.includes('warehouse'), 'output column row for warehouse');
  t.assert(r1.combined.includes('series'), 'output column row for series');
  t.assert(r1.combined.includes('20.00'), 'qty mean/median 20.00 for 10,20,30');
  t.assert(r1.combined.includes('200.00'), 'revenue mean/median 200.00 for 100,300,200');
  t.assert(r1.combined.includes('number'), 'qty/revenue detected as number type');
  t.assert(r1.combined.includes('text'), 'series/warehouse detected as text type');
  // Min/max are bare numbers in table cells; check they appear in the output stage.
  t.assert(r1.out.includes('Column') && r1.out.includes('Mean') && r1.out.includes('Median'), 'output table has Column/Mean/Median headers');

  // ---- SECONDARY: upload fixture data.csv like a customer importing a file ----
  // data.csv: name,city,score,active / "Alice, A.",New York,98,true / Bob,Tokyo,85,false / Carol,Berlin,90,true
  // score 98,85,90 -> mean 91.00 median 90.00 min 85 max 98 ; 4 columns, active distinct column present
  await t.uploadFirst(['data.csv']);
  await t.page.waitForTimeout(600);
  const taVal2 = await t.page.locator('textarea[name="input"]').first().inputValue().catch(() => '');
  t.note(`after upload textarea head: ${(taVal2 || '').slice(0, 120).replace(/\n/g, ' | ')}`);
  t.assert(taVal2.includes('score,active') || taVal2.includes('Alice'), 'file upload imported data.csv into textarea');

  await t.clickButton(/CSV Analyzer/);
  const r2 = await pollOutput('91.00');
  t.note(`after upload run meta: ${(r2.meta || '').trim()} | output head: ${(r2.out || '').slice(0, 300).replace(/\s+/g, ' ')}`);
  t.assert(!r2.error, `no tool error on uploaded run${r2.error ? ': ' + r2.error : ''}`);
  t.assert(r2.combined.includes('score'), 'uploaded run output includes score column');
  t.assert(r2.combined.includes('active'), 'uploaded run output includes active column');
  t.assert(r2.combined.includes('91.00'), 'score mean 91.00 for 98,85,90');
  t.assert(r2.combined.includes('90.00'), 'score median 90.00 for 98,85,90');
  t.assert(/4 column/i.test(r2.combined), 'uploaded run meta reports 4 columns');

  // Optional download capture (output text already verified; only assert if a download happens)
  const hadLink = await t.clickDownloadLink().catch(() => false);
  t.note(`clickDownloadLink returned: ${hadLink}`);
  if (hadLink) {
    await t.page.waitForTimeout(800);
    const dl = await t.saveDownloads();
    t.note(`downloads: ${JSON.stringify(dl)}`);
    if (dl.length) {
      t.assert(dl.every((d) => d.bytes > 0), `download(s) non-empty: ${dl.map((d) => `${d.name} ${d.bytes}b ${d.magic}`).join(', ')}`);
    }
  } else {
    t.note('no download link present; verified via output text instead');
  }
}
