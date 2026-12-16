import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h}`);
  t.assert(/Duplicate File Finder/i.test(h), `heading is Duplicate File Finder: "${h.trim()}"`);

  const fileInputCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileInputCount > 0, `file input present (count=${fileInputCount})`);
  const actionBtn = t.page.getByRole('button', { name: /Duplicate File Finder/i });
  t.assert((await actionBtn.count()) > 0, 'Duplicate File Finder primary button present');

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/identical|SHA-256|duplicate/i.test(body0), 'page body explains duplicate/hash purpose');

  // --- Custom realistic inputs (not Try sample alone) ---
  // A customer tidying downloads has the same invoice note saved twice
  // under different names, plus a different invoice that must NOT group.
  const dir = path.join(process.cwd(), '.scratch', 'custom-duplicate-files');
  fs.mkdirSync(dir, { recursive: true });

  const dupPayload =
    'Invoice 9182 — Acme Studio\n' +
    'Total due: EUR 1,240.00\n' +
    'Payment reference: QA-DUP-9182-7741\n' +
    'Notes: final copy saved in Downloads and Documents.\n';
  const uniqPayload =
    'Invoice 9183 — Globex Ltd\n' +
    'Total due: EUR 980.50\n' +
    'Payment reference: QA-UNIQ-9183-2209\n' +
    'Notes: a different invoice, not a duplicate.\n';

  const fileA = path.join(dir, 'invoice-9182-backup-a.txt');
  const fileB = path.join(dir, 'invoice-9182-backup-b.txt');
  const fileU = path.join(dir, 'invoice-9183-unique.txt');
  fs.writeFileSync(fileA, dupPayload);
  fs.writeFileSync(fileB, dupPayload);
  fs.writeFileSync(fileU, uniqPayload);

  const dupHash = crypto.createHash('sha256').update(dupPayload).digest('hex');
  const uniqHash = crypto.createHash('sha256').update(uniqPayload).digest('hex');
  const dupSize = Buffer.byteLength(dupPayload);
  t.note(`expected dupHash=${dupHash.slice(0, 12)} uniqHash=${uniqHash.slice(0, 12)} size=${dupSize}B`);
  t.assert(dupHash !== uniqHash && dupSize < 1024, 'custom fixtures: identical pair vs distinct unique file, size <1024 for "B" formatting');

  await t.uploadFirst([fileA, fileB, fileU]);
  await t.page.waitForTimeout(500);

  await t.clickButton(/Duplicate File Finder/i);

  // Poll until output reflects OUR custom filenames/hash (avoid placeholder false-positive)
  let out = '';
  let body = '';
  for (let i = 0; i < 30; i++) {
    out = await t.outputText().catch(() => '');
    body = await t.page.locator('body').innerText().catch(() => '');
    const combined = out + '\n' + body;
    if (combined.includes('invoice-9182-backup-a.txt') && combined.includes(dupHash.slice(0, 12)) && /duplicate group/i.test(combined)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output1 excerpt: ${(out || body).slice(0, 1200)}`);

  const settledErr = await t.errorText().catch(() => '');
  t.assert(!settledErr, `no tool error after custom run${settledErr ? ': ' + settledErr : ''}`);

  // Semantic assertions: rows are in [data-wb-output], summary/meta in [data-wb-meta]
  const meta1 = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
  t.note(`meta1: ${meta1}`);
  const resultText = out && out.length > 20 ? out : body;
  const combined1 = `${resultText}\n${meta1 || ''}\n${body}`;
  t.assert(/1 duplicate group/i.test(combined1), 'result reports exactly 1 duplicate group');
  t.assert(resultText.includes(dupHash.slice(0, 12)), `result includes correct short SHA-256 ${dupHash.slice(0, 12)}`);
  t.assert(resultText.includes('invoice-9182-backup-a.txt'), 'result lists first duplicate filename');
  t.assert(resultText.includes('invoice-9182-backup-b.txt'), 'result lists second duplicate filename');
  t.assert(resultText.includes(`${dupSize} B`) || combined1.includes(`${dupSize} B`), `result includes size ${dupSize} B (each/reclaimable)`);
  t.assert(/reclaimable/i.test(combined1), 'result mentions reclaimable space');
  t.assert(/2/.test(resultText), 'result row shows 2 copies');
  // Unique file must not be in the duplicate output rows
  if (out && out.length > 20) {
    t.assert(!out.includes('invoice-9183-unique.txt'), 'output does NOT list the unique invoice as a duplicate');
    t.assert(!out.includes(uniqHash.slice(0, 12)), 'output does NOT include unique file hash');
  } else {
    t.note('output region empty, fell back to body for assertions above');
    t.assert(false, 'workbench output region was populated (needed to scope duplicate rows)');
  }

  // --- Second custom case: no duplicates at all ---
  const fileX = path.join(dir, 'unique-alpha-memo.txt');
  const fileY = path.join(dir, 'unique-beta-memo.txt');
  fs.writeFileSync(fileX, 'Alpha memo: quarterly planning notes, version only here.\n');
  fs.writeFileSync(fileY, 'Beta memo: different planning notes, distinct content here.\n');

  await t.uploadFirst([fileX, fileY]);
  await t.page.waitForTimeout(400);
  await t.clickButton(/Duplicate File Finder/i);

  let out2 = '';
  let body2 = '';
  for (let i = 0; i < 30; i++) {
    out2 = await t.outputText().catch(() => '');
    body2 = await t.page.locator('body').innerText().catch(() => '');
    const combined = out2 + '\n' + body2;
    if (/No byte-identical duplicates found/i.test(combined) || /All files are unique/i.test(combined)) break;
    await t.page.waitForTimeout(500);
  }
  t.note(`output2 excerpt: ${(out2 || body2).slice(0, 800)}`);
  const meta2 = await t.page.locator('[data-wb-meta]').textContent().catch(() => '');
  t.note(`meta2: ${meta2}`);
  const result2 = out2 && out2.length > 20 ? out2 : body2;
  const combined2 = `${result2}\n${meta2 || ''}`;
  t.assert(/No byte-identical duplicates found/i.test(combined2) || /All files are unique/i.test(combined2), 'second run with two unique files reports no duplicates');
  t.assert(!/1 duplicate group/i.test(combined2), 'second run does not carry over previous duplicate group');
  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error after unique-only run${err2 ? ': ' + err2 : ''}`);

  const dl = await t.saveDownloads();
  t.note(`downloads: ${JSON.stringify(dl)}`);
}
