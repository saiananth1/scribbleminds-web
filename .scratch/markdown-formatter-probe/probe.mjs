// Probe replicating the markdown-formatter branch of
// src/tools/suite/text-extras.ts (lines 158-173) VERBATIM, in coded order:
//
//   const out = input
//     .replace(/\r\n/g, '\n')
//     .replace(/^[ \t]+/gm, (m) => (m.includes('\t') ? '  ' : m))
//     .replace(/^(\s*)[-*+]\s+/gm, '$1- ')
//     .replace(/\n{3,}/g, '\n\n')
//     .split('\n')
//     .map((l, i, arr) => {
//       if (/^#{1,6}\s/.test(l) && i > 0 && arr[i - 1].trim()) return `\n${l}`;
//       if (i + 1 < arr.length && /^#{1,6}\s/.test(arr[i + 1]) && l.trim()) return `${l}\n`;
//       return l;
//     })
//     .join('\n')
//     .trim();
//   return { meta: 'Normalized lists, heading spacing, and blank lines.', text: out };
//
// There is NO fenced-code awareness: every step is a global regex / whole-
// document transform, so rules apply inside ``` fences too (see the
// fenced-code cases below). Every expected text below was hand-derived by
// tracing those steps in order BEFORE running this probe.
//
// Writes tests/fixtures/examples/markdown-formatter/cases.json with
// { name, input, live, meta, text, note? } per case. The CRLF case is
// live:false (function-level only: a browser textarea normalises line
// endings to LF, so it cannot be replayed through the textbox).
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const META = 'Normalized lists, heading spacing, and blank lines.';

