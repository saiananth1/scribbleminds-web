import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  const ROOT = process.cwd();
  const BASE = process.env.TOOL_TEST_BASE || 'http://127.0.0.1:4361';
  const PW = 'Correct-QA-Horse-7741!';
  const stamp = Date.now().toString().slice(-8);
  const origName = `qa-secret-${stamp}.txt`;
  const token = `CUSTOM-DECRYPT-QA-${stamp}-topsecret`;
  const originalText =
    `Confidential launch notes ${token}\n` +
    `Project: round-trip encryption check\n` +
    `Owner: QA customer, files-tools/decrypt-file\n` +
    `Line three with symbols !@#$%^&*() and unicode café — 東京\n`;
  // Include binary tail bytes so byte-exact comparison is stronger than text compare.
  const originalBuf = Buffer.concat([
    Buffer.from(originalText, 'utf8'),
    Buffer.from([0x00, 0x01, 0x02, 0x7f, 0x80, 0xfa, 0xff, 0x0a, 0x0d]),
    Buffer.from(`END-${token}\n`, 'utf8'),
  ]);
  const workDir = path.join(ROOT, '.scratch', 'tooltests');
  fs.mkdirSync(workDir, { recursive: true });
  const origPath = path.join(workDir, origName);
  fs.writeFileSync(origPath, originalBuf);
  t.assert(fs.existsSync(origPath) && fs.statSync(origPath).size === originalBuf.length, `custom original file created (${origName}, ${originalBuf.length} bytes)`);
  t.note(`original=${origPath} token=${token}`);

  async function pageMetaText() {
    return t.page.evaluate(() => {
      const meta = document.querySelector('[data-wb-meta]');
      const out = document.querySelector('[data-wb-output]');
      const status = document.querySelector('[data-wb-status]');
      return [
        meta ? meta.textContent || '' : '',
        out ? out.textContent || '' : '',
        status ? status.textContent || '' : '',
      ].join(' | ');
    }).catch(() => '');
  }
  async function hasDownloadLink() {
    return t.page.evaluate(() => {
      const anchors = [...document.querySelectorAll('a')];
      return anchors.some((a) => /download/i.test(a.textContent || '') || (a.hasAttribute('download') && ((a.getAttribute('href') || '').startsWith('blob:'))));
    }).catch(() => false);
  }
  async function pollUntil(pred, timeoutMs = 30000) {
    const start = Date.now();
    let last = '';
    while (Date.now() - start < timeoutMs) {
      const err = await t.errorText().catch(() => '');
      if (err && err !== last) {
        const meta = await pageMetaText();
        const ok = await pred(meta, err);
        if (ok) return { ok: true, text: meta, error: err };
        // if error present and pred not met, keep polling briefly only if expected text hasn't arrived;
        // surface error in note
        t.note(`poll error seen: ${err}`);
        // errors are terminal for this run phase; return to let asserts fail with evidence
        return { ok: false, text: meta, error: err };
      }
      const meta = await pageMetaText();
      last = meta;
      if (await pred(meta, err)) return { ok: true, text: meta, error: err };
      await t.page.waitForTimeout(400);
    }
    return { ok: false, text: last, error: await t.errorText().catch(() => '') };
  }

  // ---- Phase 1: encrypt the custom file via encrypt-file page ----
  await t.page.goto(`${BASE}/files-tools/encrypt-file/`, { timeout: 45000, waitUntil: 'domcontentloaded' });
  await t.page.waitForTimeout(700);
  const encHeading = (await t.heading() || '').trim();
  t.assert(/Encrypt File/i.test(encHeading), `encrypt page heading present: ${encHeading}`);
  t.assert(await t.page.locator('input[type="file"]').count() > 0, 'encrypt page has file input');
  t.assert(await t.page.locator('input[name="passphrase"]').count() > 0, 'encrypt page has passphrase input');

  await t.uploadFirst([origPath]);
  await t.fill('passphrase', PW);
  const pwVal = await t.page.locator('input[name="passphrase"]').first().inputValue().catch(() => '');
  t.assert(pwVal === PW, 'encrypt passphrase filled');
  const fileLabel = await t.page.locator('[data-wb-file-label]').first().textContent().catch(() => '');
  t.note(`encrypt file label after upload: ${fileLabel}`);
  // file label may or may not reflect name; do not hard-fail on label text alone

  const downloadsBeforeEnc = t.downloads.length;
  await t.clickButton('Encrypt File');
  const encPoll = await pollUntil(async (meta) => meta.includes('Encrypted') || (await hasDownloadLink()), 30000);
  t.note(`encrypt poll ok=${encPoll.ok} error=${encPoll.error} text=${encPoll.text.slice(0, 300)}`);
  t.assert(encPoll.ok, `encrypt produced output/download link (poll: ${encPoll.text.slice(0, 200)})`);
  t.assert(!encPoll.error, `encrypt no error: ${encPoll.error || '(none)'}`);

  const clickedEnc = await t.clickDownloadLink();
  t.assert(clickedEnc || await hasDownloadLink(), 'encrypt download link clickable');
  // poll for actual download event
  const encDlStart = Date.now();
  while (t.downloads.length <= downloadsBeforeEnc && Date.now() - encDlStart < 15000) {
    await t.page.waitForTimeout(400);
  }
  t.assert(t.downloads.length > downloadsBeforeEnc, `encrypt download captured (count ${t.downloads.length} > ${downloadsBeforeEnc})`);

  let savedEnc = [];
  if (t.downloads.length > downloadsBeforeEnc) {
    savedEnc = await t.saveDownloads();
    t.note(`after encrypt saveDownloads: ${JSON.stringify(savedEnc)}`);
  }
  const encEntry = [...savedEnc].reverse().find((d) => d.name.endsWith('.enc')) || savedEnc[savedEnc.length - 1];
  t.assert(!!encEntry && encEntry.bytes > 0, `encrypted download non-empty: ${encEntry ? encEntry.name + ' ' + encEntry.bytes : '(none)'}`);
  if (!encEntry) return;

  const encName = encEntry.name;
  t.assert(encName === `${origName}.enc`, `encrypted filename is ${origName}.enc (got ${encName})`);
  const encPathFromDl = path.join(ROOT, '.scratch', 'downloads', 'decrypt-file', encName);
  let encPath = encPathFromDl;
  if (!fs.existsSync(encPath)) {
    // fallback: direct saveAs to tooltests with correct basename
    encPath = path.join(workDir, encName);
    try {
      const dl = t.downloads[t.downloads.length - 1];
      await dl.saveAs(encPath);
    } catch (e) {
      t.note(`fallback saveAs failed: ${e}`);
    }
  }
  t.assert(fs.existsSync(encPath), `encrypted file readable at ${encPath}`);
  if (!fs.existsSync(encPath)) return;
  const encBuf = fs.readFileSync(encPath);
  t.assert(encBuf.length > originalBuf.length, `encrypted bytes (${encBuf.length}) longer than plain (${originalBuf.length}) incl header/salt/iv/tag`);
  t.assert(encBuf.subarray(0, 7).toString('utf8') === 'SMENC1\n', `encrypted file starts with SMENC1 header: ${JSON.stringify(encBuf.subarray(0, 7).toString('utf8'))}`);
  t.assert(!encBuf.includes(Buffer.from(token, 'utf8')), 'encrypted bytes do not contain plaintext token');

  // ---- Phase 2: decrypt on the target page (primary use case) ----
  await t.goto(); // goes to /files-tools/decrypt-file/
  const decHeading = (await t.heading() || '').trim();
  t.assert(/Decrypt File/i.test(decHeading), `decrypt page heading present: ${decHeading}`);
  t.assert(await t.page.locator('input[type="file"]').count() > 0, 'decrypt page has file input');
  t.assert(await t.page.locator('input[name="passphrase"]').count() > 0, 'decrypt page has passphrase input');
  t.assert(await t.page.getByRole('button', { name: /Decrypt File/i }).count() > 0, 'decrypt page has Decrypt File button');

  await t.uploadFirst([encPath]);
  await t.fill('passphrase', PW);
  const pwVal2 = await t.page.locator('input[name="passphrase"]').first().inputValue().catch(() => '');
  t.assert(pwVal2 === PW, 'decrypt passphrase filled');

  const downloadsBeforeDec = t.downloads.length;
  await t.clickButton('Decrypt File');
  // Poll until output/meta reflects OUR custom input (not placeholder)
  const decPoll = await pollUntil(async (meta) => meta.includes(`Decrypted to ${origName}`) || (meta.includes('Decrypted') && meta.includes(origName)), 30000);
  t.note(`decrypt poll ok=${decPoll.ok} error=${decPoll.error} text=${decPoll.text.slice(0, 300)}`);
  t.assert(decPoll.ok, `decrypt output reflects custom file (${origName}): ${decPoll.text.slice(0, 300)}`);
  t.assert(!decPoll.error, `decrypt no error: ${decPoll.error || '(none)'}`);

  const clickedDec = await t.clickDownloadLink();
  t.assert(clickedDec || await hasDownloadLink(), 'decrypt download link clickable');
  const decDlStart = Date.now();
  while (t.downloads.length <= downloadsBeforeDec && Date.now() - decDlStart < 15000) {
    await t.page.waitForTimeout(400);
  }
  t.assert(t.downloads.length > downloadsBeforeDec, `decrypt download captured (count ${t.downloads.length} > ${downloadsBeforeDec})`);

  const savedDec = await t.saveDownloads();
  t.note(`after decrypt saveDownloads: ${JSON.stringify(savedDec)}`);
  const decEntry = [...savedDec].filter((d) => d.name === origName).pop()
    || [...savedDec].reverse().find((d) => d.bytes > 0 && d.name !== encName)
    || savedDec[savedDec.length - 1];
  t.assert(!!decEntry && decEntry.bytes > 0, `decrypted download non-empty: ${decEntry ? decEntry.name + ' ' + decEntry.bytes + ' magic=' + decEntry.magic : '(none)'}`);
  t.assert(!!decEntry && decEntry.name === origName, `decrypted filename restored to ${origName} (got ${decEntry && decEntry.name})`);
  t.assert(!!decEntry && decEntry.bytes === originalBuf.length, `decrypted size matches original (${decEntry && decEntry.bytes} vs ${originalBuf.length})`);
  if (!decEntry || !decEntry.name) return;

  const decPath = path.join(ROOT, '.scratch', 'downloads', 'decrypt-file', decEntry.name);
  let decBuf = null;
  if (fs.existsSync(decPath)) {
    decBuf = fs.readFileSync(decPath);
  } else {
    try {
      const dl = t.downloads[t.downloads.length - 1];
      const fallback = path.join(workDir, decEntry.name);
      await dl.saveAs(fallback);
      decBuf = fs.readFileSync(fallback);
    } catch (e) {
      t.note(`decrypt fallback saveAs failed: ${e}`);
    }
  }
  t.assert(!!decBuf, `decrypted bytes readable (path ${decPath})`);
  if (!decBuf) return;
  t.assert(decBuf.equals(originalBuf), `decrypted bytes EXACTLY match original (${decBuf.length} bytes, sha-equal via Buffer.equals)`);
  t.assert(decBuf.toString('utf8').includes(token), 'decrypted text contains custom token');
  t.assert(decBuf.includes(Buffer.from([0x00, 0x01, 0x02, 0x7f, 0x80, 0xfa, 0xff])), 'decrypted bytes contain custom binary tail');
  t.note(`decrypted head: ${decBuf.subarray(0, 80).toString('utf8')}`);
}
