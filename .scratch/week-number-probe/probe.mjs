// Probe for the week-number landing guide.
// Ports VERBATIM the processor branch in src/tools/suite/calc-suite.ts
// (slug === 'week-number', lines 778-790 at time of writing), then
// cross-checks every case against an INDEPENDENT second implementation
// built from the ISO Thursday rule written out from scratch.
// Writes tests/fixtures/examples/week-number/cases.json.
//
// Verbatim lines ported:
//   const raw = String(values.date || new Date().toISOString().slice(0, 10));
//   const d = new Date(raw);
//   if (Number.isNaN(d.getTime())) throw new Error('Enter a valid date.');
//   const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
//   const dayNum = target.getUTCDay() || 7;
//   target.setUTCDate(target.getUTCDate() + 4 - dayNum);
//   const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
//   const week = Math.ceil(((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
//   const startOfYear = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
//   const dayOfYear = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - startOfYear.getTime()) / 86400000) + 1;
//   return { meta: `ISO Week ${week} · Day ${dayOfYear} of ${d.getUTCFullYear()}`,
//     rows: [['ISO Week', String(week)], ['Day of Year', String(dayOfYear)],
//            ['Weekday', d.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })]] };
//
// Only deviation: the empty-value fallback `new Date().toISOString().slice(0, 10)`
// is parameterised as `frozenToday` so the empty case is deterministic.
// The Playwright spec freezes its clock to the same instant
// (2026-05-20T12:00:00Z) for the live empty replay. When frozenToday is
// null the expression is evaluated exactly as coded.

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const DAY_MS = 86400000;
const FROZEN_TODAY = '2026-05-20';

function processorWeekNumber(values, frozenToday = null) {
  const raw = String(values.date || (frozenToday ?? new Date().toISOString().slice(0, 10)));
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) throw new Error('Enter a valid date.');
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((target.getTime() - yearStart.getTime()) / DAY_MS + 1) / 7);
  const startOfYear = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const dayOfYear = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - startOfYear.getTime()) / DAY_MS) + 1;
  return {
    meta: `ISO Week ${week} · Day ${dayOfYear} of ${d.getUTCFullYear()}`,
    rows: [['ISO Week', String(week)], ['Day of Year', String(dayOfYear)], ['Weekday', d.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })]],
  };
}

// Independent implementation, from first principles (no processor code):
// - Parse YYYY-MM-DD by hand, build the date at UTC midnight.
// - ISO weekday: Monday = 1 ... Sunday = 7 (JS getUTCDay: Sunday = 0).
// - The Thursday of this date's Monday-Sunday week is date + (4 - isoWeekday) days.
// - The ISO week-year is the calendar year of that Thursday.
// - Week number = 1 + whole weeks from Jan 1 of the ISO week-year to that Thursday.
// - Day of year = days from Jan 1 of the calendar year + 1.
// - Weekday name from a fixed English list indexed by getUTCDay (no locale API).
function independentIso(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  assert.ok(m, `bad date string ${dateStr}`);
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const dateMs = Date.UTC(year, month - 1, day);
  const utcDow = new Date(dateMs).getUTCDay(); // 0 Sun .. 6 Sat
  const isoWeekday = ((utcDow + 6) % 7) + 1; // Mon 1 .. Sun 7
  const thursdayMs = dateMs + (4 - isoWeekday) * DAY_MS;
  const isoYear = new Date(thursdayMs).getUTCFullYear();
  const week = 1 + Math.floor((thursdayMs - Date.UTC(isoYear, 0, 1)) / (7 * DAY_MS));
  const dayOfYear = Math.floor((dateMs - Date.UTC(year, 0, 1)) / DAY_MS) + 1;
  const weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return {
    week,
    isoYear,
    isoLabel: `${isoYear}-W${String(week).padStart(2, '0')}`,
    dayOfYear,
    weekday: weekdayNames[utcDow],
    isoWeekday,
    calendarYear: year,
  };
}

const RAW_CASES = [
  { name: '2026-01-01 Thursday starts ISO week 1 of 2026', date: '2026-01-01' },
  { name: '2021-01-01 belongs to ISO 2020 week 53', date: '2021-01-01' },
  { name: '2020-12-31 Thursday in ISO week 53', date: '2020-12-31' },
  { name: '2019-12-30 belongs to ISO 2020 week 1', date: '2019-12-30' },
  { name: 'leap day 2024-02-29 is day 60', date: '2024-02-29' },
  { name: '2023-12-31 Sunday in ISO week 52', date: '2023-12-31' },
  { name: 'Monday 2026-06-15 mid-year', date: '2026-06-15' },
  { name: 'empty date uses today (frozen 2026-05-20)', date: '' },
];

const cases = [];
for (const raw of RAW_CASES) {
  const effectiveDate = raw.date || FROZEN_TODAY;
  const expected = processorWeekNumber({ date: raw.date }, FROZEN_TODAY);
  const ind = independentIso(effectiveDate);

  // Cross-check: independent week/day-of-year/weekday must match the port.
  assert.equal(Number(expected.rows[0][1]), ind.week, `${raw.name}: processor week vs independent`);
  assert.equal(Number(expected.rows[1][1]), ind.dayOfYear, `${raw.name}: processor dayOfYear vs independent`);
  assert.equal(expected.rows[2][1], ind.weekday, `${raw.name}: processor weekday vs independent`);
  assert.equal(
    expected.meta,
    `ISO Week ${ind.week} · Day ${ind.dayOfYear} of ${ind.calendarYear}`,
    `${raw.name}: meta`,
  );

  cases.push({
    name: raw.name,
    date: raw.date,
    ...(raw.date === '' ? { frozenToday: FROZEN_TODAY } : {}),
    // Independent ISO week-year / label. NOTE: the processor never prints
    // the ISO week-year (meta uses the CALENDAR year), so for 2021-01-01
    // the tool prints plain week 53 with "Day 1 of 2021" while the true
    // ISO label is 2020-W53. The guide must say so.
    isoWeekYear: ind.isoYear,
    isoLabel: ind.isoLabel,
    expected,
    error: null,
    live: true,
  });
  console.log(`${raw.name}: processor=${JSON.stringify(expected)} independent=${ind.isoLabel} doy=${ind.dayOfYear} ${ind.weekday}`);
}

// Invalid input: processor throws verbatim. A native date input cannot
// easily deliver this string in the browser, so it stays probe-only
// (live: false) and is quoted in the guide's limits section.
assert.throws(
  () => processorWeekNumber({ date: 'not-a-date' }, FROZEN_TODAY),
  (err) => err instanceof Error && err.message === 'Enter a valid date.',
);
console.log("invalid 'not-a-date': throws 'Enter a valid date.' (probe-only, live:false)");

const outPath = fileURLToPath(new URL('../../tests/fixtures/examples/week-number/cases.json', import.meta.url));
await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, JSON.stringify({ cases }, null, 2) + '\n', 'utf8');
console.log(`wrote ${outPath} (${cases.length} cases)`);
