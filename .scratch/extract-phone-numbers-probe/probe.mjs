// Verbatim replication of src/tools/suite/text-extras.ts extract-phone-numbers branch:
//   const matches = [...new Set(input.match(/\+?\(?\d[\d\s().-]{6,}\d/g) ?? [])].map((s) => s.trim()).filter((s) => (s.match(/\d/g) ?? []).length >= 7);
//   return { meta: `Found ${matches.length} phone-number-like match(es).`, text: matches.join('\n') || '(No phone numbers found)' };
function extract(input) {
  const matches = [...new Set(input.match(/\+?\(?\d[\d\s().-]{6,}\d/g) ?? [])].map((s) => s.trim()).filter((s) => (s.match(/\d/g) ?? []).length >= 7);
  return { meta: `Found ${matches.length} phone-number-like match(es).`, text: matches.join('\n') || '(No phone numbers found)', matches };
}

const cases = [
  // exploration cases first (names prefixed explore-), then candidate fixtures
  { name: 'explore-plain-7-single-line-list-space-merge', input: '5550190123 5550190124' },
  { name: 'explore-two-on-lines-newline-merge', input: '555-019-0123\n555-019-0124' },
  { name: 'explore-two-comma-sep', input: '555-019-0123, 555-019-0124' },
  { name: 'explore-two-words-between', input: 'Call 555-019-0123 or 555-019-0124 today' },
  { name: 'explore-ext-x-short', input: '555-019-0123 x89' },
  { name: 'explore-ext-x-long', input: '555-019-0123 x12345678' },
  { name: 'explore-ext-word', input: '555-019-0123 ext. 89' },
  { name: 'explore-date-iso', input: '2026-12-15' },
  { name: 'explore-date-slash', input: '12/31/2026' },
  { name: 'explore-date-dots', input: '2026.12.15' },
  { name: 'explore-time-colon', input: '10:30:45' },
  { name: 'explore-price', input: '$1,234.56' },
  { name: 'explore-version', input: 'version 12.345.678' },
  { name: 'explore-plain7-no-sep', input: '5550199' },
  { name: 'explore-plain7-with-sep', input: '555-0199' },
  { name: 'explore-plain7-plus-no-sep', input: '+5550199' },
  { name: 'explore-6digits-sep', input: '555-019' },
  { name: 'explore-8plain', input: '55501999' },
  { name: 'explore-lowdigitcount-long-seps', input: '1------2' },
  { name: 'explore-lowdigitcount-spaces-dots', input: '1 . . . . 2' },
  { name: 'explore-unbalanced-open', input: '(555 019-0123' },
  { name: 'explore-unbalanced-close-first', input: '555) 019-0123' },
  { name: 'explore-double-paren', input: '((555)) 019-0123' },
  { name: 'explore-plus-paren', input: '+(555) 019-0123' },
  { name: 'explore-plusplus', input: '++1 555-019-0123' },
  { name: 'explore-slash-sep', input: '555/019/0123' },
  { name: 'explore-adjacent-letters', input: 'call555-019-0123now' },
  { name: 'explore-trailing-period', input: 'Call 555-019-0123. Next' },
  { name: 'explore-trailing-dotdigit', input: '(555) 019-0123.' },
  { name: 'explore-tab-inside', input: '555\t019-0123' },
  { name: 'explore-mixed-seps-double', input: '555--019..0123' },
  { name: 'explore-leading-plus-only-short', input: '+1 555' },
  { name: 'explore-country-no-plus', input: '1 555 019 0123' },
  { name: 'explore-00-prefix', input: '0044 555 019 0123' },
  { name: 'explore-empty', input: '' },
  { name: 'explore-no-numbers', input: 'No phone here, just words and 42.' },
  { name: 'explore-semicolon-list', input: '555-019-0123; 555-019-0124; 555-019-0125' },
  { name: 'explore-ext-hash-long', input: '555-019-0123 #12345678' },
  { name: 'explore-ext-space-only-digits', input: '555-019-0123 89' },
  { name: 'explore-long-20digits', input: 'Ref 55501901234567890123 end' },
  { name: 'explore-arabic-indic-digits', input: '555-019-0123, ٥٥٥-٠١٩-٠١٢٣' },
  { name: 'explore-nbsp-inside', input: '555 019-0123' },
  { name: 'explore-plus-in-middle', input: '555+0190123' },
  { name: 'explore-paren-middle', input: '555 (019) 0123' },
  { name: 'candidate-basic-formats', input: 'Call (555) 019-0123, 555.019.0124 or +1 555 019 0125 today.' },
  { name: 'candidate-exact-dedupe-format-variants', input: '555-019-0123, 555-019-0123; 555 019 0123; (555) 019-0123; +1 555 019 0123' },
  { name: 'candidate-extension-and-false-positives', input: 'Call 555-019-0123 x89 on 2026-12-15, ref 12.345.678.' },
  { name: 'candidate-minimum-length', input: '5550199, 555-0199, 555-019, 1------2, 55501999' },
  { name: 'candidate-space-merge', input: '555-019-0123 555-019-0124' },
  { name: 'candidate-newline-merge', input: '555-019-0123\n555-019-0124' },
  { name: 'candidate-short-extensions', input: '555-019-0123 x89, 555-019-0124 ext. 89' },
  { name: 'candidate-space-extension-merges', input: '555-019-0123 89' },
  { name: 'candidate-long-extension-digits', input: '555-019-0123 x12345678' },
  { name: 'candidate-dates-ids', input: 'Invoice 2026-12-15, version 12.345.678, ref 55501999 due 12/31/2026 at 10:30:45.' },
  { name: 'candidate-unbalanced-and-adjacent', input: '(555 019-0123, 555) 019-0124; ++1 555-019-0125, call555-019-0126now' },
  { name: 'candidate-slash-and-mixed-seps', input: '555/019/0123; 555--019..0123' },
  { name: 'candidate-intl-prefixes', input: '+1 (555) 019-0123; 0044 555 019 0124; 1 555 019 0125' },
  { name: 'candidate-adjacent-trailing', input: 'call555-019-0123now, (555) 019-0124.' },
  { name: 'candidate-long-digit-string', input: 'Ref 55501901234567890123 end' },
  { name: 'candidate-unicode-digits', input: '555-019-0123, ٥٥٥-٠١٩-٠١٢٣' },
  { name: 'candidate-no-match', input: 'No numbers here — just 42 and 555-019.' },
  { name: 'candidate-empty', input: '' },
];

for (const c of cases) {
  const r = extract(c.input);
  console.log(JSON.stringify({ name: c.name, input: c.input, meta: r.meta, text: r.text, matches: r.matches }));
}

if (process.argv.includes('--verify-fixtures')) {
  const { readFileSync } = await import('node:fs');
  const fixtures = JSON.parse(readFileSync(new URL('../../tests/fixtures/examples/extract-phone-numbers/cases.json', import.meta.url), 'utf8'));
  let failed = 0;
  for (const f of fixtures) {
    const r = extract(f.input);
    const ok = r.meta === f.meta && r.text === f.text;
    if (!ok) { failed += 1; console.error('MISMATCH', f.name, JSON.stringify({ expected: f, got: r })); }
  }
  console.log(`verify-fixtures: ${fixtures.length - failed}/${fixtures.length} cases match verbatim replication`);
  if (failed) process.exitCode = 1;
}
