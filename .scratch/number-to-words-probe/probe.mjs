// Probe: VERBATIM port of the number-to-words branch in
// src/tools/suite/calc-suite.ts.
// - intToWords (lines 24-56): !Number.isFinite -> 'Invalid number';
//   num = Math.trunc(n); 0 -> 'zero'; negative -> `minus ${intToWords(-num)}`;
//   ones[0..19] = ['', 'one', ..., 'nineteen'];
//   tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty',
//     'seventy', 'eighty', 'ninety']  ('forty' WITHOUT u — line 31);
//   scales = ['', 'thousand', 'million', 'billion', 'trillion'] (line 32 —
//   'quadrillion' and above are NOT in the list);
//   chunk(x): `${ones[floor(x/100)]} hundred` when x >= 100, then remainder;
//   NO 'and' is ever inserted (line 35-38); tens gain `-${ones}` suffix only
//   when the ones digit is non-zero (line 40 — hyphen, else round tens bare);
//   groups of 3 digits from the right, zero groups skipped (lines 49-54),
//   joined with ' '.
// - num() helper (lines 75-78): Number(values[k]); finite ? v : fallback.
// - branch (lines 232-236): n = num('value', 2026); words = intToWords(n);
//   meta = String(Math.trunc(n)) (digit string); text = words with ONLY the
//   first letter capitalised. No rows, no downloads, no throws.
// Hand-derived expectations (each composed independently from the rules
// above, then asserted below):
// - 0 -> 'zero' / 'Zero'; 5 -> 'five'; 13 -> 'thirteen' (teens are single
//   words); 20 -> 'twenty' (bare round ten); 21 -> 'twenty-one' (hyphen);
// - 100 -> 'one hundred'; 101 -> 'one hundred one' (American, NO 'and');
// - 1000 -> 'one thousand'; 2026 -> groups 2|026 -> 'two thousand
//   twenty-six'; 1000000 -> 'one million';
// - 123456789 -> groups 123|456|789 -> 'one hundred twenty-three million
//   four hundred fifty-six thousand seven hundred eighty-nine';
// - -42 -> 'minus forty-two' -> capitalised 'Minus forty-two', meta '-42';
// - 3.7 -> Math.trunc -> 3 -> 'Three', meta '3' (truncate, NOT round);
// - '' (cleared field) -> Number('') === 0 -> 'Zero' (NOT the 2026 fallback);
//   same for workbench-client null (Number(null) === 0);
// - missing key -> Number(undefined) === NaN -> fallback 2026 (processor-only;
//   the UI number field always submits a value, so this is live:false);
// - 999999999999999 -> every group 999 -> 'nine hundred ninety-nine
//   trillion ... thousand nine hundred ninety-nine' (largest fully named);
// - 1000000000000000 (10^15) -> top group lands on scales[5] === undefined
//   (falsy) so the scale word is silently dropped -> text 'One'.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

function intToWords(n) {
  if (!Number.isFinite(n)) return 'Invalid number';
  const num = Math.trunc(n);
  if (num === 0) return 'zero';
  if (num < 0) return `minus ${intToWords(-num)}`;
  const ones = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
    'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  const scales = ['', 'thousand', 'million', 'billion', 'trillion'];
  const chunk = (x) => {
    const parts = [];
    if (x >= 100) {
      parts.push(`${ones[Math.floor(x / 100)]} hundred`);
      x %= 100;
    }
    if (x >= 20) {
      parts.push(tens[Math.floor(x / 10)] + (x % 10 ? `-${ones[x % 10]}` : ''));
    } else if (x > 0) {
      parts.push(ones[x]);
    }
    return parts.join(' ');
  };
  const words = [];
  let rem = num;
  let scale = 0;
  while (rem > 0) {
    const part = rem % 1000;
    if (part > 0) words.unshift(scales[scale] ? `${chunk(part)} ${scales[scale]}` : chunk(part));
    rem = Math.floor(rem / 1000);
    scale += 1;
  }
  return words.join(' ');
}

const num = (values, k, fallback = 0) => {
  const v = Number(values[k]);
  return Number.isFinite(v) ? v : fallback;
};

function numberToWords(values) {
  const n = num(values, 'value', 2026);
  const words = intToWords(n);
  return { meta: String(Math.trunc(n)), text: words.charAt(0).toUpperCase() + words.slice(1) };
}

