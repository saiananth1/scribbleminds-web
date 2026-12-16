// Probe replicating the javascript-playground branch of
// src/tools/suite/dev-extras.ts (processDevExtras, slug ===
// 'javascript-playground', lines 233-256) exactly:
//
//   const code = input;                                            // line 234
//   const logs: string[] = [];                                     // line 235
//   const fmtVal = (v: unknown): string => {                       // lines 236-239
//     if (typeof v === 'string') return v;
//     try { return JSON.stringify(v, null, 2) ?? String(v); } catch { return String(v); }
//   };
//   const fakeConsole = {                                          // lines 240-246
//     log: (...args) => logs.push(args.map(fmtVal).join(' ')),
//     info: (...args) => logs.push(args.map(fmtVal).join(' ')),
//     warn: (...args) => logs.push(`warn: ${args.map(fmtVal).join(' ')}`),
//     error: (...args) => logs.push(`error: ${args.map(fmtVal).join(' ')}`),
//     table: (v) => logs.push(fmtVal(v)),
//   };
//   try {                                                          // lines 247-254
//     const fn = new Function('console', `return (async () => {\n${code}\n})();`);
//     const result = await Promise.race([fn(fakeConsole),
//       new Promise((_, reject) => setTimeout(() => reject(new Error('Timed out after 3 seconds.')), 3000))]);
//     if (result !== undefined) logs.push(`=> ${fmtVal(result)}`);
//   } catch (err) {
//     logs.push(`Error: ${err instanceof Error ? err.message : String(err)}`);
//   }
//   return { meta: 'JavaScript executed locally in this tab (sync + top-level await supported).',
//            text: logs.join('\n') || '(No output — use console.log(...).)', format: 'code' };  // line 255
//
// The dev-suite dispatcher (src/tools/suite/dev-suite.ts lines 94-95) calls
// processDevExtras first and returns its result when non-null, so this branch
// is what serves slug 'javascript-playground' (registry:
// src/tools/suite/registry.ts line 3950, single textarea field 'input' rows
// 10, action 'JavaScript Playground', no liveRun override so liveRun defaults
// true). There is no custom client for this slug: src/components/
// PlaygroundStudio.astro handles only 'html-playground' and 'css-playground'.
//
// Every snippet below is a safe, offline snippet written for this probe
// (arithmetic, strings, objects, Promise.resolve, short timers only).
// Nothing fetched, nothing eval'd from outside.

import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const META = 'JavaScript executed locally in this tab (sync + top-level await supported).';
const NO_OUTPUT = '(No output — use console.log(...).)';

async function runPlayground(input) {
  const code = input;
  const logs = [];
  const fmtVal = (v) => {
    if (typeof v === 'string') return v;
    try { return JSON.stringify(v, null, 2) ?? String(v); } catch { return String(v); }
  };
  const fakeConsole = {
    log: (...args) => logs.push(args.map(fmtVal).join(' ')),
    info: (...args) => logs.push(args.map(fmtVal).join(' ')),
    warn: (...args) => logs.push(`warn: ${args.map(fmtVal).join(' ')}`),
    error: (...args) => logs.push(`error: ${args.map(fmtVal).join(' ')}`),
    table: (v) => logs.push(fmtVal(v)),
  };
  try {
    const fn = new Function('console', `return (async () => {\n${code}\n})();`);
    const result = await Promise.race([fn(fakeConsole), new Promise((_, reject) => setTimeout(() => reject(new Error('Timed out after 3 seconds.')), 3000))]);
    if (result !== undefined) logs.push(`=> ${fmtVal(result)}`);
  } catch (err) {
    logs.push(`Error: ${err instanceof Error ? err.message : String(err)}`);
  }
  return { meta: META, text: logs.join('\n') || NO_OUTPUT };
}

