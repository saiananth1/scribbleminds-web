// Verbatim port of the markdown-toc branch in src/tools/suite/text-suite.ts
// (lines 410-419), dispatched for slug === 'markdown-toc':
//   const headings = [...input.matchAll(/^(#{1,6})\s+(.+)$/gm)];
//   const toc = headings.map((m) => {
//     const depth = m[1].length - 1;
//     const text = m[2].trim();
//     const anchor = text.toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-');
//     return `${'  '.repeat(depth)}- [${text}](#${anchor})`;
//   });
//   return { meta: `${toc.length} heading(s)`, text: toc.join('\n') || '(No Markdown headings found)' };
//
// Read the branch before trusting the registry description ("nested clickable
// GitHub-style anchor links", registry.ts line 3102). As coded:
//  - ATX only: 1-6 hashes at column 0, whitespace after, non-empty text.
//    Setext === / --- headings never match; indented, #NoSpace, 7-hash and
//    empty headings never match. There is NO fence awareness, so a "# comment"
//    inside a fenced code block IS listed.
//  - Nesting is absolute: 2 spaces x (level - 1). A document whose first
//    heading is ## still starts indented by 2 spaces.
//  - The label is the trimmed heading text verbatim: inline **bold**, `code`,
//    [links](urls) and trailing ## all stay in the label.
//  - The anchor lowercases, deletes every char outside [a-z0-9\s-], trims,
//    then collapses each whitespace run to ONE hyphen. So underscores,
//    non-ASCII letters (é, Θ, Cyrillic), emoji and punctuation are deleted;
//    double spaces collapse (GitHub keeps one hyphen per space). There is NO
//    duplicate counter: repeated headings repeat the same anchor (no -1/-2).
// Every expectation below is hand-derived from that logic, then asserted.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