// [rawInput, expectedMeta, expectedText, live, label]
// rawInput '__MISSING__' means the 'value' key is absent (num() fallback path).
const cases = [
  [0, '0', 'Zero', true, 'zero'],
  [5, '5', 'Five', true, 'five'],
  [13, '13', 'Thirteen', true, 'thirteen (teen is one word)'],
  [20, '20', 'Twenty', true, 'twenty (round ten, no hyphen)'],
  [21, '21', 'Twenty-one', true, 'twenty-one (hyphen)'],
  [100, '100', 'One hundred', true, 'one hundred'],
  [101, '101', 'One hundred one', true, '101: no and (American style as coded)'],
  [1000, '1000', 'One thousand', true, 'one thousand'],
  [2026, '2026', 'Two thousand twenty-six', true, 'registry default 2026'],
  [1000000, '1000000', 'One million', true, 'one million (scale composition)'],
  [123456789, '123456789', 'One hundred twenty-three million four hundred fifty-six thousand seven hundred eighty-nine', true, '123456789 scale composition'],
  [-42, '-42', 'Minus forty-two', true, 'negative: minus prefix, forty without u'],
  [3.7, '3', 'Three', true, 'fractional input is truncated, not rounded'],
  ['', '0', 'Zero', true, 'cleared field reads as 0 (Number("") === 0), NOT the fallback'],
  [null, '0', 'Zero', false, 'workbench-client null also reads as 0 (Number(null) === 0)'],
  ['__MISSING__', '2026', 'Two thousand twenty-six', false, 'missing/non-finite value falls back to 2026 default'],
  ['abc', '2026', 'Two thousand twenty-six', false, 'non-numeric stored value falls back to 2026 default'],
  [999999999999999, '999999999999999', 'Nine hundred ninety-nine trillion nine hundred ninety-nine billion nine hundred ninety-nine million nine hundred ninety-nine thousand nine hundred ninety-nine', true, 'largest fully named value (all groups labelled)'],
  [1000000000000000, '1000000000000000', 'One', true, 'over-limit: 10^15 drops the scale word, reads One'],
];

const out = [];
for (const [raw, wantMeta, wantText, live, label] of cases) {
  const values = raw === '__MISSING__' ? {} : { value: raw };
  const got = numberToWords(values);
  if (got.meta !== wantMeta || got.text !== wantText) {
    throw new Error(
      `MISMATCH [${label}] input=${JSON.stringify(raw)}: got meta=${JSON.stringify(got.meta)} text=${JSON.stringify(got.text)}, want meta=${JSON.stringify(wantMeta)} text=${JSON.stringify(wantText)}`,
    );
  }
  out.push({
    name: label,
    input: { value: raw === '__MISSING__' ? null : String(raw) },
    expected: { meta: wantMeta, text: wantText },
    error: null,
    live,
  });
  console.log(`ok [${label}] input=${JSON.stringify(raw)} -> meta=${JSON.stringify(got.meta)} text=${JSON.stringify(got.text)}`);
}

// Sanity: non-finite stored values never reach intToWords through this
// branch — num() already maps them to the 2026 fallback (Number.isFinite
// check in the helper), so the 'Invalid number' return in intToWords is
// unreachable here.
const inf = numberToWords({ value: Infinity });
console.log(`info non-finite: meta=${JSON.stringify(inf.meta)} text=${JSON.stringify(inf.text)}`);
if (inf.meta !== '2026' || inf.text !== 'Two thousand twenty-six') throw new Error('non-finite path changed');

const root = dirname(fileURLToPath(import.meta.url));
const dest = join(root, '..', '..', 'tests', 'fixtures', 'examples', 'number-to-words', 'cases.json');
mkdirSync(dirname(dest), { recursive: true });
const book = {
  note: 'Cases for the number-to-words branch in src/tools/suite/calc-suite.ts (lines 232-236) with the intToWords helper (lines 24-56) and num() helper (lines 75-78). n = num("value", 2026): Number(values.value), finite ? value : 2026 fallback; meta is the truncated digit string String(Math.trunc(n)); text is intToWords(n) with only its first letter capitalised. Spelling rules as coded: ones/teens tables, tens with "forty" (no u), hyphenated compounds only when the ones digit is non-zero ("twenty-one" vs "twenty"), "X hundred" with NO "and" ("one hundred one"), scales ["", "thousand", "million", "billion", "trillion"] so trillion is the last named scale and 10^15 reads "One". Zero groups are skipped; negatives read "minus ..."; fractions truncate via Math.trunc; no rows, no downloads, no thrown errors in this branch. Registry defaults: Integer field starts at 2026, step 1 (src/tools/suite/registry.ts lines 1140-1150). A cleared field submits "" (workbench client: null); Number("") and Number(null) are both 0, so blank reads as zero — the 2026 fallback only fires when the stored value is missing/non-finite (processor-only shape, live:false). Expectations verified by replicating that branch exactly in .scratch/number-to-words-probe/probe.mjs.',
  cases: out,
};
writeFileSync(dest, `${JSON.stringify(book, null, 2)}\n`);
console.log(`wrote ${dest} (${out.length} cases)`);
