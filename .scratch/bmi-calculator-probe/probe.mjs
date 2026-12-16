// Probe replicating src/tools/suite/calc-suite.ts lines 383-390 exactly,
// plus the num() helper at lines 75-78 and the workbench collection at
// src/tools/workbench-client.ts:97 (empty number field -> null).
// BMI branch:
//   kg = Math.max(1, num('weight', 70))
//   cm = Math.max(50, num('height', 175))
//   m = cm / 100
//   bmi = kg / (m * m)
//   cat = bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Normal range' : bmi < 30 ? 'Overweight' : 'Obese'
//   meta = `BMI ${bmi.toFixed(1)} (${cat})`, rows BMI bmi.toFixed(2), Category cat
// Category is chosen from the UNROUNDED bmi; display rounding is separate.

function bmi(values) {
  const num = (k, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const kg = Math.max(1, num('weight', 70));
  const cm = Math.max(50, num('height', 175));
  const m = cm / 100;
  const raw = kg / (m * m);
  const cat = raw < 18.5 ? 'Underweight' : raw < 25 ? 'Normal range' : raw < 30 ? 'Overweight' : 'Obese';
  return {
    kgUsed: kg, cmUsed: cm, m,
    raw,
    meta: `BMI ${raw.toFixed(1)} (${cat})`,
    bmiRow: raw.toFixed(2),
    cat,
  };
}

// UI-collection modelling: empty field -> null (workbench-client.ts:97)
const ui = (weight, height) => ({
  weight: weight === '' ? null : Number(weight),
  height: height === '' ? null : Number(height),
});

const cases = [
  // name, weight input (string as typed), height input (string as typed)
  ['default', '70', '175'],
  ['known-82-180', '82', '180'],
  ['underweight-55-175', '55', '175'],
  ['normal-68-165', '68', '165'],
  ['obese-110-180', '110', '180'],
  // Exact band edges at 180 cm (m^2 = 3.24): 59.94kg=18.5, 81kg=25, 97.2kg=30
  ['edge-18.5-59.94-180', '59.94', '180'],
  ['edge-25-81-180', '81', '180'],
  ['edge-30-97.2-180', '97.2', '180'],
  // Clean edges at 200 cm (m^2 = 4) for cross-check
  ['edge-18.5-74-200', '74', '200'],
  ['edge-25-100-200', '100', '200'],
  ['edge-30-120-200', '120', '200'],
  // Just below edges (display may round up to the edge, category must not)
  ['below-18.5-59.9-180', '59.9', '180'],
  ['below-25-rounds-to-25.00-80.99-180', '80.99', '180'],
  ['below-30-97.19-180', '97.19', '180'],
  ['below-25-80.9-180', '80.9', '180'],
  // Just above 18.5
  ['above-18.5-60-180', '60', '180'],
  // Clamps / empty / zero / negative (no refusal in code)
  ['empty-weight', '', '175'],
  ['empty-height', '70', ''],
  ['empty-both', '', ''],
  ['zero-weight', '0', '175'],
  ['zero-height', '70', '0'],
  ['negative-weight', '-5', '175'],
  ['negative-height', '70', '-10'],
  ['below-min-weight-0.5', '0.5', '175'],
  ['below-min-height-40', '70', '40'],
  // No maximum in code
  ['huge-500-175', '500', '175'],
];

for (const [name, w, h] of cases) {
  const r = bmi(ui(w, h));
  console.log(
    `${name} | weightIn="${w}" heightIn="${h}" kgUsed=${r.kgUsed} cmUsed=${r.cmUsed} m=${r.m} raw=${r.raw} | meta="${r.meta}" BMIrow=${r.bmiRow} cat=${r.cat}`,
  );
}

// Direct values-object edge: missing keys -> fallback 70/175 (not reachable
// through the workbench, which always supplies both fields, possibly null).
console.log('missing-keys |', JSON.stringify(bmi({})));
console.log('nulls |', JSON.stringify(bmi({ weight: null, height: null })));
console.log('NaN-strings |', JSON.stringify(bmi({ weight: 'abc', height: 'xyz' })));
