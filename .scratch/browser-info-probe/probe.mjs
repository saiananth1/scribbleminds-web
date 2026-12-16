// Code-based probe (no local server was running at http://127.0.0.1:49995,
// so no headless-browser replay was run). Extracts the browser-info row
// labels and value expressions from the processor branch in
// src/tools/suite/dev-extras.ts (lines 101-125 at time of writing).
import { readFile } from 'node:fs/promises';

const src = await readFile(new URL('../../src/tools/suite/dev-extras.ts', import.meta.url), 'utf8');
const branch = src.slice(src.indexOf("slug === 'browser-info'"), src.indexOf("slug === 'viewport-calculator'"));
const rows = [...branch.matchAll(/\['([^']+)',\s*([^,\]]+?)(?:,|\])/g)]
  .map((m) => ({ label: m[1], expression: m[2].trim() }))
  .filter((r) => r.label !== 'Property');
console.log(`browser-info branch rows (${rows.length}):`);
for (const r of rows) console.log(`- ${r.label} <= ${r.expression.slice(0, 110)}`);
const forbidden = ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'localStorage', 'sessionStorage', 'getHighEntropyValues', 'doNotTrack', 'brands', 'gpu.getContext'];
// 'brands'/'mobile' appear only in the type cast; check actual value reads instead.
const reads = [...branch.matchAll(/userAgentData\?\.\s*(\w+)/g)].map((m) => m[1]);
console.log(`userAgentData reads in branch: ${reads.join(', ') || '(type only)'}`);
for (const token of ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'localStorage', 'sessionStorage', 'getHighEntropyValues', 'doNotTrack', 'navigator.connection', 'getParameter', 'downloads:']) {
  console.log(`${token} present in branch: ${branch.includes(token)}`);
}
console.log(`labels: ${JSON.stringify(rows.map((r) => r.label))}`);
