// Verbatim replication of the date-difference / working-days branch in
// src/tools/suite/calc-suite.ts (lines 239-261), for fixed string inputs.
// Run: TZ=UTC node .scratch/date-difference-probe/probe.mjs
// Also run under TZ=America/New_York to confirm the explicit Z suffix makes
// results timezone-independent.
function calc(startStr, endStr) {
  const d1 = new Date(`${String(startStr || '')}T00:00:00Z`);
  const d2 = new Date(`${String(endStr || '')}T00:00:00Z`);
  if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime())) return { error: 'Select valid start and end dates.' };
  const [start, end] = d1 <= d2 ? [d1, d2] : [d2, d1];
  const totalDays = Math.round((end.getTime() - start.getTime()) / 86_400_000);
  let weekdays = 0;
  const cursor = new Date(start);
  while (cursor <= end) {
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) weekdays += 1;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return {
    meta: `${totalDays} calendar day(s) · ${weekdays} weekday(s)`,
    rows: [
      ['Metric', 'Value'],
      ['Calendar days', String(totalDays)],
      ['Weeks', `${(totalDays / 7).toFixed(2)} weeks`],
      ['Working days (Mon–Fri, inclusive)', String(weekdays)],
      ['Weekend days', String(totalDays + 1 - weekdays)],
    ],
    sortedStart: start.toISOString().slice(0, 10),
    sortedEnd: end.toISOString().slice(0, 10),
    startDow: start.toUTCString().slice(0, 3),
    endDow: end.toUTCString().slice(0, 3),
  };
}

const cases = [
  ['same day (weekday)', '2026-03-16', '2026-03-16'],
  ['same day (weekend Sat)', '2026-03-14', '2026-03-14'],
  ['adjacent days Fri->Sat', '2026-03-13', '2026-03-14'],
  ['Mon to Mon next fortnight (ledger case)', '2025-01-06', '2025-01-20'],
  ['reversed Mon/Mon', '2025-01-20', '2025-01-06'],
  ['leap Feb 28->Mar 1 2024', '2024-02-28', '2024-03-01'],
  ['non-leap Feb 28->Mar 1 2023', '2023-02-28', '2023-03-01'],
  ['leap year span 2024', '2024-01-01', '2025-01-01'],
  ['non-leap year span 2023', '2023-01-01', '2024-01-01'],
  ['DST spring US 2026-03-07->2026-03-09', '2026-03-07', '2026-03-09'],
  ['DST fall US 2026-10-31->2026-11-02', '2026-10-31', '2026-11-02'],
  ['one week Mon->Mon', '2026-03-02', '2026-03-09'],
  ['empty start', '', '2026-03-09'],
  ['empty end', '2026-03-02', ''],
  ['both empty', '', ''],
  ['seven-day Fri->Fri', '2026-03-13', '2026-03-20'],
  ['month boundary Jan31->Feb28 2026', '2026-01-31', '2026-02-28'],
  ['long span 2020-01-01->2026-01-01', '2020-01-01', '2026-01-01'],
];

console.log(`TZ=${process.env.TZ ?? '(system)'} Intl=${Intl.DateTimeFormat().resolvedOptions().timeZone}`);
for (const [label, a, b] of cases) {
  const r = calc(a, b);
  console.log(`\nCASE ${label}: start=${JSON.stringify(a)} end=${JSON.stringify(b)}`);
  console.log(JSON.stringify(r, null, 2));
}
