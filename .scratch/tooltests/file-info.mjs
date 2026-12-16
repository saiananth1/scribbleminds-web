import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';

export default async function run(t) {
  await t.goto();
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/File Inspector/i.test(h || ''), `heading is File Inspector: ${h}`);

  const fileInputCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputCount > 0, `file input present (count=${fileInputCount})`);
  const inspectBtn = t.page.getByRole('button', { name: /Inspect File/i });
  t.assert((await inspectBtn.count()) > 0, 'Inspect File button present');
  const chooseLabel = await t.page.locator('body').innerText();
  t.assert(/Choose any file to inspect/i.test(chooseLabel), 'choose-file label present');

  // PRIMARY custom use case: inspect a real PNG fixture (not Try sample alone)
  const pngPath = path.join(t.fixtures, 'sample.png');
  const pngBuf = fs.readFileSync(pngPath);
  const pngSha = crypto.createHash('sha256').update(pngBuf).digest('hex');
  const pngSize = pngBuf.length;
  const pngHex = [...pngBuf.subarray(0, 16)].map(b => b.toString(16).padStart(2, '0')).join(' ');
  t.note(`expected sample.png size=${pngSize} sha=${pngSha} hex=${pngHex}`);

  await t.uploadFirst(['sample.png']);
  await t.page.waitForTimeout(500);
  await t.clickButton(/Inspect File/i);
  const settled = await t.waitSettled(30000);
  t.note(`settled1: ${settled.kind} err=${settled.error || ''}`);
  t.assert(settled.kind === 'output', `inspect PNG produced output (kind=${settled.kind})`);
  if (settled.kind === 'error') t.assert(false, `tool error: ${settled.error}`);

  // Output may be in wb-output; fall back to full body text
  let out = await t.outputText();
  if (!out || out.length < 20) out = await t.page.locator('body').innerText();
  t.note(`output1 excerpt: ${out.slice(0, 800)}`);
  t.assert(out.includes('sample.png'), 'output contains filename sample.png');
  t.assert(/PNG Image/i.test(out), 'output detects PNG Image signature');
  t.assert(out.includes(pngSha), `output contains correct SHA-256 ${pngSha}`);
  t.assert(out.includes(`${pngSize.toLocaleString('en-US')} bytes`) || out.includes(String(pngSize)), `output contains exact size ${pngSize} bytes`);
  t.assert(out.includes('89 50 4e 47'), 'output contains PNG header hex 89 50 4e 47');
  t.assert(/Declared MIME/i.test(out) && /image\/png/i.test(out), 'output shows Declared MIME image/png');

  // Second realistic custom file: plain text fixture, verifies text detection distinct from PNG
  const txtPath = path.join(t.fixtures, 'notes.txt');
  const txtBuf = fs.readFileSync(txtPath);
  const txtSha = crypto.createHash('sha256').update(txtBuf).digest('hex');
  await t.uploadFirst(['notes.txt']);
  await t.page.waitForTimeout(500);
  await t.clickButton(/Inspect File/i);
  const settled2 = await t.waitSettled(30000);
  t.note(`settled2: ${settled2.kind} err=${settled2.error || ''}`);
  t.assert(settled2.kind === 'output', `inspect notes.txt produced output (kind=${settled2.kind})`);
  let out2 = await t.outputText();
  if (!out2 || out2.length < 20) out2 = await t.page.locator('body').innerText();
  t.note(`output2 excerpt: ${out2.slice(0, 800)}`);
  t.assert(out2.includes('notes.txt'), 'output2 contains filename notes.txt');
  t.assert(/Plain Text/i.test(out2), 'output2 detects Plain Text / UTF-8 signature');
  t.assert(out2.includes(txtSha), `output2 contains correct SHA-256 for notes.txt ${txtSha}`);
  t.assert(out2.includes(String(txtBuf.length)), `output2 contains notes.txt size ${txtBuf.length}`);

  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
}
