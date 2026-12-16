// Probe for mock-data-generator: VERBATIM port of the processor in
// src/tools/suite/data-extras.ts:
//   toCsv (lines 39-46), FIRST/LAST/CITIES/DOMAINS (60-63),
//   seededRandom (65-71), mockRows (73-92),
//   and the mock-data-generator / mock-csv branch (130-151).
// Registry (src/tools/suite/registry.ts:3906, FIELD_LABELS_JELLY :69,:72):
//   count number initial 10 label "Count"; seed number initial 42 label
//   "Seed"; format select initial "json" values
//   ["json","csv","sql","typescript"] label "Format".
// The sibling slug mock-csv (registry.ts:3921) shares this branch and is
// forced to format "csv" at data-extras.ts:134; its row schema is the
// same mockRows output verified here.
//
// Hand-trace of the LCG for seed 42 (data-extras.ts:65-70):
//   state0 = 42; each draw state = (state*1664525 + 1013904223) >>> 0,
//   value = state / 2^32. First 16 draws (state, value):
//     1: 1083814273 0.2523451748    9: 3753001289 0.8738137058
//     2:  378494188 0.0881250454   10: 4271921684 0.9946342753
//     3: 2479403867 0.5772811982   11: 3664477795 0.8532027237
//     4:  955863294 0.2225542660   12: 2146095206 0.4996767282
//     5: 1613448261 0.3756601971   13: 2757373069 0.6420009464
//     6:  110225632 0.0256639048   14: 3699926152 0.8614561874
//     7: 1921058495 0.4472812859   15: 2561818183 0.5964697765
//     8:  508781842 0.1184600038   16:  389768954 0.0907501564
//   mockRows draws 8 values per row in this order (lines 76-88):
//   first, last, amount, day, email-domain, city, active, month.
//   Row 1: floor(.252345*20)=5 -> Frank; floor(.088125*16)=1 -> Johnson;
//     amount round((10+.577281*990)*100)/100 = 581.51;
//     day 1+floor(.222554*28)=7; domain floor(.375660*4)=1 -> mail.org;
//     city floor(.025664*10)=0 -> New York; .447281 > .35 -> "true";
//     month 1+floor(.118460*12)=2 -> created_at 2026-02-07.
//   Row 2: floor(.873814*20)=17 -> Rosa; floor(.994634*16)=15 -> Moreau;
//     amount round((10+.853203*990)*100)/100 = 854.67;
//     day 1+floor(.499677*28)=14; domain floor(.642001*4)=2 -> corp.net;
//     city floor(.861456*10)=8 -> Seoul; .596470 > .35 -> "true";
//     month 1+floor(.090750*12)=2 -> created_at 2026-02-14.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