// `live: false` cases are Node-verified but not replayed against the browser
// in the Playwright spec: the syntax-error wording is the JS engine's own
// message (V8 in Node here; the browser's engine may word it differently),
// and the timeout case costs a real 3 seconds per replay.
const cases = [
  { name: 'arithmetic log', input: 'console.log(1 + 2);', expected: '3', live: true },
  { name: 'multiple logs', input: "console.log('first');\nconsole.log('second');", expected: 'first\nsecond', live: true },
  { name: 'string argument', input: "console.log('hello');", expected: 'hello', live: true },
  { name: 'multiple arguments', input: "console.log('sum:', 1 + 2);", expected: 'sum: 3', live: true },
  {
    name: 'object argument',
    input: 'console.log({ a: 1, b: [2, 3] });',
    expected: '{\n  "a": 1,\n  "b": [\n    2,\n    3\n  ]\n}',
    live: true,
  },
  { name: 'array argument', input: 'console.log([1, 2, 3]);', expected: '[\n  1,\n  2,\n  3\n]', live: true },
  { name: 'info method', input: "console.info('note');", expected: 'note', live: true },
  { name: 'warn method', input: "console.warn('careful');", expected: 'warn: careful', live: true },
  { name: 'error method', input: "console.error('broken');", expected: 'error: broken', live: true },
  { name: 'table method', input: 'console.table({ a: 1 });', expected: '{\n  "a": 1\n}', live: true },
  { name: 'undefined argument', input: 'console.log(undefined);', expected: 'undefined', live: true },
  { name: 'null and boolean arguments', input: 'console.log(null, true);', expected: 'null true', live: true },
  { name: 'circular object falls back to String', input: 'const o = {}; o.self = o; console.log(o);', expected: '[object Object]', live: true },
  { name: 'expression only is not shown', input: '1 + 2;', expected: NO_OUTPUT, live: true },
  { name: 'explicit return value', input: 'return 1 + 2;', expected: '=> 3', live: true },
  { name: 'explicit return string', input: "return 'done';", expected: '=> done', live: true },
  { name: 'thrown error', input: "throw new Error('boom');", expected: 'Error: boom', live: true },
  {
    name: 'log then throw',
    input: "console.log('before');\nthrow new Error('boom');",
    expected: 'before\nError: boom',
    live: true,
  },
  { name: 'unsupported console method', input: "console.debug('hidden');", expected: 'Error: console.debug is not a function', live: true },
  { name: 'empty input', input: '', expected: NO_OUTPUT, live: true },
  { name: 'whitespace only input', input: '   \n  ', expected: NO_OUTPUT, live: true },
  { name: 'top-level await resolves', input: 'console.log(await Promise.resolve(7));', expected: '7', live: true },
  {
    name: 'awaited timer then log',
    input: "await new Promise((resolve) => setTimeout(resolve, 10));\nconsole.log('after');",
    expected: 'after',
    live: true,
  },
  {
    name: 'unawaited timer output is lost',
    input: "setTimeout(() => console.log('later'), 10);\nconsole.log('now');",
    expected: 'now',
    live: true,
  },
  {
    name: 'async throw after await',
    input: "await Promise.resolve(1);\nthrow new Error('async boom');",
    expected: 'Error: async boom',
    live: true,
  },
];

let syntaxExpected;
for (const entry of cases) {
  const out = await runPlayground(entry.input);
  assert.equal(out.meta, META, `${entry.name}: meta`);
  assert.equal(out.text, entry.expected, `${entry.name}: ${JSON.stringify(out.text)} !== ${JSON.stringify(entry.expected)}`);
  console.log(`ok ${entry.name} -> ${JSON.stringify(out.text)}`);
}

// Syntax error: construction inside the same try block, so the engine's
// SyntaxError message lands on the same `Error: <message>` line, with no
// stack anywhere. Wording is the engine's; asserted exactly in Node and
// recorded, but marked live:false for the browser spec.
{
  const out = await runPlayground('console.log(');
  syntaxExpected = out.text;
  assert.ok(out.text.startsWith('Error: '), `syntax error prefix: ${JSON.stringify(out.text)}`);
  assert.equal(out.text.split('\n').length, 1, 'syntax error is a single message line, no stack');
  console.log(`ok syntax error -> ${JSON.stringify(out.text)}`);
}

// Timeout: an awaited promise that never settles loses the 3-second race.
{
  const out = await runPlayground('await new Promise(() => {});');
  assert.equal(out.text, 'Error: Timed out after 3 seconds.');
  console.log(`ok timeout -> ${JSON.stringify(out.text)}`);
}

const book = {
  meta: META,
  noOutput: NO_OUTPUT,
  cases: [
    ...cases,
    { name: 'syntax error', input: 'console.log(', expected: syntaxExpected, live: false },
    { name: 'await never settles times out', input: 'await new Promise(() => {});', expected: 'Error: Timed out after 3 seconds.', live: false },
  ],
};

const outDir = new URL('../../tests/fixtures/examples/javascript-playground/', import.meta.url);
await mkdir(outDir, { recursive: true });
await writeFile(new URL('cases.json', outDir), `${JSON.stringify(book, null, 2)}\n`, 'utf8');
console.log(`wrote ${book.cases.length} cases`);