function formatMarkdown(input) {
  const out = input
    .replace(/\r\n/g, '\n')
    .replace(/^[ \t]+/gm, (m) => (m.includes('\t') ? '  ' : m))
    .replace(/^(\s*)[-*+]\s+/gm, '$1- ')
    .replace(/\n{3,}/g, '\n\n')
    .split('\n')
    .map((l, i, arr) => {
      if (/^#{1,6}\s/.test(l) && i > 0 && arr[i - 1].trim()) return `\n${l}`;
      if (i + 1 < arr.length && /^#{1,6}\s/.test(arr[i + 1]) && l.trim()) return `${l}\n`;
      return l;
    })
    .join('\n')
    .trim();
  return { meta: META, text: out };
}

// [name, input, expectedText, live, note?]
const cases = [
  // WORKED EXAMPLE (also shown verbatim in the guide).
  // Derivation: "*  apples"/"+   oranges"/"-  pears" -> "- " + single space.
  // "\n\n\n" after "First paragraph." -> "\n\n" (one blank line).
  // "- pears" line gains a trailing "\n" (next line is a heading) AND the
  // "## Next section" line gains a leading "\n" (prev line non-blank), so
  // the join produces "\n\n\n" = TWO blank lines before the heading.
  // No blank line is added after "# Draft notes" (line 0, next line is not
  // a heading) or after "## Next section" (the first map branch returns
  // early, so the after-heading branch never fires for that line).
  [
    'worked-example',
    '# Draft notes\nFirst paragraph.\n\n\n*  apples\n+   oranges\n-  pears\n## Next section\nBody text.',
    '# Draft notes\nFirst paragraph.\n\n- apples\n- oranges\n- pears\n\n\n## Next section\nBody text.',
    true,
  ],
  // Heading without blank lines: same double-fire as above.
  // "Intro text" -> "Intro text\n", "# Title" -> "\n# Title",
  // join = "Intro text\n\n\n# Title\nBody text". Nothing after "# Title".
  [
    'heading-without-blank-lines',
    'Intro text\n# Title\nBody text',
    'Intro text\n\n\n# Title\nBody text',
    true,
  ],
  // Heading at document start: i=0 fails the first branch; "Body text" is
  // not a heading, so nothing is inserted anywhere.
  [
    'heading-at-document-start',
    '# Title\nBody text',
    '# Title\nBody text',
    true,
  ],
  // Consecutive headings: "# One" gains trailing "\n" (next is a heading),
  // "## Two" gains leading "\n" (prev non-blank) -> two blank lines between.
  [
    'consecutive-headings',
    '# One\n## Two\nText',
    '# One\n\n\n## Two\nText',
    true,
  ],
  // Already spaced: prev line of "# Title" is "" (trim empty) so no leading
  // "\n"; empty lines never gain a trailing "\n". Input survives unchanged.
  [
    'heading-with-existing-blank-lines',
    'Intro\n\n# Title\n\nBody',
    'Intro\n\n# Title\n\nBody',
    true,
  ],
  // "\n{4}" (3 blank lines) collapses to "\n\n" (one blank line).
  [
    'multiple-blank-lines-collapse',
    'First\n\n\n\nSecond',
    'First\n\nSecond',
    true,
  ],
  // Blank lines holding spaces break the "\n{3,}" run (the newlines are not
  // consecutive characters), and trailing spaces are never trimmed per line.
  [
    'spaces-only-blank-lines-not-collapsed',
    'First\n   \n\nSecond',
    'First\n   \n\nSecond',
    true,
  ],
  // "* "/"+"-"/"-" + any whitespace run -> "- " (one space). "*four" has no
  // whitespace after "*", so the regex cannot match and it stays.
  [
    'mixed-list-markers',
    '* one\n+  two\n-   three\n*four\n- five',
    '- one\n- two\n- three\n*four\n- five',
    true,
  ],
  // The captured leading-whitespace group $1 is preserved verbatim (spaces
  // only here): 2-space and 4-space indents survive marker normalisation.
  [
    'nested-list-indent-preserved',
    '- parent\n  * child\n    + grandchild\n* sibling',
    '- parent\n  - child\n    - grandchild\n- sibling',
    true,
  ],
  // Leading run containing a tab -> exactly two spaces, however many tabs or
  // spaces the run held ("\t\t" -> "  "). Space-only runs are untouched.
  [
    'tab-indentation-becomes-two-spaces',
    'Start\n\t* tabbed\n\t\t+ deep\n\tplain',
    'Start\n  - tabbed\n  - deep\n  plain',
    true,
  ],
  // No per-line trailing trim: interior trailing spaces survive (including
  // the 2-space hard-break form). Only the final whole-document trim()
  // removes trailing spaces on the very last line.
  [
    'trailing-spaces-kept-inside-document',
    'Line with trailing spaces   \nNext line  \nLast line   ',
    'Line with trailing spaces   \nNext line  \nLast line',
    true,
  ],
  // FENCED CODE IS NOT PROTECTED. Inside the fence:
  //  - "* code item" -> "- code item" (global marker regex),
  //  - the 3-blank-line run collapses to one blank line ("\n{3,}" global),
  //  - "# fake heading" triggers BOTH heading branches: the "```" line
  //    gains trailing "\n" and the fake heading gains leading "\n", so two
  //    blank lines are INSERTED inside the code block before it.
  [
    'fenced-code-is-not-protected',
    'Before\n```\n# fake heading\n\n\n\n* code item\n```\nAfter',
    'Before\n```\n\n\n# fake heading\n\n- code item\n```\nAfter',
    true,
  ],
  // Tab-leading code inside a fence becomes two spaces (global tab step).
  [
    'fenced-code-tab-indent',
    '```\n\treturn 1;\n```',
    '```\n  return 1;\n```',
    true,
  ],
  // No emphasis conversion anywhere: __, **, _, * and intra-word
  // underscores all pass through (no rule matches mid-line emphasis).
  [
    'emphasis-markers-unchanged',
    'A __bold__ and **strong** word, _italic_ and *emphasis*, snake_case_name and a*b here.',
    'A __bold__ and **strong** word, _italic_ and *emphasis*, snake_case_name and a*b here.',
    true,
  ],
  // A prose line that merely starts with "* " IS rewritten as a list item:
  // the regex cannot tell a bullet from a sentence-initial asterisk.
  [
    'line-start-asterisk-becomes-dash',
    '* Note: this sentence starts with an asterisk and a space.',
    '- Note: this sentence starts with an asterisk and a space.',
    true,
  ],
  // "---"/"***"/"___": the char after the first marker is not whitespace,
  // so no match. "- - -" matches ("- " -> "- ") but is textually unchanged.
  // "* * *" starts with "* " and becomes "- * *" — a spaced asterisk rule
  // is mangled into a list-remnant. No blank lines inserted around rules.
  [
    'horizontal-rule-variants',
    'Above\n\n---\n\n***\n\n___\n\n- - -\n\n* * *\n\nBelow',
    'Above\n\n---\n\n***\n\n___\n\n- - -\n\n- * *\n\nBelow',
    true,
  ],
  // Plain paragraphs: no rule matches, output identical to input.
  [
    'plain-paragraphs-unchanged',
    'First paragraph line one\ncontinued line.\n\nSecond paragraph.',
    'First paragraph line one\ncontinued line.\n\nSecond paragraph.',
    true,
  ],
  // Ordered numbers are never renumbered or respaced (digits are not in
  // the marker class [-*+]).
  [
    'ordered-list-numbers-unchanged',
    '3. third\n4. fourth\n10. tenth',
    '3. third\n4. fourth\n10. tenth',
    true,
  ],
  // Table rows are not padded or aligned; lines start with "|" so no rule
  // matches, and the interior "---" is not at a line start.
  [
    'table-rows-unchanged',
    '| Name | Count |\n| --- | --- |\n| apples | 3 |\n| pears | 12 |',
    '| Name | Count |\n| --- | --- |\n| apples | 3 |\n| pears | 12 |',
    true,
  ],
  // Setext underlines (===== / -----) are not converted to ATX headings,
  // and an HTML line passes through as-is (no rule matches either line).
  [
    'setext-and-html-unchanged',
    'Setext title\n=====\n\n<div>html</div>\n\nBody\n-----',
    'Setext title\n=====\n\n<div>html</div>\n\nBody\n-----',
    true,
  ],
  // CRLF pairs -> LF first, then the normal rules. A browser textarea
  // normalises line endings on fill, so this case is function-level only.
  [
    'crlf-normalised',
    'One\r\n* two\r\n\r\n\r\nNext',
    'One\n- two\n\nNext',
    false,
    'Function-level only: a browser textarea normalises CRLF to LF, so this case is not replayed through the textbox.',
  ],
  // Heading spacing requires 1-6 "#" at column 0 followed by whitespace:
  // "#NoSpace" fails \s, an indented "  # ..." fails ^#. Both stay put and
  // neither triggers spacing on neighbouring lines.
  [
    'heading-needs-space-at-column-zero',
    '#NoSpace heading\nBody\n  # Indented heading\nAfter',
    '#NoSpace heading\nBody\n  # Indented heading\nAfter',
    true,
  ],
  // The final .trim() removes leading blank lines/indent and trailing
  // whitespace at the document edges only.
  [
    'leading-and-trailing-blank-lines-trimmed',
    '\n\n  Hello world  \n\n',
    'Hello world',
    true,
  ],
  // Empty input: every replace is a no-op, split yields [''], join + trim
  // yield ''. Same constant meta, no error.
  ['empty-input', '', '', true],
];

let failures = 0;
const fixture = [];
for (const [name, input, expected, live, note] of cases) {
  const { meta, text } = formatMarkdown(input);
  const ok = text === expected && meta === META;
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} live=${live} meta=${JSON.stringify(meta)} text=${JSON.stringify(text)}`);
  if (!ok) console.log(`  expected text=${JSON.stringify(expected)}`);
  fixture.push({ name, input, live, meta, text, ...(note ? { note } : {}) });
}

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..', '..');
const outPath = path.join(repoRoot, 'tests/fixtures/examples/markdown-formatter/cases.json');
mkdirSync(path.dirname(outPath), { recursive: true });
writeFileSync(outPath, `${JSON.stringify(fixture, null, 2)}\n`, 'utf8');
console.log(`wrote ${fixture.length} fixture cases to tests/fixtures/examples/markdown-formatter/cases.json`);

if (failures) {
  console.error(`${failures} failure(s)`);
  process.exit(1);
}
console.log(`all ${cases.length} cases OK`);
