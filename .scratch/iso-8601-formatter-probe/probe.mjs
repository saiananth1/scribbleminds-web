// Verbatim replication of the iso-8601-formatter branch in
// src/tools/suite/calc-suite.ts (lines 792-803), with ONE substitution:
// the processor's two clock reads -- `new Date()` for the empty-input
// fallback (line 793) and `Date.now()` for the Relative row (line 796) --
// are replaced by the fixed instant FROZEN_NOW_MS below. Everything else
// (detection regexes, `new Date(raw)` parse path, toISOString/toUTCString
// outputs, row order, RelativeTimeFormat thresholds) is copied unchanged.
// The Playwright spec installs the same instant via page.clock (with
// shouldAdvanceTime: true, following the date-difference spec), so the
// Relative row is deterministic there; the empty-input case is asserted
// only structurally in the spec because the advancing clock drifts by
// real elapsed milliseconds.
//
// Run: TZ=UTC node .scratch/iso-8601-formatter-probe/probe.mjs
// Re-run under TZ=America/New_York to confirm: every live case (Z suffix,
// numeric offset, date-only, 10/13-digit numerics) is unchanged, while the
// zone-less datetime case shifts by the local offset -- it is included
// probe-only (live: false) for exactly that reason.
// Writes tests/fixtures/examples/iso-8601-formatter/cases.json.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const FROZEN_NOW_ISO = '2026-05-20T09:15:00.000Z';
const FROZEN_NOW_MS = Date.parse(FROZEN_NOW_ISO);

function processor(input) {
  const raw = String(input || new Date(FROZEN_NOW_MS).toISOString()).trim();
  const d = /^\d{10}$/.test(raw) ? new Date(Number(raw) * 1000) : /^\d{13}$/.test(raw) ? new Date(Number(raw)) : new Date(raw);
  if (Number.isNaN(d.getTime())) throw new Error('Enter a valid date string or Unix timestamp.');
  const diffSec = Math.round((d.getTime() - FROZEN_NOW_MS) / 1000);
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  const rel = Math.abs(diffSec) < 60 ? rtf.format(diffSec, 'second')
    : Math.abs(diffSec) < 3600 ? rtf.format(Math.round(diffSec / 60), 'minute')
      : Math.abs(diffSec) < 86400 ? rtf.format(Math.round(diffSec / 3600), 'hour')
        : rtf.format(Math.round(diffSec / 86400), 'day');
  return { meta: d.toISOString(), rows: [['ISO 8601 UTC', d.toISOString()], ['Date only', d.toISOString().slice(0, 10)], ['RFC 2822', d.toUTCString()], ['Relative', rel]] };
}

// Both-interpretations check for the 13-digit milliseconds value, and the
// reverse for the 10-digit seconds value: re-reading each number in the
// other unit lands centuries away, which is what makes the exact-length
// detection in line 794 load-bearing.
function bothInterpretations(input) {
  const n = Number(input);
  const asSeconds = new Date(n * 1000);
  const asMilliseconds = new Date(n);
  const show = (label, date) => {
    let iso;
    try { iso = date.toISOString(); } catch { iso = '(RangeError: outside ISO string range)'; }
    return `${label}: ${iso} (${date.toUTCString()})`;
  };
  return [show('as seconds (n*1000)', asSeconds), show('as milliseconds (n)', asMilliseconds)];
}

