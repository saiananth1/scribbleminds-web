import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  // --- Custom realistic customer file (own input, NOT Try sample, NOT a fixture) ---
  const customName = 'vault-contract-note.txt';
  const customContent =
    'CONFIDENTIAL vault recovery note for Maya Chen.\n' +
    'Backup phrase: midnight-orchid-7419-harbor.\n' +
    'Contract vault code: 842-119-QX. Rotate after Dec 31, 2026.\n' +
    'Do not share this file outside the finance team.\n';
  const customBuf = Buffer.from(customContent, 'utf8');
  const customPath = path.join(t.fixtures, customName);
  fs.writeFileSync(customPath, customBuf);
  const passphrase = 'Tr0pic!Lantern-42-Orchard';
  const shortPassphrase = 'abc123';
  const wrongPassphrase = 'WrongHorse-99-Battery';
  t.note(`custom=${customName} bytes=${customBuf.length} passphraseLen=${passphrase.length}`);

  await t.goto();
  await t.page.waitForTimeout(800);

  const heading = ((await t.heading()) || '').trim();
  t.note(`heading: ${heading}`);
  t.assert(/Encrypt File/i.test(heading), `heading is Encrypt File: "${heading}"`);

  const bodyText = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/Passphrase/i.test(bodyText), 'shows Passphrase label');
  t.assert(/Drop file\(s\) here or click above to select/i.test(bodyText), 'shows file drop/select hint');
  t.assert(/Encrypt File/.test(bodyText), 'shows Encrypt File action in page text');

  const fileCount = await t.page.locator('input[type="file"]').count();
  t.assert(fileCount >= 1, `file input present (count=${fileCount})`);

  const passLoc = t.page.locator('input[name="passphrase"]').first();
  t.assert((await passLoc.count()) === 1, 'passphrase input[name=passphrase] present');
  const passType = await passLoc.getAttribute('type').catch(() => '');
  t.assert(passType === 'password', `passphrase input is type=password (got "${passType}")`);

  const encBtnCount = await t.page.getByRole('button', { name: 'Encrypt File' }).count();
  t.assert(encBtnCount > 0, `primary "Encrypt File" button present (count=${encBtnCount})`);

  // --- Upload custom file like a customer ---
  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(500);
  const fileLabel = await t.page.evaluate(() => {
    const el = document.querySelector('[data-wb-file-label]');
    return el ? (el.textContent || '').trim() : '';
  }).catch(() => '');
  t.note(`file label after upload: "${fileLabel}"`);
  t.assert(fileLabel.includes(customName), `file label shows uploaded custom file "${customName}" (got "${fileLabel}")`);

  // --- Negative check: too-short passphrase (<8) must be rejected ---
  await t.fill('passphrase', shortPassphrase);
  const shortVal = await passLoc.inputValue().catch(() => '');
  t.assert(shortVal === shortPassphrase, 'short passphrase field holds exact short value');
  await t.clickButton('Encrypt File');
  let shortErr = '';
  const shortStart = Date.now();
  while (Date.now() - shortStart < 15000) {
    shortErr = await t.errorText().catch(() => '');
    if (shortErr) break;
    await t.page.waitForTimeout(300);
  }
  t.note(`short-passphrase error: "${shortErr}"`);
  t.assert(/passphrase/i.test(shortErr) && /at least 8/i.test(shortErr), `short passphrase (<8) rejected with at-least-8 error (got "${shortErr}")`);

  // --- Primary real use: encrypt custom file with strong passphrase ---
  await t.fill('passphrase', passphrase);
  const passVal = await passLoc.inputValue().catch(() => '');
  t.assert(passVal === passphrase, 'passphrase field holds exact strong passphrase');
  await t.clickButton('Encrypt File');

  const encNameExpected = `${customName}.enc`;
  async function getMeta() {
    return t.page.evaluate(() => {
      const el = document.querySelector('[data-wb-meta]');
      return el ? (el.textContent || '').trim() : '';
    }).catch(() => '');
  }
  async function hasDownloadLink(expected) {
    return t.page.evaluate((exp) => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => (a.textContent || '').includes(exp) && a.hasAttribute('download'));
    }, expected).catch(() => false);
  }

  // Poll until output/meta reflects OUR custom file (not placeholder / Try sample)
  let meta = '';
  let encReady = false;
  let encErr = '';
  const encStart = Date.now();
  while (Date.now() - encStart < 30000) {
    meta = await getMeta();
    if (meta.includes(customName) && /AES-256-GCM/.test(meta) && (await hasDownloadLink(encNameExpected))) {
      encReady = true;
      break;
    }
    encErr = await t.errorText().catch(() => '');
    if (encErr) break;
    await t.page.waitForTimeout(300);
  }
  t.note(`enc meta: "${meta}" err="${encErr}" ready=${encReady}`);
  t.assert(encReady, `encryption meta reflects custom file ${customName} with AES-256-GCM and download link ${encNameExpected}`);
  t.assert(meta.includes(`Encrypted ${customName} with AES-256-GCM`), `meta says Encrypted ${customName} with AES-256-GCM (got "${meta}")`);
  t.assert(/PBKDF2/.test(meta), `meta mentions PBKDF2 (got "${meta}")`);
  t.assert(/120k iterations/.test(meta), `meta mentions 120k iterations (got "${meta}")`);
  t.assert(!encErr, `no error after valid encryption${encErr ? `: ${encErr}` : ''}`);

  // --- Capture download via harness ---
  const clickedEnc = await t.clickDownloadLink(encNameExpected);
  t.assert(clickedEnc, `clicked download link for ${encNameExpected}`);
  await t.page.waitForTimeout(1000);
  const saved1 = await t.saveDownloads();
  t.note(`saved after encrypt: ${JSON.stringify(saved1)}`);
  const encEntry = saved1.find((d) => d.name === encNameExpected) || saved1.find((d) => d.name.endsWith('.enc'));
  t.assert(!!encEntry, `download captured is ${encNameExpected} (got ${JSON.stringify(saved1.map((d) => d.name))})`);
  t.assert(!!encEntry && encEntry.bytes > 0, `encrypted download non-empty (bytes=${encEntry ? encEntry.bytes : 0})`);

  const expectedEncBytes = customBuf.length + 7 + 16 + 12 + 16; // SMENC1\n + salt + iv + GCM tag
  t.assert(!!encEntry && encEntry.bytes === expectedEncBytes, `encrypted length = original(${customBuf.length})+7 magic+16 salt+12 iv+16 tag = ${expectedEncBytes} (got ${encEntry ? encEntry.bytes : 'none'})`);

  const encPath = path.join(process.cwd(), '.scratch', 'downloads', 'encrypt-file', encEntry ? encEntry.name : encNameExpected);
  let encBuf = Buffer.alloc(0);
  try { encBuf = fs.readFileSync(encPath); } catch (e) { t.note(`read enc failed: ${e.message} path=${encPath}`); }
  t.assert(encBuf.length === expectedEncBytes, `saved .enc file on disk has expected length ${expectedEncBytes} (got ${encBuf.length}) at ${encPath}`);
  const magicOk = encBuf.length >= 7 && encBuf.subarray(0, 7).toString('utf8') === 'SMENC1\n';
  t.assert(magicOk, `encrypted file starts with SMENC1\\n header (got "${encBuf.subarray(0, 7).toString('utf8').replace(/\n/g, '\\n')}")`);
  t.assert(!encBuf.includes('midnight-orchid'), 'encrypted bytes do NOT contain distinctive plaintext "midnight-orchid"');
  t.assert(!encBuf.includes('Maya Chen'), 'encrypted bytes do NOT contain plaintext "Maya Chen"');
  t.assert(!encBuf.includes('842-119-QX'), 'encrypted bytes do NOT contain vault code 842-119-QX');
  t.assert(!encBuf.includes(passphrase), 'encrypted bytes do NOT contain the passphrase');
  t.assert(!encBuf.equals(customBuf), 'encrypted bytes differ from original plaintext bytes');

  // --- Round-trip verification on paired decrypt-file page ---
  await t.page.goto('http://127.0.0.1:4361/files-tools/decrypt-file/', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await t.page.waitForTimeout(800);
  const decHeading = ((await t.heading()) || '').trim();
  t.note(`decrypt heading: ${decHeading}`);
  t.assert(/Decrypt File/i.test(decHeading), `decrypt page heading correct: "${decHeading}"`);

  const decPassLoc = t.page.locator('input[name="passphrase"]').first();
  t.assert((await decPassLoc.count()) === 1, 'decrypt passphrase input present');

  await t.uploadFirst([encPath]);
  await t.page.waitForTimeout(500);
  const decFileLabel = await t.page.evaluate(() => {
    const el = document.querySelector('[data-wb-file-label]');
    return el ? (el.textContent || '').trim() : '';
  }).catch(() => '');
  t.note(`decrypt file label: "${decFileLabel}"`);
  t.assert(decFileLabel.includes(encEntry ? encEntry.name : encNameExpected), `decrypt file label shows .enc file (got "${decFileLabel}")`);

  // Wrong passphrase must fail first
  await t.fill('passphrase', wrongPassphrase);
  await t.clickButton('Decrypt File');
  let wrongErr = '';
  const wrongStart = Date.now();
  while (Date.now() - wrongStart < 20000) {
    wrongErr = await t.errorText().catch(() => '');
    if (wrongErr) break;
    await t.page.waitForTimeout(300);
  }
  t.note(`wrong-passphrase decrypt error: "${wrongErr}"`);
  t.assert(/Decryption failed/i.test(wrongErr), `wrong passphrase decryption rejected (got "${wrongErr}")`);

  // Correct passphrase must restore exact original bytes
  await t.fill('passphrase', passphrase);
  await t.clickButton('Decrypt File');
  let decMeta = '';
  let decReady = false;
  let decErr = '';
  const decStart = Date.now();
  while (Date.now() - decStart < 30000) {
    decMeta = await getMeta();
    if (decMeta.includes(`Decrypted to ${customName}`) && (await hasDownloadLink(customName))) {
      decReady = true;
      break;
    }
    decErr = await t.errorText().catch(() => '');
    if (decErr) break;
    await t.page.waitForTimeout(300);
  }
  t.note(`decrypt meta: "${decMeta}" err="${decErr}" ready=${decReady}`);
  t.assert(decReady, `decrypt meta reflects Decrypted to ${customName} with download link`);
  t.assert(!decErr, `no error after correct decryption${decErr ? `: ${decErr}` : ''}`);

  const clickedDec = await t.clickDownloadLink(customName);
  t.assert(clickedDec, `clicked decrypt download link for ${customName}`);
  await t.page.waitForTimeout(1000);
  const saved2 = await t.saveDownloads();
  t.note(`saved after decrypt: ${JSON.stringify(saved2)}`);
  // The decrypted file reuses the original name; find the non-.enc entry with that exact name
  const decEntry = saved2.filter((d) => d.name === customName).pop();
  t.assert(!!decEntry, `decrypted download captured named ${customName} (got ${JSON.stringify(saved2.map((d) => d.name))})`);
  t.assert(!!decEntry && decEntry.bytes === customBuf.length, `decrypted length equals original ${customBuf.length} (got ${decEntry ? decEntry.bytes : 'none'})`);

  const decPath = path.join(process.cwd(), '.scratch', 'downloads', 'encrypt-file', customName);
  let decBuf = Buffer.alloc(0);
  try { decBuf = fs.readFileSync(decPath); } catch (e) { t.note(`read decrypted failed: ${e.message} path=${decPath}`); }
  t.assert(decBuf.equals(customBuf), `round-trip decrypted bytes EXACTLY match original custom file bytes (dec=${decBuf.length} orig=${customBuf.length})`);
  t.assert(decBuf.toString('utf8') === customContent, 'round-trip decrypted text EXACTLY matches custom content incl. midnight-orchid-7419-harbor');
}
