import { readFileSync } from 'node:fs';
const cases = JSON.parse(readFileSync('tests/fixtures/examples/extract-from-text/cases.json','utf8'));
function run(input, kindInput) {
  const kind = String(kindInput || 'urls');
  const patterns = {
    urls: /https?:\/\/[^\s<>"')\]]+/gi,
    emails: /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi,
    hashtags: /#[a-z0-9_\p{L}]+/giu,
    numbers: /-?\d+(?:\.\d+)?/g,
  };
  const matches = [...new Set(input.match(patterns[kind] ?? patterns.urls) ?? [])];
  return { meta: `Found ${matches.length} unique ${kind} match(es).`, text: matches.join('\n') || '(No matches found)' };
}
let fail=0;
for (const c of cases) {
  const r = run(c.input, c.kind);
  const ok = r.meta===c.meta && r.text===c.text;
  console.log(`${ok?'OK':'FAIL'} ${c.name} kind=${c.kind} meta=${JSON.stringify(r.meta)}`);
  if(!ok){ fail++; console.log(' expected', JSON.stringify({meta:c.meta,text:c.text})); console.log(' got     ', JSON.stringify(r)); }
}
console.log(`total ${cases.length} failures ${fail}`);
if(fail) process.exit(1);
