// Plain-JS replication of src/tools/suite/text-suite.ts lines 357-361 (line-numbers)
// const lines = input.split(/\r?\n/);
// const pad = String(lines.length).length;
// return lines.map((l, i) => `${String(i + 1).padStart(pad, ' ')}  ${l}`).join('\n')
function numberLines(input) {
  const lines = input.split(/\r?\n/);
  const pad = String(lines.length).length;
  return lines.map((l, i) => `${String(i + 1).padStart(pad, ' ')}  ${l}`).join('\n');
}

function show(label, input) {
  const out = numberLines(input);
  console.log(`\n=== ${label} ===`);
  console.log('input JSON:', JSON.stringify(input));
  console.log('output JSON:', JSON.stringify(out));
  console.log('output lines:');
  out.split('\n').forEach((l, i) => console.log(`  [${i}] ${JSON.stringify(l)}`));
}

// Fixed case A: blank lines + whitespace-only line, LF (used in landing worked example, trimmed version below)
const caseA = [
  'const offline = true;',
  '',
  '  export const ready = offline;',
  '   ',
  'console.log(ready);',
].join('\n');
show('A blank + whitespace-only + indented (5 lines, pad 1)', caseA);

// Fixed case B: CRLF input
show('B CRLF (3 lines)', 'alpha\r\n\r\nbeta\r\ngamma');

// Fixed case C: 12 lines -> pad width 2, leading space on 1-9
const caseC = Array.from({ length: 12 }, (_, i) => `Item ${i + 1}`).join('\n');
show('C twelve lines (pad 2)', caseC);

// Edge cases derived directly from split logic
show('empty string', '');
show('single line, no newline', 'only line');
show('trailing newline', 'first\n');
show('leading blank line', '\nsecond');
show('already-numbered input is not stripped', '1. first\n2. second');
show('lone CR is not a line break (split is /\\r?\\n/)', 'alpha\rbeta\ngamma');
show('tab and trailing spaces preserved after prefix', '\tindented\ntrailing   ');
show('100 lines pad width 3 (first/last only in print)', Array.from({ length: 100 }, (_, i) => `Row ${i + 1}`).join('\n'));