function markdownToc(input) {
  const headings = [...input.matchAll(/^(#{1,6})\s+(.+)$/gm)];
  const toc = headings.map((m) => {
    const depth = m[1].length - 1;
    const text = m[2].trim();
    const anchor = text.toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-');
    return `${'  '.repeat(depth)}- [${text}](#${anchor})`;
  });
  return { meta: `${toc.length} heading(s)`, text: toc.join('\n') || '(No Markdown headings found)' };
}

const workedInput = [
  '# Project Guide',
  'Welcome paragraph.',
  '## Getting Started',
  'Install steps.',
  '### Install on Linux',
  'Run the installer.',
  '## Getting Started',
  'Second walkthrough.',
  "## What's New in v2.0?",
  'Release notes.',
].join('\n');
const workedOutput = [
  '- [Project Guide](#project-guide)',
  '  - [Getting Started](#getting-started)',
  '    - [Install on Linux](#install-on-linux)',
  '  - [Getting Started](#getting-started)',
  "  - [What's New in v2.0?](#whats-new-in-v20)",
].join('\n');
const workedMeta = '5 heading(s)';

const cases = [
  {
    // Worked example: H1 flush left, H2 +2, H3 +4 (absolute). The second
    // "Getting Started" repeats #getting-started verbatim (no dedup), and
    // "What's New in v2.0?" loses the apostrophe and both dots -> v20.
    name: 'worked example: mixed levels 1-3, duplicate heading repeats its anchor, apostrophe and dots stripped',
    live: true,
    input: workedInput,
    expectedText: workedOutput,
    expectedMeta: workedMeta,
  },
  {
    // Mixed levels 1-3 with a return to H1: indent follows level-1 each time.
    name: 'mixed levels 1-3 nesting returns to flush-left at H1',
    live: true,
    input: '# Top\n## Middle\n### Deep\n## Middle Two\n# Top Two',
    expectedText: '- [Top](#top)\n  - [Middle](#middle)\n    - [Deep](#deep)\n  - [Middle Two](#middle-two)\n- [Top Two](#top-two)',
    expectedMeta: '5 heading(s)',
  },
  {
    // All six levels: 0/2/4/6/8/10 spaces. Absolute depth, never relative
    // to the first or shallowest heading seen.
    name: 'all six levels: indent is 2 spaces times (level - 1), absolute',
    live: true,
    input: '# One\n## Two\n### Three\n#### Four\n##### Five\n###### Six',
    expectedText: '- [One](#one)\n  - [Two](#two)\n    - [Three](#three)\n      - [Four](#four)\n        - [Five](#five)\n          - [Six](#six)',
    expectedMeta: '6 heading(s)',
  },
  {
    // First heading is ##: still indented 2 spaces (and its ### child 4),
    // because depth = level - 1 with no rebasing to the first heading.
    name: 'first heading is ##: list still starts indented by 2 spaces',
    live: true,
    input: '## First Section\n### Child Section\n## Second Section',
    expectedText: '  - [First Section](#first-section)\n    - [Child Section](#child-section)\n  - [Second Section](#second-section)',
    expectedMeta: '3 heading(s)',
  },
  {
    // Duplicates: no -1/-2 suffixes at all, and "Install!" collides with
    // "Install" because the ! is stripped before anchoring. All three
    // lines point at #install exactly as coded.
    name: 'duplicate headings: identical anchors repeated, no -1 suffix, punctuation variant collides',
    live: true,
    input: '## Install\n## Install\n## Install!',
    expectedText: '  - [Install](#install)\n  - [Install](#install)\n  - [Install!](#install)',
    expectedMeta: '3 heading(s)',
  },
  {
    // Apostrophes and punctuation are deleted, not hyphenated: What's ->
    // whats, v2.0? -> v20, Don't -> dont, ": FAQ & Help" -> faq-help
    // (the two spaces around & collapse to a single hyphen).
    name: 'punctuation: apostrophes, dots, colon and ampersand deleted, spaces hyphenated',
    live: true,
    input: "## What's New in v2.0?\n## Don't Panic: FAQ & Help",
    expectedText: "  - [What's New in v2.0?](#whats-new-in-v20)\n  - [Don't Panic: FAQ & Help](#dont-panic-faq-help)",
    expectedMeta: '2 heading(s)',
  },
  {
    // Emoji and non-ASCII letters are deleted by [^a-z0-9\s-]: the rocket
    // leaves a leading space that trim removes (no leading hyphen, unlike
    // GitHub's #-launch-day); é and ü vanish mid-word (caf-ber-guide);
    // a Cyrillic-only heading anchors to the empty string.
    name: 'emoji and unicode: rocket deleted with no leading hyphen, accented letters deleted, Cyrillic-only heading gets an empty anchor',
    live: true,
    input: '## 🚀 Launch Day!\n## Café Über Guide\n## Привет мир',
    expectedText: '  - [🚀 Launch Day!](#launch-day)\n  - [Café Über Guide](#caf-ber-guide)\n  - [Привет мир](#)',
    expectedMeta: '3 heading(s)',
  },
  {
    // GitHub's own docs example heading. As coded: apostrophe, underscores
    // and Θ are deleted, so the anchor ends at "letter" with no trailing
    // hyphen or θ. GitHub keeps θ: #...-greek-letter-θ.
    name: "GitHub docs example heading: apostrophe, underscores and Greek Theta deleted from the anchor",
    live: true,
    input: "## This'll be a _Helpful_ Section About the Greek Letter Θ!",
    expectedText: "  - [This'll be a _Helpful_ Section About the Greek Letter Θ!](#thisll-be-a-helpful-section-about-the-greek-letter)",
    expectedMeta: '1 heading(s)',
  },
  {
    // Inline markup stays VERBATIM in the label (only trimmed): backticks,
    // ** and the whole [linked](url) syntax are reprinted. The anchor
    // strips those characters, gluing "linkedhttps://example.com" pieces
    // into linkedhttpsexamplecom.
    name: 'inline code, emphasis and link syntax stay verbatim in the label; anchor strips them',
    live: true,
    input: '## Use `npm install` and **bold** steps\n## A _Helpful_ [linked](https://example.com) heading',
    expectedText: '  - [Use `npm install` and **bold** steps](#use-npm-install-and-bold-steps)\n  - [A _Helpful_ [linked](https://example.com) heading](#a-helpful-linkedhttpsexamplecom-heading)',
    expectedMeta: '2 heading(s)',
  },
  {
    // Underscores are deleted (GitHub keeps them): pre-commit_hook ->
    // pre-commithook. "C++ & Rust:  double  spaces" loses +, & and : and
    // each double space collapses to ONE hyphen (GitHub: #c--rust--...).
    // A spaced hyphen "a - dash" becomes three hyphens from \s+ -> -.
    name: 'underscore deleted, punctuation deleted, whitespace runs collapse to a single hyphen',
    live: true,
    input: '## pre-commit_hook guide\n## C++ & Rust:  double  spaces\n## heading-with-a - dash',
    expectedText: '  - [pre-commit_hook guide](#pre-commithook-guide)\n  - [C++ & Rust:  double  spaces](#c-rust-double-spaces)\n  - [heading-with-a - dash](#heading-with-a---dash)',
    expectedMeta: '3 heading(s)',
  },
  {
    // Setext headings (text underlined with === or ---) never match the
    // ATX-only regex, so only the ## line is listed.
    name: 'setext headings underlined with === and --- are not listed',
    live: true,
    input: 'Setext Title\n============\n\n## ATX Section\n\nAnother Title\n-------------',
    expectedText: '  - [ATX Section](#atx-section)',
    expectedMeta: '1 heading(s)',
  },
  {
    // No fence awareness: the regex scans the raw text, so "# install the
    // tools" and "## also fake" inside a ``` fence are listed as real
    // headings at their hash levels.
    name: 'fenced-code fake headings are included: there is no fence awareness',
    live: true,
    input: '# Real Title\n```sh\n# install the tools\n## also fake\n```\n## Real Section',
    expectedText: '- [Real Title](#real-title)\n- [install the tools](#install-the-tools)\n  - [also fake](#also-fake)\n  - [Real Section](#real-section)',
    expectedMeta: '4 heading(s)',
  },
  {
    // Not headings on their own: #NoSpace (no whitespace after #), a
    // leading-space indented ##, and seven hashes. The two empty lines
    // ("##" then "## ") do NOT simply vanish: \s+ can eat the line break,
    // so the ## match captures the next line's "## " as its text, giving
    // the phantom entry [##](#). Only then does ### Real Heading match.
    name: 'no-space, indented and seven-hash lines do not match; two empty lines fuse into one phantom entry',
    live: true,
    input: '#NoSpace Heading\n ## Indented Heading\n####### Seven Hashes\n##\n## \n### Real Heading',
    expectedText: '  - [##](#)\n    - [Real Heading](#real-heading)',
    expectedMeta: '2 heading(s)',
  },
  {
    // Minimal form of the empty-heading quirk: after "##" the \s+ run
    // consumes the newline itself, so (.+) captures the following line
    // "## Next Section" as this heading's text. The anchor still strips
    // the hashes. An empty heading line therefore swallows the next line
    // instead of being skipped.
    name: 'empty ## line: the whitespace run eats the line break and captures the next line as its text',
    live: true,
    input: '##\n## Next Section\n### Real Heading',
    expectedText: '  - [## Next Section](#next-section)\n    - [Real Heading](#real-heading)',
    expectedMeta: '2 heading(s)',
  },
  {
    // Trailing hashes are NOT stripped as a closing sequence: the label
    // keeps "Title ##" and "Closed ###" (trim only removes outer spaces),
    // while the anchor deletes the # characters anyway.
    name: 'trailing hashes stay in the label but are deleted from the anchor',
    live: true,
    input: '## Title ##\n## Title##\n### Closed ###   ',
    expectedText: '  - [Title ##](#title)\n  - [Title##](#title)\n    - [Closed ###](#closed)',
    expectedMeta: '3 heading(s)',
  },
  {
    // Empty document: matchAll finds nothing, join is '', so the fallback
    // text prints with a 0 count. No error branch exists.
    name: 'empty document: fallback text and 0 heading(s)',
    live: true,
    input: '',
    expectedText: '(No Markdown headings found)',
    expectedMeta: '0 heading(s)',
  },
  {
    // Paragraphs with no heading lines: same fallback text and count.
    name: 'no headings: fallback text and 0 heading(s)',
    live: true,
    input: 'Just a paragraph.\nAnother line without hashes.',
    expectedText: '(No Markdown headings found)',
    expectedMeta: '0 heading(s)',
  },
  {
    // Punctuation-only heading: text "!!!" survives as the label, but the
    // anchor strips every character, leaving an empty fragment (#).
    name: 'punctuation-only heading: label kept, anchor empty',
    live: true,
    input: '## !!!\n## Real Section',
    expectedText: '  - [!!!](#)\n  - [Real Section](#real-section)',
    expectedMeta: '2 heading(s)',
  },
  {
    // \s+ after the hashes accepts several spaces or a tab; the label is
    // trimmed at both ends only, so inner triple spaces stay in the label
    // but collapse to one hyphen in the anchor.
    name: 'extra spaces and a tab after the hashes still match; label trimmed at the ends only',
    live: true,
    input: '##   Spaced   Out   \n##\tTabbed Heading',
    expectedText: '  - [Spaced   Out](#spaced-out)\n  - [Tabbed Heading](#tabbed-heading)',
    expectedMeta: '2 heading(s)',
  },
  {
    // CRLF at function level: . in the regex also matches \r, so the
    // capture ends with \r, but trim() removes it from text (and the
    // anchor pipeline trims again), giving the same TOC as LF.
    // live:false because a textarea normalises line endings to LF before
    // the processor sees them; this case pins the function-level rule.
    name: 'CRLF headings give the same TOC as LF (function level only)',
    live: false,
    input: '# Title\r\n## Section\r\n',
    expectedText: '- [Title](#title)\n  - [Section](#section)',
    expectedMeta: '2 heading(s)',
  },
];

for (const entry of cases) {
  const got = markdownToc(entry.input);
  assert.strictEqual(got.text, entry.expectedText, `${entry.name} — text`);
  assert.strictEqual(got.meta, entry.expectedMeta, `${entry.name} — meta`);
  console.log(`\n=== ${entry.name} ===`);
  console.log('input JSON:', JSON.stringify(entry.input));
  console.log('output meta:', got.meta);
  console.log('output text JSON:', JSON.stringify(got.text));
}

const book = {
  source: 'src/tools/suite/text-suite.ts markdown-toc branch (lines 410-419), replicated verbatim in .scratch/markdown-toc-probe/probe.mjs',
  workedInput,
  workedOutput,
  workedMeta,
  cases,
};
const outPath = fileURLToPath(new URL('../../tests/fixtures/examples/markdown-toc/cases.json', import.meta.url));
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, `${JSON.stringify(book, null, 2)}\n`);
console.log(`\nWrote ${outPath} (${cases.length} cases)`);