const caseDefs = [
  { name: 'ten-digit seconds timestamp 1715779200', input: '1715779200', live: true, note: 'Exactly 10 digits, so line 794 multiplies by 1000. Hand check: 1715779200 - 1704067200 (2024-01-01T00:00:00Z) = 11712000 s = 135 days + 48000 s; 2024 is a leap year, so Jan 1 + 135 days is 15 May 2024, and 48000 s is 13:20:00.' },
  { name: 'thirteen-digit milliseconds timestamp 1715779200000', input: '1715779200000', live: true, note: 'Exactly 13 digits, so line 794 uses the number as milliseconds directly: the same instant as the 10-digit case above.' },
  { name: 'ISO string with Z suffix', input: '2024-02-29T12:34:56Z', live: true, note: 'Explicit UTC designator; deterministic in every timezone.' },
  { name: 'ISO string with +05:30 offset shifts to UTC', input: '2024-02-29T12:34:56+05:30', live: true, note: '12:34:56 at +05:30 is 07:04:56 UTC the same day (29 Feb 2024).' },
  { name: 'date-only leap day 2024-02-29', input: '2024-02-29', live: true, note: 'ES Date.parse treats a date-only string as midnight UTC, so this is deterministic in every timezone.' },
  { name: 'ten-digit seconds with surrounding spaces trimmed', input: ' 1715779200 ', live: true, note: 'Line 793 trims before the line 794 detection regexes run.' },
  { name: 'ten-digit epoch spelling 0000000000', input: '0000000000', live: true, note: 'Ten digits, so the seconds branch runs: 0 * 1000 is the Unix epoch itself. This is the detected spelling of epoch; the bare "0" case below is not.' },
  { name: 'garbage string refused', input: 'not-a-date', live: true, note: null },
  { name: 'whitespace-only input refused', input: '   ', live: true, note: 'A spaces-only string is truthy, so the empty fallback does not fire; after trim it is empty and new Date("") is invalid.' },
  { name: 'empty input falls back to now under the frozen clock', input: '', live: false, note: 'Line 793: String(values.input || new Date().toISOString()). The spec asserts this only structurally (valid ISO shape, today) because its clock advances by real elapsed time.' },
  { name: 'single digit 0 is not epoch-seconds detection', input: '0', live: false, note: 'One digit matches neither regex, so "0" is handed to new Date("0"), whose interpretation is engine-specific. Not replayed live.' },
  { name: 'negative seconds value is not detected', input: '-1715779200', live: false, note: 'The leading minus fails both ^\\d{10}$ and ^\\d{13}$, so the string goes to new Date(raw). Not replayed live.' },
  { name: 'eleven-digit number is not detected', input: '17157792000', live: false, note: '11 digits matches neither regex, so it goes to new Date(raw). Not replayed live.' },
  { name: 'zone-less datetime depends on the local timezone', input: '2024-02-29T12:00:00', live: false, note: 'new Date(raw) reads a datetime with no zone designator as local time, so the UTC output shifts with the reader timezone. Probe-only; the guide names this caveat instead of quoting a value.' },
];

const cases = caseDefs.map((def) => {
  let expected = null;
  let error = null;
  try {
    expected = processor(def.input);
  } catch (err) {
    error = err.message;
  }
  return { name: def.name, input: def.input, expected, error, live: def.live, note: def.note };
});

console.log(`TZ=${process.env.TZ ?? '(system)'} Intl=${Intl.DateTimeFormat().resolvedOptions().timeZone} frozenNow=${FROZEN_NOW_ISO}`);
for (const c of cases) {
  console.log(`\nCASE ${c.name}: input=${JSON.stringify(c.input)} live=${c.live}`);
  console.log(JSON.stringify(c.expected ?? { error: c.error }, null, 2));
  if (c.note) console.log(`note: ${c.note}`);
}
console.log('\nBOTH INTERPRETATIONS 1715779200 (10 digits):');
for (const line of bothInterpretations('1715779200')) console.log(`  ${line}`);
console.log('BOTH INTERPRETATIONS 1715779200000 (13 digits):');
for (const line of bothInterpretations('1715779200000')) console.log(`  ${line}`);

const outDir = dirname(fileURLToPath(new URL('../../tests/fixtures/examples/iso-8601-formatter/cases.json', import.meta.url)));
await mkdir(outDir, { recursive: true });
const outPath = `${outDir}/cases.json`;
await writeFile(outPath, `${JSON.stringify({ frozenNow: FROZEN_NOW_ISO, cases }, null, 2)}\n`, 'utf8');
console.log(`\nwrote ${outPath} (${cases.length} cases)`);
