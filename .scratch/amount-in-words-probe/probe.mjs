// Probe replicating src/tools/suite/calc-extras.ts exactly:
// - ONES/TENS and intToWords (lines 14-39): trunc, zero, minus recursion,
//   chunk with "hundred" (no "and"), tens hyphen when ones digit present,
//   scales ['', 'thousand', 'million', 'billion', 'trillion'], 3-digit groups.
// - amount-in-words branch (lines 350-357): num() helper (lines 167-170,
//   Number(values[k]), finite ? value : fallback 0 for amount),
//   String(values.currency || 'dollars') with NO trim,
//   cents = Math.round((abs - floor(abs)) * 100),
//   dollars = intToWords(floor(abs(amount))),
//   text = `${amount<0?'Minus ':''}${dollars} ${currency}${cents?` and ${intToWords(cents)} cents`:''} only`,
//   return { meta: text, text: Capitalized-first-letter(text) }.
// - workbench-client collectValues (lines 96-97): number input '' -> null,
//   otherwise Number(el.value); Number(null) is 0, so empty amount -> 0 below.
// No Intl.NumberFormat is used anywhere in this branch (manual grouping).

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
function intToWords(numIn) {
  const num = Math.trunc(numIn);
  if (num === 0) return 'zero';
  if (num < 0) return `minus ${intToWords(-num)}`;
  const scales = ['', 'thousand', 'million', 'billion', 'trillion'];
  const chunk = (nIn) => {
    let n = nIn;
    const parts = [];
    if (n >= 100) { parts.push(`${ONES[Math.floor(n / 100)]} hundred`); n %= 100; }
    if (n >= 20) parts.push(TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : ''));
    else if (n > 0) parts.push(ONES[n]);
    return parts.join(' ');
  };
  const words = [];
  let rem = num;
  let scale = 0;
  while (rem > 0) {
    const part = rem % 1000;
    if (part) words.unshift(`${chunk(part)}${scales[scale] ? ` ${scales[scale]}` : ''}`.trim());
    rem = Math.floor(rem / 1000);
    scale += 1;
  }
  return words.join(' ');
}

const num = (values, k, fallback = 0) => {
  const v = Number(values[k]);
  return Number.isFinite(v) ? v : fallback;
};

function amountInWords(values) {
  const amount = num(values, 'amount', 0);
  const currency = String(values.currency || 'dollars');
  const cents = Math.round((Math.abs(amount) - Math.floor(Math.abs(amount))) * 100);
  const dollars = intToWords(Math.floor(Math.abs(amount)));
  const text = `${amount < 0 ? 'Minus ' : ''}${dollars} ${currency}${cents ? ` and ${intToWords(cents)} cents` : ''} only`;
  return { meta: text, text: text[0].toUpperCase() + text.slice(1), cents, dollars };
}

// number-input empty field: collectValues yields null for ''.
const cases = [
  ['zero', { amount: 0, currency: 'dollars' }],
  ['empty-amount-null', { amount: null, currency: 'dollars' }],
  ['one', { amount: 1, currency: 'dollars' }],
  ['one-cent', { amount: 1.01, currency: 'dollars' }],
  ['cents-only-0.75', { amount: 0.75, currency: 'dollars' }],
  ['101-no-and', { amount: 101, currency: 'dollars' }],
  ['1100', { amount: 1100, currency: 'dollars' }],
  ['twenty-one-hyphen', { amount: 21, currency: 'dollars' }],
  ['default-initial-1234.56', { amount: 1234.56, currency: 'dollars' }],
  ['audit-3250.75-pounds', { amount: 3250.75, currency: 'pounds' }],
  ['1234567.89', { amount: 1234567.89, currency: 'dollars' }],
  ['million-exact', { amount: 1000000, currency: 'dollars' }],
  ['billion-exact', { amount: 1000000000, currency: 'dollars' }],
  ['trillion-exact', { amount: 1000000000000, currency: 'dollars' }],
  ['max-labelled-999trillion', { amount: 999999999999999, currency: 'dollars' }],
  ['quadrillion-chunk-no-scale', { amount: 1000000000000000, currency: 'dollars' }],
  ['negative', { amount: -1234.56, currency: 'dollars' }],
  ['negative-cents-only', { amount: -0.5, currency: 'dollars' }],
  ['round-down-third-decimal', { amount: 10.124, currency: 'dollars' }],
  ['round-half-up-third-decimal', { amount: 10.125, currency: 'dollars' }],
  ['round-to-57', { amount: 1234.567, currency: 'dollars' }],
  ['round-cents-to-100-carry-missing', { amount: 0.999, currency: 'dollars' }],
  ['round-0.995', { amount: 0.995, currency: 'dollars' }],
  ['round-1.005-float', { amount: 1.005, currency: 'dollars' }],
  ['empty-currency-fallback', { amount: 5, currency: '' }],
  ['missing-currency-fallback', { amount: 5 }],
  ['currency-verbatim-case', { amount: 5, currency: 'Pounds' }],
  ['currency-trailing-space-not-trimmed', { amount: 5, currency: 'pounds ' }],
];

for (const [name, values] of cases) {
  const r = amountInWords(values);
  console.log(`${name} | amount=${JSON.stringify(values.amount)} currency=${JSON.stringify(values.currency)} | cents=${r.cents} | meta="${r.meta}" | text="${r.text}"`);
}
