import fs from 'node:fs';
import path from 'node:path';

// Replicate the documented seeded generator (LCG) to compute expected rows for seed 99.
const FIRST = ['Alice','Bob','Carol','David','Emma','Frank','Grace','Hugo','Ivy','Jonah','Kira','Liam','Maya','Noah','Olivia','Peter','Quinn','Rosa','Sam','Tara'];
const LAST = ['Smith','Johnson','Garcia','Kim','Novak','Patel','Haddad','Muller','Rossi','Dubois','Nagy','Singh','Costa','Larsen','Ivanov','Moreau'];
const CITIES = ['New York','Tokyo','Berlin','Toronto','Sydney','Lisbon','Oslo','Nairobi','Seoul','Austin'];
const DOMAINS = ['example.com','mail.org','corp.net','team.io'];
function expectedRows(count, seed) {
  let state = seed >>> 0 || 1;
  const rand = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 0x100000000; };
  const rows = [];
  for (let i = 0; i < count; i++) {
    const first = FIRST[Math.floor(rand() * FIRST.length)];
    const last = LAST[Math.floor(rand() * LAST.length)];
    const name = `${first} ${last}`;
    const amount = Math.round((10 + rand() * 990) * 100) / 100;
    const day = 1 + Math.floor(rand() * 28);
    rows.push({
      id: i + 1, name,
      email: `${first.toLowerCase()}.${last.toLowerCase()}@${DOMAINS[Math.floor(rand() * DOMAINS.length)]}`,
      city: CITIES[Math.floor(rand() * CITIES.length)],
      amount,
      active: rand() > 0.35 ? 'true' : 'false',
      created_at: `2026-${String(1 + Math.floor(rand() * 12)).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    });
  }
  return rows;
}

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.assert(/Mock Data Generator/i.test(h || ''), `heading is Mock Data Generator: ${h}`);

  const controls = await t.page.evaluate(() => {
    const fields = [...document.querySelectorAll('[data-wb-field]')].map((el) => ({
      name: el.name, tag: el.tagName, type: el.type || '', value: el.value || '',
      options: el.tagName === 'SELECT' ? [...el.options].map((o) => o.value) : null,
    }));
    const buttons = [...document.querySelectorAll('button')].map((b) => (b.textContent || '').trim());
    return { fields, buttons };
  });
  t.note(`controls: ${JSON.stringify(controls)}`);
  const byName = Object.fromEntries(controls.fields.map((f) => [f.name, f]));
  t.assert(!!byName.count && byName.count.value === '10', `count field present default 10: ${byName.count?.value}`);
  t.assert(!!byName.seed && byName.seed.value === '42', `seed field present default 42: ${byName.seed?.value}`);
  t.assert(!!byName.format && (byName.format.options || []).join(',') === 'json,csv,sql,typescript', `format select options json,csv,sql,typescript: ${byName.format?.options}`);
  t.assert(controls.buttons.some((b) => /Mock Data Generator/i.test(b)), `primary action button present: ${controls.buttons.join('|')}`);

  // --- Primary custom use case: 3 rows, seed 99, JSON ---
  await t.fill('count', '3');
  await t.fill('seed', '99');
  await t.fill('format', 'json');
  await t.page.waitForTimeout(300);
  await t.clickButton('Mock Data Generator');

  const expected = expectedRows(3, 99);
  t.note(`expected seed99 rows: ${JSON.stringify(expected)}`);

  // Poll until output reflects OUR custom input (not the auto-run default 10/42)
  let output = '', meta = '', parsed = null;
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    output = (await t.page.locator('[data-wb-output]').textContent().catch(() => '')) || '';
    meta = (await t.page.locator('[data-wb-meta]').textContent().catch(() => '')) || '';
    const a = output.indexOf('['), b = output.lastIndexOf(']');
    if (a >= 0 && b > a) {
      try { parsed = JSON.parse(output.slice(a, b + 1)); } catch { parsed = null; }
    }
    if (parsed && Array.isArray(parsed) && parsed.length === 3 && /seed 99/.test(meta)) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`meta after JSON run: ${meta}`);
  t.note(`output after JSON run: ${output.slice(0, 600)}`);
  t.assert(/Generated 3 mock row\(s\) \(seed 99\)/.test(meta), `meta reports Generated 3 rows seed 99: ${meta}`);
  t.assert(Array.isArray(parsed) && parsed.length === 3, `JSON output has exactly 3 rows (custom count): ${parsed?.length}`);
  t.assert(JSON.stringify(parsed) === JSON.stringify(expected), `JSON rows exactly match seeded LCG expected for seed 99 count 3`);
  if (parsed) {
    t.assert(parsed.map((r) => r.id).join(',') === '1,2,3', `ids are 1,2,3: ${parsed.map((r) => r.id)}`);
    t.assert(parsed.every((r) => /^[a-z]+\.[a-z]+@/.test(r.email) && r.email.split('@')[0] === r.name.toLowerCase().replace(' ', '.')), 'each email derived from its name');
    t.assert(parsed.every((r) => r.amount >= 10 && r.amount <= 1000 && /^2026-\d{2}-\d{2}$/.test(r.created_at) && ['true','false'].includes(r.active)), 'amount/date/active fields sane');
  }

  // --- Second format: same custom settings as CSV + download ---
  await t.fill('format', 'csv');
  await t.page.waitForTimeout(300);
  await t.clickButton('Mock Data Generator');

  let csvOut = '';
  const deadline2 = Date.now() + 20000;
  while (Date.now() < deadline2) {
    csvOut = (await t.page.locator('[data-wb-output]').textContent().catch(() => '')) || '';
    if (csvOut.includes('id,name,email,city,amount,active,created_at') && csvOut.trim().split('\n').length >= 4) break;
    await t.page.waitForTimeout(400);
  }
  t.note(`csv output: ${csvOut.slice(0, 600)}`);
  const csvLines = csvOut.trim().split('\n').filter(Boolean);
  const expectedCsvLines = ['id,name,email,city,amount,active,created_at',
    ...expected.map((r) => [r.id, r.name, r.email, r.city, r.amount, r.active, r.created_at].join(','))];
  t.assert(csvLines[0] === expectedCsvLines[0], `CSV header correct: ${csvLines[0]}`);
  t.assert(csvLines.length === 4, `CSV has header +exactly 3 data lines: ${csvLines.length}`);
  t.assert(csvLines.join('\n') === expectedCsvLines.join('\n'), 'CSV rows exactly match expected seed-99 rows');

  const clicked = await t.clickDownloadLink(/Download mock-data\.csv/i);
  t.assert(clicked, 'Download mock-data.csv link clicked');
  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length > 0 && saved.every((d) => d.bytes > 0), `download(s) non-empty: ${JSON.stringify(saved)}`);
  t.assert(saved.some((d) => d.name === 'mock-data.csv'), `download named mock-data.csv: ${saved.map((d) => d.name)}`);

  const dlPath = path.join(process.cwd(), '.scratch', 'downloads', 'mock-data-generator', 'mock-data.csv');
  let dlText = '';
  try { dlText = fs.readFileSync(dlPath, 'utf8'); } catch (e) { t.note(`read download failed: ${e.message}`); }
  t.assert(dlText.trim() === expectedCsvLines.join('\n'), `downloaded CSV content exactly matches expected 3 seed-99 rows (bytes ${dlText.length})`);

  const err = await t.errorText();
  t.assert(!err, `no tool error shown: ${err}`);
}
