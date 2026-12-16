import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/compare/i.test(h), `heading mentions Compare: "${h.trim()}"`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Choose 2 files to compare/i.test(body0), 'page shows "Choose 2 files to compare" control');
  const compareBtn = t.page.getByRole('button', { name: /Compare Files/i });
  t.assert(await compareBtn.count() > 0, 'Compare Files primary button present');
  const fileInputs = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputs >= 1, `at least one file input (found ${fileInputs})`);

  // --- Custom realistic inputs written by the test (not just Try sample) ---
  const dir = path.join(process.cwd(), '.scratch', 'custom-file-compare');
  fs.mkdirSync(dir, { recursive: true });
  const contentA = 'backup-2026-01-15\nregion: eu-west\nreplicas: 3\nchecksum-note: alpha\n';
  const contentB = 'backup-2026-01-15\nregion: eu-west\nreplicas: 4\nchecksum-note: alpha\n';
  const fileA = path.join(dir, 'backup-config-a.txt');
  const fileB = path.join(dir, 'backup-config-b.txt');
  fs.writeFileSync(fileA, contentA);
  fs.writeFileSync(fileB, contentB);

  // Expected values computed independently in Node
  let firstDiff = -1;
  const minLen = Math.min(Buffer.byteLength(contentA), Buffer.byteLength(contentB));
  for (let i = 0; i < minLen; i++) {
    if (Buffer.from(contentA)[i] !== Buffer.from(contentB)[i]) { firstDiff = i; break; }
  }
  const hashA = crypto.createHash('sha256').update(contentA).digest('hex');
  const hashB = crypto.createHash('sha256').update(contentB).digest('hex');
  t.note(`expected firstDiff=${firstDiff} hashA=${hashA.slice(0, 12)} hashB=${hashB.slice(0, 12)}`);
  t.assert(firstDiff > 0 && hashA !== hashB, 'custom fixtures genuinely differ at known offset');

  await t.uploadFirst([fileA, fileB]);
  await t.page.waitForTimeout(500);
  const bodyAfterUpload = await t.page.locator('body').innerText().catch(() => '');
  t.note(`after upload contains A name: ${bodyAfterUpload.includes('backup-config-a.txt')}, B name: ${bodyAfterUpload.includes('backup-config-b.txt')}`);

  await t.clickButton(/Compare Files/);
  const settled = await t.waitSettled(30000);
  t.note(`settled1: ${settled.kind}${settled.output ? ' outLen=' + settled.output.length : ''}`);
  // Poll body for the differ result (robust to output rendering location)
  let body1 = '';
  for (let i = 0; i < 20; i++) {
    body1 = await t.page.locator('body').innerText().catch(() => '');
    if (/Files differ/i.test(body1) || /First byte diff/i.test(body1)) break;
    await t.page.waitForTimeout(500);
  }
  const out1 = (await t.page.evaluate(() => {
    const o = document.querySelector('[data-wb-output]');
    return o ? (o.textContent || '') : '';
  }).catch(() => '')) + '\n' + body1;

  t.assert(/Files differ/i.test(out1), 'result says Files differ for custom pair');
  t.assert(out1.includes('backup-config-a.txt'), 'result table includes first filename');
  t.assert(out1.includes('backup-config-b.txt'), 'result table includes second filename');
  t.assert(out1.includes(hashA), 'result includes correct SHA-256 of file A');
  t.assert(out1.includes(hashB), 'result includes correct SHA-256 of file B');
  t.assert(out1.includes(`First byte diff at offset ${firstDiff}`), `result reports first diff at offset ${firstDiff}`);
  t.assert(out1.includes(`${Buffer.byteLength(contentA)} B`), `result includes size of A (${Buffer.byteLength(contentA)} B)`);
  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error after first compare${err1 ? ': ' + err1 : ''}`);

  // --- Second custom case: identical contents under different names ---
  const same = 'duplicate-check identical payload 42\n';
  const fileC = path.join(dir, 'copy-one.txt');
  const fileD = path.join(dir, 'copy-two.txt');
  fs.writeFileSync(fileC, same);
  fs.writeFileSync(fileD, same);
  const hashSame = crypto.createHash('sha256').update(same).digest('hex');

  await t.uploadFirst([fileC, fileD]);
  await t.page.waitForTimeout(400);
  await t.clickButton(/Compare Files/);
  let body2 = '';
  for (let i = 0; i < 24; i++) {
    body2 = await t.page.locator('body').innerText().catch(() => '');
    // Poll for the actual result hash (page description always contains
    // the phrase "byte-for-byte identical", so that alone is not a signal)
    if (body2.includes(hashSame) && body2.includes('copy-one.txt')) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`identical result hash found: ${body2.includes(hashSame)}`);
  t.assert(/byte-for-byte identical/i.test(body2), 'identical pair reported byte-for-byte identical');
  t.assert(body2.includes('copy-one.txt') && body2.includes('copy-two.txt'), 'identical result includes both filenames');
  t.assert(body2.includes(hashSame), 'identical result includes correct SHA-256 hash');
  t.assert(/Identical/.test(body2), 'identical result row shows Identical');
  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error after identical compare${err2 ? ': ' + err2 : ''}`);

  t.note(`firstDiff=${firstDiff} hashSame=${hashSame.slice(0, 16)}`);
}
