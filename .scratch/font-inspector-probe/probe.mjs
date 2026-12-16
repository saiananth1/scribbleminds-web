// Plain-JS replication of the font-inspector branch in
// src/tools/suite/design-extras.ts (lines 213-233), reached from
// src/tools/suite/design-suite.ts line 5. Registry (registry.ts line 3994):
// slug font-inspector, title/action "Font", ONE text field id "input"
// (label "Input text" via FIELD_LABELS_JELLY), liveRun defaults true.
// There is NO file field, NO sfnt/TTF/OTF parser, NO opentype.js/fontkit
// dependency (package.json has none): the input is a CSS font-family
// stack typed as text.
//
// Equivalence: split/trim/quote-strip/filter, the 12-entry generic set
// (lower-case compare), Kind labels, meta pluralisation, and the output
// text quoting rule are copied verbatim. The only browser-only piece is
// document.fonts.check(`16px "<family>"`) for named families. Node has no
// document, so the probe injects four check modes and records the rows
// for each, keeping every other column identical:
//   checkTrue   -> named rows read "yes (document.fonts)"
//   checkFalse  -> named rows read "not detected"
//   checkThrows -> named rows read "unknown" (processor catch)
//   fontsAbsent -> named rows keep "—" ('fonts' in document is false)
// Generic rows read "—" in every mode because the check is skipped.
// Live replay in the Playwright spec therefore asserts Family/Kind,
// meta and text exactly, generic Loaded exactly, and named Loaded only
// as one of the coded outcomes.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

function makeCheck(mode) {
  if (mode === 'fontsAbsent') return null; // sentinel: no 'fonts' key
  if (mode === 'checkTrue') return () => true;
  if (mode === 'checkFalse') return () => false;
  if (mode === 'checkThrows') return () => { throw new Error('check failed'); };
  throw new Error(`unknown mode ${mode}`);
}
const hasFonts = (mode) => mode !== 'fontsAbsent';

function fontInspector(values, mode = 'checkTrue') {
  const check = makeCheck(mode);
  const docHasFonts = hasFonts(mode);
  const stack = String(values.input || values.fontFamily || '').trim();
  if (!stack) throw new Error('Enter a CSS font-family stack.');
  const families = stack.split(',').map((f) => f.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
  const generic = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'emoji', 'math', 'fangsong']);
  const rows = [['Family', 'Kind', 'Loaded in this tab?']];
  for (const fam of families) {
    const isGeneric = generic.has(fam.toLowerCase());
    let loaded = '—';
    try {
      if (!isGeneric && docHasFonts) loaded = check(`16px "${fam}"`) ? 'yes (document.fonts)' : 'not detected';
    } catch { loaded = 'unknown'; }
    rows.push([fam, isGeneric ? 'generic fallback' : 'named family', loaded]);
  }
  return {
    meta: `${families.length} entr${families.length === 1 ? 'y' : 'ies'} in the stack.`,
    rows,
    familyKind: rows.slice(1).map(([f, k]) => [f, k]),
    text: `font-family: ${families.map((f) => (/[\s]/.test(f) && !generic.has(f.toLowerCase()) ? `"${f}"` : f)).join(', ')};`,
    format: 'code',
  };
}

const liveCases = [
  { name: 'worked generic-only stack', input: 'serif, sans-serif, monospace' },
  { name: 'worked named serif stack', input: `'Playfair Display', Georgia, 'Times New Roman', serif` },
  { name: 'single named entry', input: 'Georgia' },
  { name: 'quoted single word and upper-case generics', input: `"Inter", SYSTEM-UI, Sans-Serif` },
  { name: 'empty segments and trailing comma dropped', input: `Georgia,, 'Times New Roman', , serif,` },
  { name: 'comma inside quotes splits anyway', input: `'Font, With Comma', serif` },
  { name: 'comma only gives zero entries', input: ',' },
];

const probeOnlyCases = [
  { name: 'all twelve coded generics', input: 'serif, sans-serif, monospace, cursive, fantasy, system-ui, ui-serif, ui-sans-serif, ui-monospace, emoji, math, fangsong' },
  { name: 'duplicates kept', input: 'Georgia, Georgia, serif' },
  { name: 'mismatched quotes stripped independently', input: `'Georgia", serif` },
  { name: 'spaces inside quotes kept', input: `" Georgia ", serif` },
  { name: 'repeated spaces inside a name kept', input: `'Times   New   Roman', serif` },
  { name: 'quoted generic unquoted in output', input: `'serif', Georgia` },
  { name: 'fontFamily fallback at processor level', values: { input: '', fontFamily: 'Georgia, serif' } },
];

function runCase(c) {
  const values = c.values ?? { input: c.input };
  const base = fontInspector(values, 'checkTrue');
  return {
    name: c.name,
    input: c.input ?? values.input ?? '',
    ...(c.values ? { values: c.values } : {}),
    meta: base.meta,
    text: base.text,
    familyKind: base.familyKind,
    rowsCheckTrue: base.rows,
    rowsCheckFalse: fontInspector(values, 'checkFalse').rows,
    rowsCheckThrows: fontInspector(values, 'checkThrows').rows,
    rowsFontsAbsent: fontInspector(values, 'fontsAbsent').rows,
  };
}

const cases = liveCases.map(runCase);
const probeOnlyList = probeOnlyCases.map(runCase);

let emptyError = null;
let whitespaceError = null;
try { fontInspector({ input: '' }); } catch (e) { emptyError = e.message; }
try { fontInspector({ input: '   ' }); } catch (e) { whitespaceError = e.message; }

const book = {
  source: 'src/tools/suite/design-extras.ts lines 213-233 (font-inspector branch); registry.ts line 3994',
  equivalence: 'Node probe replicates split/trim/quote-strip/filter, generic set, Kind, meta and text quoting verbatim. document.fonts.check is injected per mode (checkTrue/checkFalse/checkThrows/fontsAbsent); generic rows are "—" in all modes.',
  noFileInput: true,
  genericSet: ['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'emoji', 'math', 'fangsong'],
  cases,
  probeOnly: {
    cases: probeOnlyList,
    emptyError,
    whitespaceError,
  },
};

const outPath = fileURLToPath(new URL('../../tests/fixtures/examples/font-inspector/cases.json', import.meta.url));
writeFileSync(outPath, JSON.stringify(book, null, 2) + '\n');
console.log(JSON.stringify(book, null, 2));
