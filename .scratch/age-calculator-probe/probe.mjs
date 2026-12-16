// Probe replicating src/tools/suite/calc-suite.ts lines 272-288 exactly,
// except `now` is injected (fixed at noon UTC on the stated date) instead of
// `new Date()`. All other operations are character-identical: UTC getters,
// one-step day borrow using days in the month before the reference month,
// month borrow of 12, totalDays floor division by 86_400_000.

function age(birthDate, refIsoNoon) {
  const dob = new Date(`${birthDate}T00:00:00Z`);
  if (Number.isNaN(dob.getTime())) throw new Error('Select a valid birth date.');
  const now = new Date(refIsoNoon);
  let years = now.getUTCFullYear() - dob.getUTCFullYear();
  let months = now.getUTCMonth() - dob.getUTCMonth();
  let days = now.getUTCDate() - dob.getUTCDate();
  if (days < 0) {
    months -= 1;
    days += new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)).getUTCDate();
  }
  if (months < 0) { years -= 1; months += 12; }
  const totalDays = Math.floor((now.getTime() - dob.getTime()) / 86_400_000);
  return {
    meta: `${years} years, ${months} months, ${days} days`,
    exact: `${years}y ${months}m ${days}d`,
    totalDays: totalDays.toLocaleString('en-US'),
    totalWeeks: Math.floor(totalDays / 7).toLocaleString('en-US'),
    raw: { years, months, days, totalDays, totalWeeks: Math.floor(totalDays / 7) },
  };
}

const cases = [
  ['plain-after-birthday', '1990-03-15', '2026-05-20T12:00:00Z'],
  ['month-borrow-birthday-not-reached', '2006-11-15', '2026-03-10T12:00:00Z'],
  ['day-before-birthday', '1990-05-21', '2026-05-20T12:00:00Z'],
  ['leap-feb29-nonleap-mar1', '2000-02-29', '2026-03-01T12:00:00Z'],
  ['leap-feb29-nonleap-feb28', '2000-02-29', '2026-02-28T12:00:00Z'],
  ['leap-feb29-exact-leap-day', '2000-02-29', '2024-02-29T12:00:00Z'],
  ['leap-feb29-day-after-in-leap', '2024-02-29', '2024-03-01T12:00:00Z'],
  ['jan31-short-month-borrow', '2023-01-31', '2023-03-01T12:00:00Z'],
  ['born-today', '2026-05-20', '2026-05-20T12:00:00Z'],
  ['future-dob-tomorrow', '2026-05-21', '2026-05-20T12:00:00Z'],
  ['future-dob-next-year', '2027-05-20', '2026-05-20T12:00:00Z'],
  ['dob-31st-may-ref', '1990-01-31', '2026-05-20T12:00:00Z'],
  ['dob-dec31-ref-jan10', '1990-12-31', '2026-01-10T12:00:00Z'],
];

for (const [name, dob, ref] of cases) {
  const r = age(dob, ref);
  console.log(`${name} | dob=${dob} ref=${ref.slice(0, 10)} | meta="${r.meta}" exact=${r.exact} totalDays=${r.totalDays} totalWeeks=${r.totalWeeks} raw=${JSON.stringify(r.raw)}`);
}

for (const bad of ['', 'not-a-date', '2026-13-40']) {
  try {
    age(bad, '2026-05-20T12:00:00Z');
    console.log(`invalid "${bad}" | no throw`);
  } catch (e) {
    console.log(`invalid "${bad}" | throws "${e.message}"`);
  }
}