function toCsv(rows, delimiter = ',') {
  return rows
    .map((row) => row.map((val) => {
      const s = String(val ?? '');
      return s.includes(delimiter) || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(delimiter))
    .join('\n');
}

const FIRST = ['Alice', 'Bob', 'Carol', 'David', 'Emma', 'Frank', 'Grace', 'Hugo', 'Ivy', 'Jonah', 'Kira', 'Liam', 'Maya', 'Noah', 'Olivia', 'Peter', 'Quinn', 'Rosa', 'Sam', 'Tara'];
const LAST = ['Smith', 'Johnson', 'Garcia', 'Kim', 'Novak', 'Patel', 'Haddad', 'Muller', 'Rossi', 'Dubois', 'Nagy', 'Singh', 'Costa', 'Larsen', 'Ivanov', 'Moreau'];
const CITIES = ['New York', 'Tokyo', 'Berlin', 'Toronto', 'Sydney', 'Lisbon', 'Oslo', 'Nairobi', 'Seoul', 'Austin'];
const DOMAINS = ['example.com', 'mail.org', 'corp.net', 'team.io'];

function seededRandom(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function mockRows(count, rand) {
  const rows = [];
  for (let i = 0; i < count; i += 1) {
    const first = FIRST[Math.floor(rand() * FIRST.length)];
    const last = LAST[Math.floor(rand() * LAST.length)];
    const name = `${first} ${last}`;
    const amount = Math.round((10 + rand() * 990) * 100) / 100;
    const day = 1 + Math.floor(rand() * 28);
    rows.push({
      id: i + 1,
      name,
      email: `${first.toLowerCase()}.${last.toLowerCase()}@${DOMAINS[Math.floor(rand() * DOMAINS.length)]}`,
      city: CITIES[Math.floor(rand() * CITIES.length)],
      amount,
      active: rand() > 0.35 ? 'true' : 'false',
      created_at: `2026-${String(1 + Math.floor(rand() * 12)).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    });
  }
  return rows;
}

// Blob downloads are recorded as {filename, type} (the blob's MIME type);
// text/format/meta are returned exactly as the branch returns them.
function generate(values, slug = 'mock-data-generator') {
  const count = Math.max(1, Math.min(500, Math.round(Number(values.count) || 10)));
  const seed = Math.round(Number(values.seed) || 42);
  const rows = mockRows(count, seededRandom(seed));
  const format = slug === 'mock-csv' ? 'csv' : String(values.format || 'json');
  if (format === 'csv') {
    const headers = Object.keys(rows[0]);
    const text = toCsv([headers, ...rows.map((r) => headers.map((h) => String(r[h])))]);
    return { meta: `Generated ${count} mock row(s) (seed ${seed}).`, text, format: null, downloads: [{ filename: 'mock-data.csv', type: 'text/csv' }], count, seed, rows };
  }
  if (format === 'sql') {
    const headers = Object.keys(rows[0]);
    const text = rows.map((r) => `INSERT INTO users (${headers.join(', ')}) VALUES (${headers.map((h) => (typeof r[h] === 'number' ? String(r[h]) : `'${String(r[h]).replace(/'/g, "''")}'`)).join(', ')});`).join('\n');
    return { meta: `Generated ${count} mock INSERT(s).`, text, format: 'code', downloads: [], count, seed, rows };
  }
  if (format === 'typescript') {
    const text = `export interface User { ${Object.keys(rows[0]).map((h) => `${h}: ${typeof rows[0][h] === 'number' ? 'number' : 'string'}`).join('; ')} }\n\nexport const users: User[] = ${JSON.stringify(rows, null, 2)};`;
    return { meta: `Generated ${count} typed mock row(s).`, text, format: 'code', downloads: [], count, seed, rows };
  }
  const text = JSON.stringify(rows, null, 2);
  return { meta: `Generated ${count} mock row(s) (seed ${seed}).`, text, format: 'json', downloads: [{ filename: 'mock-data.json', type: 'application/json' }], count, seed, rows };
}

// ---- Cases -------------------------------------------------------------

const cases = [];
function run(name, values, { live = true, slug = 'mock-data-generator', keepExpected = true } = {}) {
  const r = generate(values, slug);
  const entry = {
    name,
    live,
    input: { count: values.count ?? null, seed: values.seed ?? null, format: values.format ?? null },
    expected: keepExpected ? r.text : null,
    meta: r.meta,
    format: r.format,
    download: r.downloads[0] ?? null,
    rowCount: r.rows.length,
  };
  cases.push(entry);
  console.log(`\n=== ${name} ===`);
  console.log('meta:', JSON.stringify(r.meta), 'format:', JSON.stringify(r.format), 'download:', JSON.stringify(entry.download), 'rows:', r.rows.length);
  console.log('text:', JSON.stringify(r.text));
  return r;
}

const json2 = run('count=2 seed=42 json', { count: 2, seed: 42, format: 'json' });
run('count=2 seed=42 csv', { count: 2, seed: 42, format: 'csv' });
run('count=2 seed=42 sql', { count: 2, seed: 42, format: 'sql' });
run('count=2 seed=42 typescript', { count: 2, seed: 42, format: 'typescript' });
run('count=2 seed=42 mock-csv sibling forces csv', { count: 2, seed: 42, format: 'json' }, { live: false, slug: 'mock-csv' });
run('unknown format falls back to json', { count: 2, seed: 42, format: 'yaml' }, { live: false });
run('missing format falls back to json', { count: 2, seed: 42 }, { live: false });
// Clamp / seed handling (processor-level; the 500-row text is not stored).
run('count 0 falls back to 10', { count: 0, seed: 42, format: 'json' }, { live: false, keepExpected: false });
run('count empty falls back to 10', { count: null, seed: 42, format: 'json' }, { live: false, keepExpected: false });
run('count -5 clamps to 1', { count: -5, seed: 42, format: 'json' }, { live: false });
run('count 2.6 rounds to 3', { count: 2.6, seed: 42, format: 'json' }, { live: false });
run('count 9999 clamps to 500', { count: 9999, seed: 42, format: 'csv' }, { live: false, keepExpected: false });
run('seed 0 falls back to 42', { count: 2, seed: 0, format: 'json' }, { live: false });
run('seed empty falls back to 42', { count: 2, seed: null, format: 'json' }, { live: false });
run('seed 42.6 rounds to 43', { count: 1, seed: 42.6, format: 'json' }, { live: false });

// ---- Fixtures + assertions ---------------------------------------------

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..');
const fxDir = path.join(repo, 'tests', 'fixtures', 'examples', 'mock-data-generator');
mkdirSync(fxDir, { recursive: true });
writeFileSync(
  path.join(fxDir, 'cases.json'),
  JSON.stringify({
    source: 'src/tools/suite/data-extras.ts toCsv (39-46) + FIRST/LAST/CITIES/DOMAINS (60-63) + seededRandom (65-71) + mockRows (73-92) + mock-data-generator branch (130-151), replicated in .scratch/mock-data-generator-probe/probe.mjs',
    cases,
  }, null, 2) + '\n',
);

const byName = Object.fromEntries(cases.map((c) => [c.name, c]));
const assert = (cond, msg) => { if (!cond) { console.error('ASSERT FAILED:', msg); process.exitCode = 1; } else console.log('ok -', msg); };

const expectedRows = [
  { id: 1, name: 'Frank Johnson', email: 'frank.johnson@mail.org', city: 'New York', amount: 581.51, active: 'true', created_at: '2026-02-07' },
  { id: 2, name: 'Rosa Moreau', email: 'rosa.moreau@corp.net', city: 'Seoul', amount: 854.67, active: 'true', created_at: '2026-02-14' },
];
assert(JSON.stringify(json2.rows) === JSON.stringify(expectedRows), 'hand-traced rows match mockRows output for count=2 seed=42');
assert(byName['count=2 seed=42 json'].expected === JSON.stringify(expectedRows, null, 2), 'json is the 2-space pretty array');
assert(byName['count=2 seed=42 csv'].expected === 'id,name,email,city,amount,active,created_at\n1,Frank Johnson,frank.johnson@mail.org,New York,581.51,true,2026-02-07\n2,Rosa Moreau,rosa.moreau@corp.net,Seoul,854.67,true,2026-02-14', 'csv header + LF rows, no quoting needed, no trailing LF');
assert(byName['count=2 seed=42 csv'].meta === 'Generated 2 mock row(s) (seed 42).', 'csv meta carries seed');
assert(byName['count=2 seed=42 csv'].download.filename === 'mock-data.csv' && byName['count=2 seed=42 csv'].download.type === 'text/csv', 'csv download mock-data.csv text/csv');
assert(byName['count=2 seed=42 sql'].expected.startsWith("INSERT INTO users (id, name, email, city, amount, active, created_at) VALUES (1, 'Frank Johnson'"), 'sql INSERT INTO users hardcoded, numbers bare, strings quoted');
assert(byName['count=2 seed=42 sql'].expected.endsWith(");") && !byName['count=2 seed=42 sql'].expected.endsWith('\n'), 'sql one INSERT per row, LF-joined, no trailing LF');
assert(byName['count=2 seed=42 sql'].meta === 'Generated 2 mock INSERT(s).', 'sql meta has no seed');
assert(byName['count=2 seed=42 sql'].download === null, 'sql returns no download');
assert(byName['count=2 seed=42 typescript'].expected.startsWith('export interface User { id: number; name: string; email: string; city: string; amount: number; active: string; created_at: string }\n\nexport const users: User[] = '), 'typescript interface User + export const users');
assert(byName['count=2 seed=42 typescript'].expected.endsWith(';') && !byName['count=2 seed=42 typescript'].expected.endsWith('\n'), 'typescript ends with semicolon after JSON array');
assert(byName['count=2 seed=42 typescript'].meta === 'Generated 2 typed mock row(s).', 'typescript meta');
assert(byName['count=2 seed=42 typescript'].download === null, 'typescript returns no download');
assert(byName['count=2 seed=42 json'].download.filename === 'mock-data.json' && byName['count=2 seed=42 json'].download.type === 'application/json', 'json download mock-data.json application/json');
assert(byName['count=2 seed=42 mock-csv sibling forces csv'].expected === byName['count=2 seed=42 csv'].expected, 'mock-csv sibling shares schema and forces csv even when format=json is passed');
assert(byName['unknown format falls back to json'].expected === byName['count=2 seed=42 json'].expected, 'unknown format falls through to json');
assert(byName['missing format falls back to json'].expected === byName['count=2 seed=42 json'].expected, 'missing format falls back to json');
assert(generate({ count: 2, seed: 42, format: 'json' }).text === generate({ count: 2, seed: 42, format: 'json' }).text, 'determinism: same count+seed+format repeats byte-identical');
assert(generate({ count: 2, seed: 43, format: 'json' }).text !== byName['count=2 seed=42 json'].expected, 'seed 43 differs from seed 42');
assert(byName['count 0 falls back to 10'].rowCount === 10 && byName['count 0 falls back to 10'].meta === 'Generated 10 mock row(s) (seed 42).', 'count 0 -> Number||10 -> 10 rows');
assert(byName['count empty falls back to 10'].rowCount === 10, 'count null (empty field) -> 10 rows');
assert(byName['count -5 clamps to 1'].rowCount === 1 && byName['count -5 clamps to 1'].meta === 'Generated 1 mock row(s) (seed 42).', 'count -5 clamps to 1');
assert(byName['count 2.6 rounds to 3'].rowCount === 3, 'count 2.6 rounds to 3');
assert(byName['count 9999 clamps to 500'].rowCount === 500 && byName['count 9999 clamps to 500'].meta === 'Generated 500 mock row(s) (seed 42).', 'count 9999 clamps to 500');
assert(byName['seed 0 falls back to 42'].expected === byName['count=2 seed=42 json'].expected && byName['seed 0 falls back to 42'].meta.includes('(seed 42)'), 'seed 0 -> Number||42 -> seed 42 rows and meta');
assert(byName['seed empty falls back to 42'].expected === byName['count=2 seed=42 json'].expected, 'seed null -> seed 42 rows');
assert(byName['seed 42.6 rounds to 43'].meta === 'Generated 1 mock row(s) (seed 43).', 'seed 42.6 rounds to 43 in meta');
console.log('fixtures written to', fxDir);
