// Plain-JS replication of the add-days processor in
// src/tools/suite/calc-suite.ts (slug === 'add-days' branch) and the
// number coercion in src/tools/workbench-client.ts collectValues().
// Equivalence target: the verbatim branch below.

function num(values, k, fallback = 0) {
  const v = Number(values[k]);
  return Number.isFinite(v) ? v : fallback;
}

// Verbatim processor logic (values.start is the date input string,
// values.days is already coerced by collectValues: number input,
// '' -> null -> Number(null) === 0).
function addDays(values) {
  const base = new Date(`${String(values.start || '')}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) throw new Error('Select a valid start date.');
  const days = Math.trunc(num(values, 'days', 30));
  base.setUTCDate(base.getUTCDate() + days);
  const iso = base.toISOString().slice(0, 10);
  return { meta: iso, text: `${iso} (${base.toUTCString().slice(0, 16)})` };
}

const cases = [
  // [label, start, days]
  ['within month +10', '2026-01-15', 10],
  ['month rollover +30 (default)', '2026-01-15', 30],
  ['month rollover explicit 30', '2026-01-15', 30],
  ['year rollover +30', '2026-12-20', 30],
  ['leap Feb29 landing +1 from Feb28 2024', '2024-02-28', 1],
  ['leap Feb29 exit +1', '2024-02-29', 1],
  ['leap crossing +15 from 2024-02-20', '2024-02-20', 15],
  ['non-leap Feb28 +1 (2026)', '2026-02-28', 1],
  ['non-leap Feb28 +1 (1900, century non-leap)', '1900-02-28', 1],
  ['century leap Feb28 +1 (2000)', '2000-02-28', 1],
  ['century non-leap Feb28 +1 (2100)', '2100-02-28', 1],
  ['negative back over month -10 from 2026-03-01', '2026-03-01', -10],
  ['negative back over year -1 from 2027-01-01', '2027-01-01', -1],
  ['negative back into leap Feb -1 from 2024-03-01', '2024-03-01', -1],
  ['zero days', '2026-05-20', 0],
  ['empty days field (null -> 0)', '2026-05-20', null],
  ['fractional truncates +10.9', '2026-01-15', 10.9],
  ['fractional truncates -10.9', '2026-03-01', -10.9],
  ['+365 across non-leap year', '2026-01-01', 365],
  ['+366 across leap year start', '2024-01-01', 366],
  ['weekend landing Fri+1', '2026-05-15', 1],
  ['large +3650 (10 years)', '2026-01-15', 3650],
  ['large negative -3650', '2026-01-15', -3650],
];

for (const [label, start, days] of cases) {
  try {
    const r = addDays({ start, days });
    console.log(`${label}: start=${start} days=${days} -> meta=${r.meta} text=${r.text}`);
  } catch (e) {
    console.log(`${label}: start=${start} days=${days} -> ERROR ${e.constructor.name}: ${e.message}`);
  }
}

// Error / edge probes
for (const [label, values] of [
  ['empty start', { start: '', days: 30 }],
  ['missing start', { days: 30 }],
  ['garbage start', { start: 'not-a-date', days: 30 }],
  ['impossible 2026-02-30', { start: '2026-02-30', days: 1 }],
  ['impossible 2026-13-01', { start: '2026-13-01', days: 1 }],
  ['days NaN string', { start: '2026-01-15', days: 'abc' }],
  ['days undefined', { start: '2026-01-15', days: undefined }],
  ['huge +100000000', { start: '2026-01-15', days: 100000000 }],
  ['huge +1000000000', { start: '2026-01-15', days: 1000000000 }],
]) {
  try {
    const r = addDays(values);
    console.log(`${label}: -> meta=${r.meta} text=${r.text}`);
  } catch (e) {
    console.log(`${label}: -> ERROR ${e.constructor.name}: ${e.message}`);
  }
}

// Weekday sanity for chosen landing examples
for (const d of ['2026-01-15', '2026-02-14', '2026-12-20', '2027-01-19', '2024-02-20', '2024-03-06', '2026-03-01', '2026-02-19', '2026-05-15', '2026-05-16']) {
  const dt = new Date(`${d}T00:00:00Z`);
  console.log(`weekday ${d} = ${dt.toUTCString().slice(0, 16)} (getUTCDay=${dt.getUTCDay()})`);
}
