import { readFileSync } from 'node:fs';

const landing = readFileSync(new URL('../../src/tools/definitions/http-status/landing.astro', import.meta.url), 'utf8');
const book = JSON.parse(readFileSync(new URL('../../tests/fixtures/examples/http-status/cases.json', import.meta.url), 'utf8'));
const canonical = book.cases.find((c) => c.name === 'empty query returns full table').expected.rows.slice(1);

const tripleRe = /\[\s*'((?:\\.|[^'\\])*)'\s*,\s*'((?:\\.|[^'\\])*)'\s*,\s*'((?:\\.|[^'\\])*)'\s*\]/g;
const allBlock = landing.match(/const allRows = \[([\s\S]*?)\] as const;/)[1];
const landingRows = [...allBlock.matchAll(tripleRe)].map((m) => [m[1], m[2], m[3]]);
console.log('allRows match fixture empty-case rows:', JSON.stringify(landingRows) === JSON.stringify(canonical), `(${landingRows.length} rows)`);

const workedBlock = landing.match(/const workedExamples = \[([\s\S]*?)\n\] as const;/)[1];
const workedTriples = [...workedBlock.matchAll(tripleRe)].map((m) => [m[1], m[2], m[3]]);
const allSet = new Set(landingRows.map((r) => JSON.stringify(r)));
const stray = workedTriples.filter((r) => !allSet.has(JSON.stringify(r)));
console.log('worked-example triples (incl. empty card rows):', workedTriples.length, 'stray:', stray.length, stray);

const banned = /runs in your browser|no sign-?up required|original stays intact|no uploads? required|zero uploads|100% local/i;
console.log('banned phrases in landing:', banned.test(landing));
console.log('download links in landing:', /\/examples\/|\[download\]|download="/.test(landing));
console.log('details closed (no open attr):', /<details class="hs-technical">/.test(landing) && !/<details[^>]*\bopen\b/.test(landing.match(/<details class="hs-technical">[^>]*>/)[0]));

const spec = readFileSync(new URL('../../tests/http-status-landing.spec.ts', import.meta.url), 'utf8');
const fixtureNames = new Set(book.cases.map((c) => c.name));
const referenced = [...spec.matchAll(/cases\.get\('([^']+)'\)/g)].map((m) => m[1]);
const missing = referenced.filter((n) => !fixtureNames.has(n));
console.log('spec fixture references:', referenced.length, 'missing from fixture:', missing);
const errorNames = ['empty query returns full table','whitespace-only query returns full table (trimmed empty)','unknown code 999 returns header only','uncoded code 418 returns header only','uncoded code 202 returns header only','class text 5xx is not a filter and finds nothing','class text 4xx is not a filter and finds nothing','double space inside text finds nothing','unknown text returns header only'];
console.log('error-test names all in fixture:', errorNames.every((n) => fixtureNames.has(n)));
console.log('fixture cases:', book.cases.length, 'live:', book.cases.filter((c) => c.live).length, 'errors:', book.cases.filter((c) => c.error !== null).length);
