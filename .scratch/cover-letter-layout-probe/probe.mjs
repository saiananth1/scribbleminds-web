// Probe for cover-letter-layout (src/tools/suite/social-suite.ts lines 175-196).
// Replicates the assembly verbatim, with `today` injected so outputs are
// deterministic. In the real code today = new Date().toISOString().slice(0,10)
// (UTC YYYY-MM-DD). Also runs one live-date case to confirm that format.
import { writeFileSync } from 'node:fs';

function formatCoverLetter(values, today) {
  const input = String(values.input || '');
  const name = String(values.name || '');
  const recipient = String(values.recipient || 'Hiring Manager');
  const body = input || 'I am excited to apply for the Product Engineer role...';
  const doc = [
    name,
    today,
    '',
    `Dear ${recipient},`,
    '',
    body.trim(),
    '',
    'Sincerely,',
    name,
  ].join('\n');
  return {
    meta: 'Formatted printable cover letter (use Print / Save as PDF).',
    document: doc,
    downloads: [{ filename: 'cover-letter.txt', type: 'text/plain', content: doc }],
  };
}

const FIXED = '2026-05-20';

const cases = {
  full: {
    values: {
      name: 'Jordan Patel',
      recipient: 'Ms Amara Okafor',
      input: 'I am applying for the Senior Product Engineer role. Over four years I have built offline-first reporting tools used by 12,000 clinic staff, cutting monthly reporting time from two days to three hours.',
    },
    today: FIXED,
  },
  minimalDefaults: {
    values: { name: '', recipient: '', input: '' },
    today: FIXED,
  },
  multiParagraph: {
    values: {
      name: 'Jordan Patel',
      recipient: 'Hiring Manager at Brightpath Analytics',
      input: '\n  I am writing to apply for the Senior Product Designer role at Brightpath Analytics.\n\nOver six years I have shipped offline-first analytics dashboards used by 40,000 clinicians, improving task completion by 32 percent.\n\nI would welcome the chance to discuss how that work fits your team.\n  ',
    },
    today: FIXED,
  },
  whitespaceBody: {
    values: { name: 'Ana Sousa', recipient: 'Porto Studio Team', input: '   \n  ' },
    today: FIXED,
  },
  whitespaceRecipientAndName: {
    values: { name: '  Ana Sousa  ', recipient: ' ', input: 'Short body line.' },
    today: FIXED,
  },
  htmlChars: {
    values: {
      name: 'Sam <b>Lee</b> & "Co"',
      recipient: 'Team <Lead>',
      input: 'Body with <script>alert(1)</script> & ampersands stays verbatim in the .txt.',
    },
    today: FIXED,
  },
  liveDate: {
    values: { name: 'Live Date', recipient: 'Hiring Manager', input: 'Body.' },
    today: new Date().toISOString().slice(0, 10),
  },
};

const results = {};
for (const [key, c] of Object.entries(cases)) {
  const out = formatCoverLetter(c.values, c.today);
  results[key] = out;
  console.log(`===== ${key} (today=${c.today}) =====`);
  console.log(JSON.stringify(out));
  console.log('--- document ---');
  console.log(out.document);
  console.log('--- lines (JSON) ---');
  console.log(JSON.stringify(out.document.split('\n')));
  console.log(`bytes(utf8)=${new TextEncoder().encode(out.document).length} download=${out.downloads[0].filename} type=${out.downloads[0].type} meta=${out.meta}`);
  console.log('');
}

// Assertions
const assert = (cond, msg) => { if (!cond) throw new Error(`ASSERT FAIL: ${msg}`); };

// Full: exact line order
assert(results.full.document === [
  'Jordan Patel',
  '2026-05-20',
  '',
  'Dear Ms Amara Okafor,',
  '',
  'I am applying for the Senior Product Engineer role. Over four years I have built offline-first reporting tools used by 12,000 clinic staff, cutting monthly reporting time from two days to three hours.',
  '',
  'Sincerely,',
  'Jordan Patel',
].join('\n'), 'full doc');

// Minimal/defaults: empty name lines, Hiring Manager fallback, default body
assert(results.minimalDefaults.document === [
  '',
  '2026-05-20',
  '',
  'Dear Hiring Manager,',
  '',
  'I am excited to apply for the Product Engineer role...',
  '',
  'Sincerely,',
  '',
].join('\n'), 'minimal doc (leading/trailing blank name lines)');

// Multi-paragraph: outer trim only, internal blank lines preserved
assert(results.multiParagraph.document.includes(
  'I am writing to apply for the Senior Product Designer role at Brightpath Analytics.\n\nOver six years I have shipped offline-first analytics dashboards used by 40,000 clinicians, improving task completion by 32 percent.\n\nI would welcome the chance to discuss how that work fits your team.',
), 'multi-paragraph internal blanks preserved, outer trimmed');

// Whitespace body is truthy -> trim to '' -> three consecutive blank lines region
assert(results.whitespaceBody.document === [
  'Ana Sousa', '2026-05-20', '', 'Dear Porto Studio Team,', '', '', '', 'Sincerely,', 'Ana Sousa',
].join('\n'), 'whitespace body trims to empty block');

// Whitespace recipient is truthy -> no fallback; name is NOT trimmed
assert(results.whitespaceRecipientAndName.document.split('\n')[0] === '  Ana Sousa  ', 'name not trimmed (head)');
assert(results.whitespaceRecipientAndName.document.split('\n').at(-1) === '  Ana Sousa  ', 'name not trimmed (tail)');
assert(results.whitespaceRecipientAndName.document.includes('Dear  ,'), 'whitespace recipient kept verbatim');

// HTML chars preserved verbatim in document/download text
assert(results.htmlChars.document.includes('<script>alert(1)</script>'), 'html chars verbatim in txt');

// Live date format (case today is line 2 of the document)
assert(/^\d{4}-\d{2}-\d{2}$/.test(results.liveDate.document.split('\n')[1]), 'live date YYYY-MM-DD');

// Every case: download content identical to document, fixed filename/meta
for (const [k, out] of Object.entries(results)) {
  assert(out.downloads[0].filename === 'cover-letter.txt', `${k} filename`);
  assert(out.downloads[0].content === out.document, `${k} download == document`);
  assert(out.meta === 'Formatted printable cover letter (use Print / Save as PDF).', `${k} meta`);
}

writeFileSync(new URL('./probe-results.json', import.meta.url), JSON.stringify(results, null, 2) + '\n');
writeFileSync(new URL('./full.txt', import.meta.url), results.full.document);
writeFileSync(new URL('./minimal-defaults.txt', import.meta.url), results.minimalDefaults.document);
writeFileSync(new URL('./multi-paragraph.txt', import.meta.url), results.multiParagraph.document);
console.log('ALL ASSERTIONS PASS');
console.log(`full bytes=${new TextEncoder().encode(results.full.document).length}`);
