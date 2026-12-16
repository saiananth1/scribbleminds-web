import { readFile } from 'node:fs/promises';
const p = new URL('../../tests/fixtures/examples/rtf-to-pdf/memo.rtf', import.meta.url);
const buf = await readFile(p);
const src = buf.toString('utf8');
console.log('bytes', buf.length);
console.log('first5', JSON.stringify(src.slice(0,5)), [...buf.subarray(0,5)]);
console.log('starts {\rtf', src.startsWith('{\\rtf'));
console.log('magic check bytes 7b5c727466', buf.subarray(0,5).toString('hex'));
// control words
const controls = [...src.matchAll(/\\([a-z]+)(-?\d+)?/gi)].map(m=>m[0]);
const counts={}; for(const c of controls) counts[c]=(counts[c]||0)+1;
console.log('controls', counts);
console.log('fonttbl', src.includes('\\fonttbl'), src.match(/\\f0 Times New Roman;/), src.match(/\\f1 Arial;/));
console.log('colortbl', src.match(/\{\\colortbl[^}]+\}/)?.[0]);
console.log('paper', src.match(/\\paperw\d+/)?.[0], src.match(/\\paperh\d+/)?.[0], 'twips in inch', 12240/1440, 15840/1440);
console.log('margins twips', [...src.matchAll(/\\mar[g][lrbt](\d+)/g)].map(m=>m[0]));
console.log('pard count', (src.match(/\\pard/g)||[]).length, 'par count', (src.match(/\\par\b/g)||[]).length);
console.log('trowd', (src.match(/\\trowd/g)||[]).length, 'cell', (src.match(/\\cell\b/g)||[]).length, 'row', (src.match(/\\row\b/g)||[]).length, 'intbl', (src.match(/\\intbl/g)||[]).length);
console.log('cellx', [...src.matchAll(/\\cellx(\d+)/g)].map(m=>m[1]));
console.log('fs', [...src.matchAll(/\\fs(\d+)/g)].map(m=>m[0]));
console.log('qc', src.includes('\\qc'), 'b runs', (src.match(/\\b\b/g)||[]).length, (src.match(/\\b0/g)||[]).length);
for(const s of ['Scribbleminds RTF Memo','Meeting notes carried over from the rich text original.','Second paragraph with reference numbers 40 and 50.','Item','Owner','Estimate','Paper','Reyes','40','Pens','Amelia','50','Final line to close the memo.']) console.log(s, src.includes(s));
// unicode escapes? pict? object?
console.log('pict', src.includes('\\pict'), 'object', src.includes('\\object'), 'u escape', src.includes('\\u'), 'stylesheet', src.includes('\\stylesheet'));
console.log('---full---\n'+src);
