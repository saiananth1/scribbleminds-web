// Compares tests/fixtures/examples/statistics-calculator/cases.json
// against the verbatim processor replication in probe.mjs logic.
import { readFile } from 'node:fs/promises';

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

const book = JSON.parse(await readFile(new URL('../../tests/fixtures/examples/statistics-calculator/cases.json', import.meta.url), 'utf8'));
let pass = 0;
let fail = 0;
for (const entry of book.cases) {
  try {
    const out = statsCalc(entry.input);
    const ok = entry.error === null && out.meta === entry.expected.meta && JSON.stringify(out.rows) === JSON.stringify(entry.expected.rows);
    console.log(`${ok ? 'PASS' : 'FAIL'} :: ${entry.name}`);
    ok ? pass++ : fail++;
  } catch (err) {
    const ok = entry.error === err.message && entry.expected === null;
    console.log(`${ok ? 'PASS' : 'FAIL'} :: ${entry.name} (error: ${err.message})`);
    ok ? pass++ : fail++;
  }
}
console.log(`cases=${book.cases.length} pass=${pass} fail=${fail}`);
process.exit(fail ? 1 : 0);
