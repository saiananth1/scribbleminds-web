import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  await t.goto();

  const heading = (await t.heading()) || '';
  t.note(`heading: ${heading}`);
  t.assert(/CSV Cleaner/i.test(heading), `heading is CSV Cleaner: ${heading}`);

  const cleanBtnCount = await t.page.getByRole('button', { name: /Clean CSV/i }).count();
  t.assert(cleanBtnCount > 0, 'Clean CSV primary button present');

  const textareaCount = await t.page.locator('textarea[name="input"]').count();
  t.assert(textareaCount > 0, 'CSV input textarea present');

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount > 0, 'file import control present');

  const dedupeChecked = await t.page.locator('input[name="dedupe"]').isChecked().catch(() => false);
  t.assert(dedupeChecked === true, 'Remove duplicate rows checkbox checked by default');

  async function preText() {
    return (await t.page.locator('[data-wb-output] pre').first().textContent().catch(() => '')) || '';
  }
  async function metaText() {
    return (await t.page.locator('[data-wb-meta]').textContent().catch(() => '')) || '';
  }
  async function waitForPre(substring, timeoutMs = 15000) {
    const start = Date.now();
    let last = '';
    while (Date.now() - start < timeoutMs) {
      last = await preText();
      if (last.includes(substring)) return last;
      await t.page.waitForTimeout(400);
    }
    return last;
  }

  // 1) Real customer path A: upload the data.csv fixture and run it.
  await t.uploadFirst(['data.csv']);
  await t.page.waitForTimeout(600);
  await t.clickButton(/Clean CSV/i);
  const fixtureOut = await waitForPre('Carol,Berlin,90');
  t.note(`fixture output pre: ${JSON.stringify(fixtureOut)}`);
  t.assert(fixtureOut.includes('name,city,score,active'), 'fixture upload cleaned header present');
  t.assert(fixtureOut.includes('Carol,Berlin,90'), 'fixture upload cleaned row Carol present');
  t.assert(fixtureOut.includes('"Alice, A.",New York,98'), 'fixture quoted-comma cell preserved/quoted correctly');

  // 2) Real customer path B: custom messy paste with extra spaces, blank row, duplicate-after-normalisation.
  const messy = [
    '  Name ,  City ,  Score ',
    '  Alice   Smith ,  New   York , 98 ',
    '',
    ' Alice Smith , New York , 98 ',
    ' "Bob, Jr." , Tokyo , 85 ',
    ' Carol , Berlin , 90 ',
  ].join('\n');

  await t.fillFirstTextarea(messy);
  // Ensure dedupe stays on (customer default)
  const dedupe2 = await t.page.locator('input[name="dedupe"]').isChecked().catch(() => false);
  if (!dedupe2) await t.page.locator('input[name="dedupe"]').check();

  await t.clickButton(/Clean CSV/i);
  const settled = await t.waitSettled(20000);
  t.note(`settled kind: ${settled.kind}`);
  const out = await waitForPre('Alice Smith,New York,98', 20000);
  t.note(`custom output pre: ${JSON.stringify(out)}`);
  t.note(`meta: ${await metaText()}`);

  const expected = 'Name,City,Score\nAlice Smith,New York,98\n"Bob, Jr.",Tokyo,85\nCarol,Berlin,90';
  t.assert(out.trim() === expected, `cleaned CSV exactly matches expected transformed value`);
  t.assert(out.includes('"Bob, Jr.",Tokyo,85'), 'quoted comma cell re-quoted in output');

  const aliceLines = out.split('\n').filter((l) => l.includes('Alice Smith'));
  t.assert(aliceLines.length === 1, `duplicate Alice row removed (found ${aliceLines.length} Alice lines)`);

  const hasBlankOrMessy = out.split('\n').some((l) => l.trim() === '' || l.startsWith(' ') || l.includes('  '));
  t.assert(!hasBlankOrMessy, 'no blank rows or leading/double whitespace remain in cleaned output');

  const meta = await metaText();
  t.assert(/Kept 4 clean row/.test(meta), `meta reports kept 4 rows: ${meta}`);
  t.assert(/removed 1 duplicate/.test(meta), `meta reports removed 1 duplicate: ${meta}`);

  const errText = await t.page.evaluate(() => {
    const el = document.querySelector('[data-wb-error]');
    return el && !el.hidden ? (el.textContent || '').trim() : '';
  }).catch(() => '');
  t.assert(!errText, `no tool error shown: ${errText}`);

  // 3) Download verification
  const clicked = await t.clickDownloadLink(/Download cleaned\.csv/i);
  t.assert(clicked === true, 'Download cleaned.csv link clicked');
  const saved = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0, 'download captured');
  t.assert(saved.some((d) => d.bytes > 0), 'download non-empty');
  t.assert(saved.some((d) => /cleaned\.csv/i.test(d.name)), 'download filename is cleaned.csv');

  // Read the saved download to verify its actual CSV content semantically.
  try {
    const dl = saved.find((d) => /cleaned\.csv/i.test(d.name)) || saved[0];
    if (dl && dl.name) {
      const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'csv-cleaner', dl.name);
      const content = fs.readFileSync(dlPath, 'utf8');
      t.note(`download content: ${JSON.stringify(content)}`);
      t.assert(content.trim() === expected, 'downloaded cleaned.csv content exactly matches expected CSV');
    }
  } catch (e) {
    t.assert(false, `could not read downloaded file: ${String(e).slice(0, 200)}`);
  }
}
