// Plain-JS replication of src/tools/suite/calc-extras.ts duration-calculator
// branch (lines 234-250), including the fmt helper at lines 4.
// Run: TZ=UTC node .scratch/duration-calculator-probe/probe.mjs
// Date.parse is involved, so TZ matters for offset-less inputs and for the
// Start/End rows (toLocaleString). Under TZ=UTC offset-less ISO values parse
// as UTC, matching a browser run in UTC; with explicit offsets/Z the epoch
// instants (and therefore every duration number) are identical in any TZ.
const fmt = (n, decimals = 2) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: decimals }).format(n);

function durationCalculator(startRawIn, endRawIn) {
  const startRaw = String(startRawIn || '').trim();
  const endRaw = String(endRawIn || '').trim();
  const start = Date.parse(startRaw);
  const end = Date.parse(endRaw);
  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    throw new Error('Enter both start and end date/times.');
  }
  const diffMs = Math.abs(end - start);
  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return {
    meta: `${days}d ${hours}h ${minutes}m ${seconds}s (${fmt(totalSeconds / 3600, 2)} hours).`,
    rows: [
      ['Metric', 'Value'],
      ['Start', new Date(start).toLocaleString()],
      ['End', new Date(end).toLocaleString()],
      ['Days', String(days)],
      ['Hours (total)', fmt(totalSeconds / 3600, 2)],
      ['Minutes (total)', String(Math.floor(totalSeconds / 60))],
      ['Seconds (total)', String(totalSeconds)],
    ],
  };
}

const cases = [
  ['multi-day with seconds', '2026-06-10T08:15:00', '2026-06-12T14:45:30'],
  ['inventory-like two days', '2026-01-01T09:00:00', '2026-01-03T17:30:00'],
  ['crossing midnight 45 minutes', '2026-06-10T23:30:00', '2026-06-11T00:15:00'],
  ['reversed fields', '2026-06-12T14:45:30', '2026-06-10T08:15:00'],
  ['same instant twice', '2026-06-10T08:00:00', '2026-06-10T08:00:00'],
  ['milliseconds dropped 0.8s', '2026-06-10T08:00:00.600', '2026-06-10T08:00:01.400'],
  ['milliseconds dropped 1.9s to 1s', '2026-06-10T08:00:00.100', '2026-06-10T08:00:02.000'],
  ['30 seconds decimal hours', '2026-06-10T08:00:00', '2026-06-10T08:00:30'],
  ['one whole non-leap year', '2025-01-01T00:00:00', '2026-01-01T00:00:00'],
  ['date only fields', '2026-06-10', '2026-06-12'],
  ['same instant two offsets', '2026-06-10T08:15:00Z', '2026-06-10T10:15:00+02:00'],
  ['explicit offset DST wall vs elapsed', '2026-03-08T01:00:00-05:00', '2026-03-08T04:00:00-04:00'],
  ['empty end', '2026-06-10T08:15:00', ''],
  ['empty start', '', '2026-06-12T14:45:30'],
  ['invalid text', 'not-a-date', '2026-06-12T14:45:30'],
  ['duration-looking text is refused', '1h 30m', '2:20:00'],
];

for (const [name, start, end] of cases) {
  try {
    const out = durationCalculator(start, end);
    console.log(`\nCASE ${name}\n  start=${JSON.stringify(start)} end=${JSON.stringify(end)}`);
    console.log(`  meta: ${out.meta}`);
    for (const row of out.rows) console.log(`  row: ${row.join(' | ')}`);
  } catch (err) {
    console.log(`\nCASE ${name}\n  start=${JSON.stringify(start)} end=${JSON.stringify(end)}`);
    console.log(`  error: ${err.message}`);
  }
}
console.log(`\nTZ=${process.env.TZ} localeStringSample=${new Date(Date.parse('2026-06-10T08:15:00')).toLocaleString()}`);
