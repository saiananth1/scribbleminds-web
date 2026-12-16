// Probe for gitignore-generator.
//
// Equivalence: this file copies the TEMPLATES record and the lookup logic
// verbatim from src/tools/suite/dev-suite.ts (gitignore-generator branch,
// lines 682-691) and the option values/initial from
// src/tools/suite/registry.ts (gitignore-generator spec, lines 2887-2897).
// The TypeScript processor cannot be imported directly by Node, so the data
// and logic are reproduced here in plain JS. The Playwright spec
// (tests/gitignore-generator-landing.spec.ts) replays the same selections
// through the real workbench UI as the live proof.

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

// --- verbatim from dev-suite.ts -------------------------------------------
function generate(values) {
  const stack = String(values.stack || 'node');
  const TEMPLATES = {
    node: 'node_modules/\ndist/\n.astro/\n.env\n.env.*\n*.log\n.DS_Store\n',
    python: '__pycache__/\n*.py[cod]\n.venv/\nvenv/\ndist/\n.env\n.pytest_cache/\n',
    go: 'bin/\n*.exe\n*.test\n*.out\nvendor/\n.env\n',
    rust: 'target/\nCargo.lock\n**/*.rs.bk\n.env\n',
  };
  return { meta: `.gitignore template (${stack})`, text: TEMPLATES[stack] ?? TEMPLATES.node, format: 'code' };
}
// --- end verbatim ---------------------------------------------------------

// Option values + initial from registry.ts, in registry order.
const OPTIONS = ['node', 'python', 'rust', 'go', 'java', 'macos'];
const DEFINED = ['node', 'python', 'go', 'rust']; // keys present in TEMPLATES

function linesOf(text) {
  return text.split('\n').filter((line) => line.length > 0);
}

const report = { initial: 'node', options: OPTIONS, definedTemplates: DEFINED, results: {} };

for (const stack of OPTIONS) {
  const { meta, text } = generate({ stack });
  const lines = linesOf(text);
  report.results[stack] = {
    meta,
    defined: DEFINED.includes(stack),
    fallbackToNode: !DEFINED.includes(stack),
    patternLineCount: lines.length,
    charCount: text.length,
    endsWithNewline: text.endsWith('\n'),
    splitPartCount: text.split('\n').length,
    interiorBlankLineCount: text.split('\n').slice(0, -1).filter((l) => l === '').length,
    commentLineCount: lines.filter((l) => l.startsWith('#')).length,
    negationLineCount: lines.filter((l) => l.startsWith('!')).length,
    duplicateLinesWithin: lines.filter((l, i) => lines.indexOf(l) !== i),
    lines,
  };
}

// Default (no stack value) matches the registry initial 'node'.
report.results['(no stack value)'] = {
  meta: generate({}).meta,
  patternLineCount: linesOf(generate({}).text).length,
  lines: linesOf(generate({}).text),
};

// Manual combination outside the tool: node + python pasted together.
const manualCombo = [...linesOf(generate({ stack: 'node' }).text), ...linesOf(generate({ stack: 'python' }).text)];
report.manualNodePlusPython = {
  totalLines: manualCombo.length,
  uniqueLines: [...new Set(manualCombo)].length,
  duplicatedLines: manualCombo.filter((l, i) => manualCombo.indexOf(l) !== i),
};

mkdirSync(join(here, 'samples'), { recursive: true });
for (const stack of DEFINED) {
  writeFileSync(join(here, 'samples', `${stack}.gitignore`), generate({ stack }).text);
}
writeFileSync(join(here, 'report.json'), JSON.stringify(report, null, 2) + '\n');

console.log(JSON.stringify(report, null, 2));
console.log('\n--- sample: python ---');
process.stdout.write(generate({ stack: 'python' }).text);
console.log('--- end python ---');
console.log('manual node+python:', JSON.stringify(report.manualNodePlusPython));
