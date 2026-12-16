// Verbatim port of the markdown-diff branch in src/tools/suite/text-extras.ts
// (lines 175-202). The real branch is NOT a line diff and NOT LCS/Myers:
// it groups non-blank lines under ATX heading text, compares each named
// section's joined lines for equality, and prints only non-Unchanged
// sections. Every expectation below is hand-derived from that logic before
// running (see per-case comments), then asserted against this port.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';

function markdownDiff(values) {
  const left = String(values.left || '').split(/\r?\n/);
  const right = String(values.right || '').split(/\r?\n/);
  const section = (arr) => {
    const map = new Map();
    let current = '';
    for (const line of arr) {
      const h = /^(#{1,6})\s+(.+)$/.exec(line);
      if (h) current = h[2].trim();
      if (!map.has(current)) map.set(current, []);
      if (line.trim()) map.get(current).push(line);
    }
    return map;
  };
  const a = section(left);
  const b = section(right);
  const keys = [...new Set([...a.keys(), ...b.keys()])];
  const rows = [['Section', 'Status']];
  const detail = [];
  for (const key of keys) {
    const la = (a.get(key) ?? []).join('\n');
    const lb = (b.get(key) ?? []).join('\n');
    const status = !a.has(key) ? 'Added' : !b.has(key) ? 'Removed' : la === lb ? 'Unchanged' : 'Changed';
    if (key) rows.push([key, status]);
    if (status !== 'Unchanged') detail.push(`## ${key || '(preamble)'} — ${status}\n${status === 'Removed' ? la : lb}`);
  }
  return { meta: `${rows.length - 1} Markdown section(s) compared.`, rows, text: detail.join('\n\n') || 'No section differences.' };
}

const cases = [
  {
    // Identical: one named section, joined lines equal -> Unchanged row,
    // no detail blocks, so the fallback text prints.
    name: 'identical documents: one Unchanged section, fallback text',
    live: true,
    left: '# Notes\nAlpha line.\nBeta line.',
    right: '# Notes\nAlpha line.\nBeta line.',
    expectedText: 'No section differences.',
    expectedMeta: '1 Markdown section(s) compared.',
    expectedRows: [['Section', 'Status'], ['Notes', 'Unchanged']],
  },
  {
    // One line changed: the whole section's joined lines differ, so the
    // section is Changed and the detail block repeats the ENTIRE new
    // section (heading line included), not just the edited line.
    name: 'one line changed: whole new section printed under a Changed header',
    live: true,
    left: '# Notes\nAlpha line.\nBeta line.',
    right: '# Notes\nAlpha line.\nBeta changed.',
    expectedText: '## Notes — Changed\n# Notes\nAlpha line.\nBeta changed.',
    expectedMeta: '1 Markdown section(s) compared.',
    expectedRows: [['Section', 'Status'], ['Notes', 'Changed']],
  },
  {
    // Line added inside a section: same Changed outcome; detail shows the
    // new (right) section, which is where the added line sits.
    name: 'line added: section Changed, detail shows the right side',
    live: true,
    left: '# Notes\nAlpha line.',
    right: '# Notes\nAlpha line.\nBeta line.',
    expectedText: '## Notes — Changed\n# Notes\nAlpha line.\nBeta line.',
    expectedMeta: '1 Markdown section(s) compared.',
    expectedRows: [['Section', 'Status'], ['Notes', 'Changed']],
  },
  {
    // Line removed: section is still Changed (not Removed — Removed is only
    // for a heading present on one side only), and because status is not
    // Removed the detail prints lb, the RIGHT side, so the removed line
    // "Beta line." appears nowhere in the output.
    name: 'line removed: section Changed and the removed line is absent from detail',
    live: true,
    left: '# Notes\nAlpha line.\nBeta line.',
    right: '# Notes\nAlpha line.',
    expectedText: '## Notes — Changed\n# Notes\nAlpha line.',
    expectedMeta: '1 Markdown section(s) compared.',
    expectedRows: [['Section', 'Status'], ['Notes', 'Changed']],
  },
  {
    // Moved line (Gamma moves from last to first inside Notes).
    // Independent derivation, NOT LCS/Myers: this branch has no LCS and no
    // edit script. section() preserves line order, so the joined section
    // strings differ ("# Notes\nAlpha...\nBeta...\nGamma..." vs
    // "# Notes\nGamma...\nAlpha...\nBeta...") and the verdict is a plain
    // Changed for the whole section. A true line diff (LCS/Myers) would
    // mark Gamma as one removal plus one addition; this code marks
    // nothing line-by-line — the detail is the entire new section.
    name: 'moved line within a section: whole section Changed, no move marking',
    live: true,
    left: '# Notes\nAlpha line.\nBeta line.\nGamma line.',
    right: '# Notes\nGamma line.\nAlpha line.\nBeta line.',
    expectedText: '## Notes — Changed\n# Notes\nGamma line.\nAlpha line.\nBeta line.',
    expectedMeta: '1 Markdown section(s) compared.',
    expectedRows: [['Section', 'Status'], ['Notes', 'Changed']],
  },
  {
    // Blank-line insertion: section() only pushes lines with
    // line.trim() !== '', so the inserted blank line never enters either
    // side's section content -> Unchanged.
    name: 'blank-line insertion inside a section is ignored',
    live: true,
    left: '# Notes\nAlpha line.\nBeta line.',
    right: '# Notes\nAlpha line.\n\nBeta line.',
    expectedText: 'No section differences.',
    expectedMeta: '1 Markdown section(s) compared.',
    expectedRows: [['Section', 'Status'], ['Notes', 'Unchanged']],
  },
  {
    // Trailing newline: split(/\r?\n/) on "...Alpha line.\n" yields a final
    // '' part, but that part is blank and section() drops it, so the
    // trailing break changes nothing.
    name: 'trailing newline difference is ignored',
    live: true,
    left: '# Notes\nAlpha line.',
    right: '# Notes\nAlpha line.\n',
    expectedText: 'No section differences.',
    expectedMeta: '1 Markdown section(s) compared.',
    expectedRows: [['Section', 'Status'], ['Notes', 'Unchanged']],
  },
  {
    // Empty left: ''.split(/\r?\n/) is [''], so the left map is { '': [] }.
    // The right starts with a heading, so its map has no '' key. The union
    // starts with '' -> Removed (in a, not in b) with la '', giving a
    // preamble detail block that ends right after the newline. '' is
    // falsy, so no row is pushed for it (meta counts rows only). Notes is
    // Added. Joined detail therefore has "\n" (end of block 1) + "\n\n"
    // separator = three newlines before the Notes header.
    name: 'empty left: preamble Removed with empty body, heading section Added',
    live: true,
    left: '',
    right: '# Notes\nAlpha line.',
    expectedText: '## (preamble) — Removed\n\n\n## Notes — Added\n# Notes\nAlpha line.',
    expectedMeta: '1 Markdown section(s) compared.',
    expectedRows: [['Section', 'Status'], ['Notes', 'Added']],
  },
  {
    // Empty both: both maps are { '': [] }, la === lb === '' -> Unchanged,
    // no named rows, meta counts 0, fallback text.
    name: 'empty both sides: 0 sections compared, fallback text',
    live: true,
    left: '',
    right: '',
    expectedText: 'No section differences.',
    expectedMeta: '0 Markdown section(s) compared.',
    expectedRows: [['Section', 'Status']],
  },
  {
    // Heading change: the section KEY is the heading text, so "# Old title"
    // -> "# New title" removes one key and adds another. Order follows the
    // union: left keys first (Old title), then right-only keys (New title).
    name: 'heading text change: old section Removed, new section Added',
    live: true,
    left: '# Old title\nAlpha line.',
    right: '# New title\nAlpha line.',
    expectedText: '## Old title — Removed\n# Old title\nAlpha line.\n\n## New title — Added\n# New title\nAlpha line.',
    expectedMeta: '2 Markdown section(s) compared.',
    expectedRows: [['Section', 'Status'], ['Old title', 'Removed'], ['New title', 'Added']],
  },
  {
    // Heading LEVEL change only: same trimmed heading text 'Title', so the
    // same key; but the heading line itself is stored verbatim in the
    // section content, so '# Title' vs '## Title' makes it Changed.
    name: 'heading level change with same text: section Changed',
    live: true,
    left: '# Title\nAlpha line.',
    right: '## Title\nAlpha line.',
    expectedText: '## Title — Changed\n## Title\nAlpha line.',
    expectedMeta: '1 Markdown section(s) compared.',
    expectedRows: [['Section', 'Status'], ['Title', 'Changed']],
  },
  {
    // No headings at all: everything lands in the '' preamble key. A change
    // there still produces a detail block, but '' pushes no row, so meta
    // reports 0 sections compared even though detail is non-empty.
    name: 'preamble-only change: detail printed but meta counts 0 sections',
    live: true,
    left: 'Alpha line.\nBeta line.',
    right: 'Alpha line.\nBeta changed.',
    expectedText: '## (preamble) — Changed\nAlpha line.\nBeta changed.',
    expectedMeta: '0 Markdown section(s) compared.',
    expectedRows: [['Section', 'Status']],
  },
  {
    // CRLF vs LF at function level: split(/\r?\n/) consumes CRLF as one
    // break, so both sides produce identical sections -> Unchanged.
    // live:false because a textarea normalises line endings to LF before
    // the processor sees them; this case pins the function-level rule.
    name: 'CRLF on the left matches LF on the right (function level only)',
    live: false,
    left: '# Notes\r\nAlpha line.',
    right: '# Notes\nAlpha line.',
    expectedText: 'No section differences.',
    expectedMeta: '1 Markdown section(s) compared.',
    expectedRows: [['Section', 'Status'], ['Notes', 'Unchanged']],
  },
];

// Worked example for the guide: Guide draft and Usage unchanged, Install
// changed, Changelog added. Keys in union order: Guide draft, Install,
// Usage (left order), then Changelog (right-only).
const workedLeft = '# Guide draft\nIntro line stays.\n## Install\nRun install first.\n## Usage\nPress Run.';
const workedRight = '# Guide draft\nIntro line stays.\n## Install\nRun install second.\n## Usage\nPress Run.\n## Changelog\nNew section.';
const worked = markdownDiff({ left: workedLeft, right: workedRight });
const workedOutput = '## Install — Changed\n## Install\nRun install second.\n\n## Changelog — Added\n## Changelog\nNew section.';
const workedMeta = '4 Markdown section(s) compared.';
const workedRows = [
  ['Section', 'Status'],
  ['Guide draft', 'Unchanged'],
  ['Install', 'Changed'],
  ['Usage', 'Unchanged'],
  ['Changelog', 'Added'],
];
assert.equal(worked.text, workedOutput, 'worked text');
assert.equal(worked.meta, workedMeta, 'worked meta');
assert.deepEqual(worked.rows, workedRows, 'worked rows');
cases.push({
  name: 'worked example: one Changed and one Added section among Unchanged ones',
  live: true,
  left: workedLeft,
  right: workedRight,
  expectedText: workedOutput,
  expectedMeta: workedMeta,
  expectedRows: workedRows,
});

for (const c of cases) {
  const got = markdownDiff({ left: c.left, right: c.right });
  assert.equal(got.text, c.expectedText, `${c.name}: text`);
  assert.equal(got.meta, c.expectedMeta, `${c.name}: meta`);
  assert.deepEqual(got.rows, c.expectedRows, `${c.name}: rows`);
  console.log(`ok ${c.live ? 'live' : 'fn-only'}  ${c.name}`);
  console.log(`   meta: ${JSON.stringify(got.meta)}`);
  console.log(`   text: ${JSON.stringify(got.text)}`);
}

const book = {
  source: 'src/tools/suite/text-extras.ts markdown-diff branch (lines 175-202), replicated verbatim in .scratch/markdown-diff-probe/probe.mjs',
  workedLeft,
  workedRight,
  workedOutput,
  workedMeta,
  workedRows,
  cases,
};
mkdirSync(new URL('../../tests/fixtures/examples/markdown-diff/', import.meta.url), { recursive: true });
writeFileSync(new URL('../../tests/fixtures/examples/markdown-diff/cases.json', import.meta.url), JSON.stringify(book, null, 2) + '\n');
console.log(`\n${cases.length} cases passed; wrote tests/fixtures/examples/markdown-diff/cases.json`);
