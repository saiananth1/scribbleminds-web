// Probe replicating src/tools/suite/calc-extras.ts lines 359-380 exactly,
// plus fmt() at line 4, the num() helper at lines 167-170, and the workbench
// collection at src/tools/workbench-client.ts:97 (empty number field -> null).
// calorie-calculator branch:
//   age       = Math.max(1, num('age', 30))
//   weightKg  = Math.max(1, num('weight', 70))
//   heightCm  = Math.max(1, num('height', 175))
//   sex       = String(values.sex || 'male')
//   activity  = Math.max(1, Math.min(1.9, num('activity', 1.375)))
//   bmr       = sex === 'female'
//     ? 10 * weightKg + 6.25 * heightCm - 5 * age - 161
//     : 10 * weightKg + 6.25 * heightCm - 5 * age + 5
//   tdee      = bmr * activity
//   meta      = `BMR ${fmt(bmr, 0)} kcal · maintenance ≈ ${fmt(tdee, 0)} kcal/day.`
//   rows      = BMR (Mifflin-St Jeor), TDEE (maintenance), Cutting (−500),
//               Bulking (+300), Protein viewed as 30% of TDEE  (tdee*0.3/4 g)
// All display values use fmt(n, 0) = Intl en-US, maximumFractionDigits 0.
// Equivalence: this is a line-for-line port; the only modelled layer is the
// UI collection (typed string -> Number, empty -> null), per workbench-client.ts:97.

const fmt = (n, decimals = 2) => new Intl.NumberFormat('en-US', { maximumFractionDigits: decimals }).format(n);

function calorie(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const age = Math.max(1, num('age', 30));
  const weightKg = Math.max(1, num('weight', 70));
  const heightCm = Math.max(1, num('height', 175));
  const sex = String(values.sex || 'male');
  const activity = Math.max(1, Math.min(1.9, num('activity', 1.375)));
  const bmr = sex === 'female'
    ? 10 * weightKg + 6.25 * heightCm - 5 * age - 161
    : 10 * weightKg + 6.25 * heightCm - 5 * age + 5;
  const tdee = bmr * activity;
  return {
    ageUsed: age, weightUsed: weightKg, heightUsed: heightCm, sexUsed: sex, activityUsed: activity,
    bmrRaw: bmr, tdeeRaw: tdee,
    meta: `BMR ${fmt(bmr, 0)} kcal · maintenance ≈ ${fmt(tdee, 0)} kcal/day.`,
    rows: [
      ['BMR (Mifflin-St Jeor)', fmt(bmr, 0)],
      ['TDEE (maintenance)', fmt(tdee, 0)],
      ['Cutting (−500)', fmt(tdee - 500, 0)],
      ['Bulking (+300)', fmt(tdee + 300, 0)],
      ['Protein viewed as 30% of TDEE', `${fmt((tdee * 0.3) / 4, 0)} g`],
    ],
  };
}

// UI-collection modelling: empty field -> null (workbench-client.ts:97)
const ui = (age, sex, weight, height, activity) => ({
  age: age === '' ? null : Number(age),
  sex,
  weight: weight === '' ? null : Number(weight),
  height: height === '' ? null : Number(height),
  activity: activity === '' ? null : Number(activity),
});

// name, age, sex, weight, height, activity (strings as typed; sex as select value)
const cases = [
  ['default-male-30-70-175-1.375', '30', 'male', '70', '175', '1.375'],
  ['female-same-30-70-175-1.375', '30', 'female', '70', '175', '1.375'],
  ['female-34-68-165-1.375', '34', 'female', '68', '165', '1.375'],
  ['male-41-90-180-1.2', '41', 'male', '90', '180', '1.2'],
  ['male-30-80-180-1.55', '30', 'male', '80', '180', '1.55'],
  ['female-30-60-165-1.9', '30', 'female', '60', '165', '1.9'],
  ['male-30-70-175-1.725', '30', 'male', '70', '175', '1.725'],
  // Activity clamps: below 1 -> 1, above 1.9 -> 1.9 (no error text in code)
  ['activity-below-min-0.5', '30', 'male', '70', '175', '0.5'],
  ['activity-above-max-3', '30', 'male', '70', '175', '3'],
  ['activity-empty', '30', 'male', '70', '175', ''],
  // Blank / zero numerics clamp to 1 (activity blank -> 1); sex select keeps its value
  ['all-numeric-blank-male', '', 'male', '', '', ''],
  ['all-numeric-blank-female', '', 'female', '', '', ''],
  ['age-zero', '0', 'female', '60', '165', '1.375'],
  ['negative-age-weight', '-5', 'male', '-5', '175', '1.375'],
];

for (const [name, age, sex, weight, height, activity] of cases) {
  const r = calorie(ui(age, sex, weight, height, activity));
  console.log(`${name} | ageIn="${age}" sex="${sex}" weightIn="${weight}" heightIn="${height}" activityIn="${activity}"`);
  console.log(`  used: age=${r.ageUsed} weight=${r.weightUsed} height=${r.heightUsed} sex=${r.sexUsed} activity=${r.activityUsed} bmrRaw=${r.bmrRaw} tdeeRaw=${r.tdeeRaw}`);
  console.log(`  meta="${r.meta}"`);
  for (const row of r.rows) console.log(`  row: ${row[0]} = ${row[1]}`);
}

// Direct values-object edges (not reachable through the workbench selects/inputs):
console.log('missing-keys |', JSON.stringify(calorie({})));
console.log('sex-other-treated-male |', JSON.stringify(calorie({ age: 30, sex: 'other', weight: 70, height: 175, activity: 1.375 }).rows[0]));
console.log('activity-NaN-string |', JSON.stringify(calorie({ age: 30, sex: 'male', weight: 70, height: 175, activity: 'abc' })));
