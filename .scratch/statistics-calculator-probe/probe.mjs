// Probe replicating src/tools/suite/data-suite.ts lines 411-436
// (statistics-calculator branch) character-for-character; only the slug
// dispatch is dropped. Registry entry src/tools/suite/registry.ts
// lines 719-730: title 'Dataset Statistics Calculator', action
// 'Calculate Stats', single textarea field id 'input' labelled
// 'Numbers (comma, space, or newline separated)'.
// Equivalence is by construction: parsing, sorting, median, population
// variance (divisor = count), nearest-rank P95 and the toFixed(4)
// trailing-zero strip below are copied verbatim from the processor.

function statsCalc(input) {
  const nums = (input.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number).filter(Number.isFinite);
  if (!nums.length) throw new Error('Enter numbers separated by commas, spaces, or newlines.');
  const sorted = [...nums].sort((a, b) => a - b);
  const count = nums.length;
  const sum = nums.reduce((a, b) => a + b, 0);
  const mean = sum / count;
  const mid = Math.floor(count / 2);
  const median = count % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  const variance = nums.reduce((acc, x) => acc + (x - mean) ** 2, 0) / count;
  const stdDev = Math.sqrt(variance);
  const p95 = sorted[Math.min(count - 1, Math.max(0, Math.ceil(0.95 * count) - 1))];
  return {
    meta: `Analyzed ${count} numeric value(s).`,
    rows: [
      ['Statistic', 'Value'],
      ['Count', String(count)],
      ['Sum', sum.toFixed(4).replace(/\.?0+$/, '')],
      ['Mean (Average)', mean.toFixed(4).replace(/\.?0+$/, '')],
      ['Median', median.toFixed(4).replace(/\.?0+$/, '')],
      ['Min / Max', `${sorted[0]} / ${sorted[count - 1]}`],
      ['Std. Deviation (pop)', stdDev.toFixed(4).replace(/\.?0+$/, '')],
      ['95th Percentile (P95)', String(p95)],
    ],
  };
}

const cases = [
  ['even count sample 12,18,25,31,42,48,55,63', '12, 18, 25, 31, 42, 48, 55, 63'],
  ['odd count unsorted with duplicate 3,1,4,1,5', '3, 1, 4, 1, 5'],
  ['repeated values 2,4,4,4,5,5,7,9 (external mode would be 4; no mode row here)', '2, 4, 4, 4, 5, 5, 7, 9'],
  ['single value 42', '42'],
  ['two values 10,20', '10, 20'],
  ['negatives and zero -5,0,5,10', '-5, 0, 5, 10'],
  ['negative decimals -2.5,3.5,-1', '-2.5, 3.5, -1'],
  ['decimal trailing zeros 2.50,3.25', '2.50, 3.25'],
  ['skipped tokens in mixed text', 'scores: 12, abc, 18; 25 xyz\n31'],
  ['thousands comma trap 1,000', '1,000'],
  ['leading dot and exponent traps .5, 1e3', '.5, 1e3'],
  ['identical values 7,7,7', '7, 7, 7'],
  ['repeating mean 1,2,2', '1, 2, 2'],
  ['tiny decimals round to zero display 0.00001,0.00002', '0.00001, 0.00002'],
  ['twenty values 1..20 (P95 nearest-rank)', '1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20'],
  ['nineteen values 1..19 (P95 equals max)', '1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19'],
  ['shuffled same set 63,12,48,55,18,42,31,25', '63, 12, 48, 55, 18, 42, 31, 25'],
  ['clean integers 100,200,300', '100, 200, 300'],
  ['newline separated', '10\n20\n30\n40'],
  ['space separated', '10 20 30 40'],
  ['plus signs +5,+10', '+5, +10'],
  ['hyphen between numbers 5-3', '5-3'],
  ['trailing dot 5.', '5.'],
  ['zero only 0', '0'],
  ['empty string', ''],
  ['letters only abc def', 'abc def'],
  ['whitespace only', '  \n  '],
  ['letters glued to digits a1b2', 'a1b2'],
];

for (const [name, input] of cases) {
  console.log(`\n=== ${name} ===`);
  console.log(`input=${JSON.stringify(input)}`);
  try {
    const out = statsCalc(input);
    console.log(`meta=${out.meta}`);
    for (const r of out.rows) console.log(r.join(' | '));
  } catch (err) {
    console.log(`error=${err.message}`);
  }
}
