// Verbatim replication of the find-replace branch in
// src/tools/suite/text-suite.ts (lines 195-209):
//
//   const input = String(values.input || '');
//   const find = String(values.find || '');
//   const replace = String(values.replace || '');
//   const useRegex = Boolean(values.regex);
//   if (!find) return { text: input };
//   if (useRegex) {
//     const rx = new RegExp(find, values.ignoreCase ? 'gi' : 'g');
//     return { text: input.replace(rx, replace) };
//   }
//   if (values.ignoreCase) {
//     const escaped = find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
//     return { text: input.replace(new RegExp(escaped, 'gi'), replace) };
//   }
//   return { text: input.split(find).join(replace) };
//
// No meta is returned in any branch. No whole-word toggle exists.

function findReplace(input, find, replace, regex, ignoreCase) {
  const useRegex = Boolean(regex);
  if (!find) return { text: input };
  if (useRegex) {
    const rx = new RegExp(find, ignoreCase ? 'gi' : 'g');
    return { text: input.replace(rx, replace) };
  }
  if (ignoreCase) {
    const escaped = find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return { text: input.replace(new RegExp(escaped, 'gi'), replace) };
  }
  return { text: input.split(find).join(replace) };
}

const cases = [
  // plain, case-sensitive (split/join)
  { name: 'plain-basic', input: 'Hello world! Hello Scribbleminds!', find: 'Hello', replace: 'Hi', regex: false, ignoreCase: false },
  { name: 'plain-metachar-literal', input: 'a+b axb a+b', find: 'a+b', replace: 'X', regex: false, ignoreCase: false },
  { name: 'plain-dot-literal', input: '1.2 152 1x2', find: '1.2', replace: 'ONE', regex: false, ignoreCase: false },
  { name: 'plain-case-sensitive', input: 'Hello hello HELLO', find: 'Hello', replace: 'Hi', regex: false, ignoreCase: false },
  { name: 'plain-inside-word', input: 'cat category concat Cat', find: 'cat', replace: 'dog', regex: false, ignoreCase: false },
  { name: 'plain-dollar-literal', input: 'price 5 dollars', find: '5', replace: '$$ $& $1 $`', regex: false, ignoreCase: false },
  { name: 'plain-dollar-price', input: 'Total 5 due', find: '5', replace: '$$5', regex: false, ignoreCase: false },
  { name: 'plain-overlap', input: 'aaaaa', find: 'aa', replace: 'b', regex: false, ignoreCase: false },
  { name: 'plain-replace-contains-find', input: 'aa', find: 'a', replace: 'aa', regex: false, ignoreCase: false },
  { name: 'plain-no-match', input: 'nothing here', find: 'absent', replace: 'X', regex: false, ignoreCase: false },
  { name: 'plain-empty-input', input: '', find: 'a', replace: 'X', regex: false, ignoreCase: false },
  { name: 'plain-unicode-case-sensitive', input: 'café Café CAFÉ', find: 'café', replace: 'tea', regex: false, ignoreCase: false },
  { name: 'plain-emoji', input: '🍏 and 🍏🍏', find: '🍏', replace: '🥭', regex: false, ignoreCase: false },

  // plain, case-insensitive (escaped RegExp 'gi' + String.replace)
  { name: 'ignorecase-basic', input: 'Draft draft DRAFT Drafts', find: 'draft', replace: 'final', regex: false, ignoreCase: true },
  { name: 'ignorecase-metachar-literal', input: 'A+B a+b AxB', find: 'a+b', replace: 'X', regex: false, ignoreCase: true },
  { name: 'ignorecase-dollar-amp', input: 'x HELLO y hello', find: 'hello', replace: '[$&]', regex: false, ignoreCase: true },
  { name: 'ignorecase-dollar-double', input: 'Total 5 due', find: '5', replace: '$$5', regex: false, ignoreCase: true },
  { name: 'ignorecase-dollar-group-literal', input: 'a 5 b', find: '5', replace: '$1', regex: false, ignoreCase: true },
  { name: 'ignorecase-dollar-before-after', input: 'pre HELLO post', find: 'hello', replace: "[$`|$']", regex: false, ignoreCase: true },
  { name: 'ignorecase-unicode', input: 'café Café CAFÉ', find: 'café', replace: 'tea', regex: false, ignoreCase: true },
  { name: 'ignorecase-sharp-s', input: 'straße STRAßE STRASSE', find: 'straße', replace: 'street', regex: false, ignoreCase: true },

  // regex mode (new RegExp(find, 'g'|'gi') + String.replace)
  { name: 'regex-digits', input: 'Invoice 1042 and 42 due', find: '\\d+', replace: '#', regex: true, ignoreCase: false },
  { name: 'regex-capture-swap', input: 'Smith, John', find: '(\\w+), (\\w+)', replace: '$2, $1', regex: true, ignoreCase: false },
  { name: 'regex-dose-not-escape', input: 'a+b axb', find: 'a+b', replace: 'X', regex: true, ignoreCase: false },
  { name: 'regex-dollar-amp-double', input: 'cost 5 and 10', find: '\\d+', replace: '[$& $$]', regex: true, ignoreCase: false },
  { name: 'regex-dollar-before-after', input: 'pre 5 post', find: '\\d+', replace: "[$`|$']", regex: true, ignoreCase: false },
  { name: 'regex-dollar-missing-group', input: 'foo', find: '(f)', replace: '$2', regex: true, ignoreCase: false },
  { name: 'regex-dollar-unmatched-group', input: 'a b', find: '(a)|(b)', replace: '[$2]', regex: true, ignoreCase: false },
  { name: 'regex-dollar-named', input: '2026-11-18', find: '(?<y>\\d+)-(?<m>\\d+)-(?<d>\\d+)', replace: '$<d>.$<m>.$<y>', regex: true, ignoreCase: false },
  { name: 'regex-dollar-named-missing', input: 'abc', find: '(?<x>b)', replace: '$<z>', regex: true, ignoreCase: false },
  { name: 'regex-ignorecase', input: 'Hello HELLO hello', find: 'hello', replace: 'hi', regex: true, ignoreCase: true },
  { name: 'regex-dot-newline', input: 'a\nb', find: '.', replace: '*', regex: true, ignoreCase: false },
  { name: 'regex-caret-no-multiline', input: 'foo bar\nfoo baz', find: '^foo', replace: 'qux', regex: true, ignoreCase: false },
  { name: 'regex-dollar-anchor', input: 'foo bar\nfoo', find: 'foo$', replace: 'qux', regex: true, ignoreCase: false },
  { name: 'regex-overlap', input: 'aaaaa', find: 'aa', replace: 'b', regex: true, ignoreCase: false },
  { name: 'regex-empty-match-star', input: 'abx', find: 'x*', replace: '-', regex: true, ignoreCase: false },
  { name: 'regex-replacement-backslash-n', input: 'a,b,c', find: ',', replace: '\\n', regex: true, ignoreCase: false },
  { name: 'regex-replacement-backslash-t', input: 'a,b', find: ',', replace: '\\t', regex: true, ignoreCase: false },
  { name: 'regex-unicode-property-no-u-flag', input: 'p{L} café', find: '\\p{L}', replace: 'X', regex: true, ignoreCase: false },
  { name: 'regex-emoji-dot-dot', input: '😀', find: '..', replace: 'X', regex: true, ignoreCase: false },
  { name: 'regex-emoji-plus', input: '😀😀', find: '.+', replace: 'X', regex: true, ignoreCase: false },
  { name: 'regex-inline-modifier-question', input: 'Foo foo', find: '(?i)foo', replace: 'bar', regex: true, ignoreCase: false },
  { name: 'regex-whole-word-boundary', input: 'cat category concat cat', find: '\\bcat\\b', replace: 'dog', regex: true, ignoreCase: false },
  { name: 'regex-a-plus-b', input: 'a+b aaab', find: 'a+b', replace: 'X', regex: true, ignoreCase: false },
  { name: 'plain-decomposed-not-matched', input: 'café café', find: 'café', replace: 'tea', regex: false, ignoreCase: false },

  // empty find / empty replace
  { name: 'empty-find-plain', input: 'Keep me', find: '', replace: 'X', regex: false, ignoreCase: false },
  { name: 'empty-find-regex-invalid-not-constructed', input: 'Keep me', find: '', replace: 'X', regex: true, ignoreCase: true },
  { name: 'empty-find-regex-paren-not-applicable', input: 'Keep ( me', find: '', replace: '(', regex: true, ignoreCase: false },
  { name: 'empty-replace-deletion-plain', input: 'a-b-c', find: '-', replace: '', regex: false, ignoreCase: false },
  { name: 'empty-replace-deletion-regex', input: 'a1b22c', find: '\\d+', replace: '', regex: true, ignoreCase: false },
  { name: 'empty-replace-deletion-ignorecase', input: 'Hello HELLO', find: 'hello', replace: '', regex: false, ignoreCase: true },
];

const results = [];
for (const c of cases) {
  try {
    const out = findReplace(c.input, c.find, c.replace, c.regex, c.ignoreCase);
    results.push({ ...c, text: out.text, meta: out.meta ?? null, keys: Object.keys(out) });
  } catch (err) {
    results.push({ ...c, error: `${err.name}: ${err.message}` });
  }
}

// Errors: invalid regex is only constructed when find is non-empty and regex mode on.
for (const bad of ['(', '[a-', '\\', 'a{2,1}', '(?<x>a)(?<x>b)']) {
  try {
    const out = findReplace('abc', bad, 'X', true, false);
    results.push({ name: `regex-invalid ${JSON.stringify(bad)}`, input: 'abc', find: bad, replace: 'X', regex: true, ignoreCase: false, text: out.text });
  } catch (err) {
    results.push({ name: `regex-invalid ${JSON.stringify(bad)}`, input: 'abc', find: bad, replace: 'X', regex: true, ignoreCase: false, error: `${err.name}: ${err.message}` });
  }
}

console.log(JSON.stringify(results, null, 2));
