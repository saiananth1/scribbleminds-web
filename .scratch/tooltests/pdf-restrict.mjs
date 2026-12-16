import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  const PWD = 'Restrict-QA-2026!x7';
  const DL_DIR = path.join(process.cwd(), '.scratch', 'downloads', 'pdf-restrict');

  async function pollFor(mustContain, timeoutMs = 90000) {
    const start = Date.now();
    let lastBody = '';
    while (Date.now() - start < timeoutMs) {
      const err = await t.errorText().catch(() => '');
      if (err) return { kind: 'error', error: err, body: lastBody };
      const body = await t.page.locator('body').innerText().catch(() => '');
      lastBody = body;
      const out = await t.page.locator('[data-wb-output]').first().innerText().catch(() => '');
      const combined = `${out}\n${body}`;
      const processing = /Processing locally/i.test(combined);
      if (!processing && mustContain.test(combined)) return { kind: 'output', body: combined, output: out };
      await t.page.waitForTimeout(700);
    }
    return { kind: 'timeout', body: lastBody };
  }

  async function pollDownloads(prevCount, timeoutMs = 30000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      if (t.downloads.length > prevCount) return true;
      await t.page.waitForTimeout(500);
    }
    return t.downloads.length > prevCount;
  }

  async function setCheckbox(name, desired) {
    const loc = t.page.locator(`input[name="${name}"][type="checkbox"]`).first();
    let ok = false;
    try {
      if (desired) await loc.check({ timeout: 5000 });
      else await loc.uncheck({ timeout: 5000 });
      ok = true;
    } catch (e) {
      t.note(`locator check/uncheck failed for ${name}: ${String(e).slice(0, 200)}`);
    }
    const checked = await loc.isChecked().catch(() => null);
    if (!ok || checked !== desired) {
      await loc.evaluate((el, want) => {
        if (el.checked !== want) el.click();
      }, desired).catch(() => {});
    }
    return loc.isChecked().catch(() => null);
  }

  // (1) Load page, verify heading / controls
  await t.goto();
  await t.page.waitForTimeout(1500);
  const h = await t.heading();
  t.note(`heading: ${h}`);
  t.assert(/PDF Restrict/i.test(h || ''), `heading mentions PDF Restrict: ${h}`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.assert(/PDF Restrict|Restrict PDF Permissions/i.test(body0), 'page shows PDF Restrict copy');
  t.assert((await t.page.locator('input[type="file"]').count()) >= 1, 'file input present');
  t.assert((await t.page.locator('input[name="password"]').count()) >= 1, 'password input present');
  t.assert((await t.page.locator('input[name="password"][type="password"]').count()) >= 1, 'password input is type=password');
  for (const n of ['allowPrint', 'allowModify', 'allowCopy']) {
    t.assert((await t.page.locator(`input[name="${n}"][type="checkbox"]`).count()) >= 1, `checkbox ${n} present`);
  }
  t.assert((await t.page.getByRole('button', { name: /PDF Restrict/i }).count()) >= 1, 'PDF Restrict primary button present');
  t.note(`initial body excerpt: ${body0.slice(0, 1200)}`);

  // (2)+(3) PRIMARY custom use case: upload OUR fixture, set custom password + permissions, run
  await t.uploadFirst(['sample.pdf']);
  await t.page.waitForTimeout(800);

  // Fill password — harness helper first, fallback to raw locator
  try {
    await t.fill('password', PWD);
  } catch (e) {
    t.note(`t.fill(password) failed, fallback locator: ${String(e).slice(0, 200)}`);
    await t.page.locator('input[name="password"]').first().fill(PWD);
  }
  const pwdVal = await t.page.locator('input[name="password"]').first().inputValue().catch(() => '');
  t.assert(pwdVal === PWD, `password field holds custom value (len=${pwdVal.length})`);

  // Distinct permissions: allow printing ONLY; modify + copy stay blocked
  const printChecked = await setCheckbox('allowPrint', true);
  const modifyChecked = await setCheckbox('allowModify', false);
  const copyChecked = await setCheckbox('allowCopy', false);
  t.note(`permissions: print=${printChecked} modify=${modifyChecked} copy=${copyChecked}`);
  t.assert(printChecked === true, 'allowPrint checked (custom permission)');
  t.assert(modifyChecked === false, 'allowModify unchecked (custom permission)');
  t.assert(copyChecked === false, 'allowCopy unchecked (custom permission)');

  await t.clickButton(/PDF Restrict/i);

  // Poll until output reflects OUR custom input (not placeholder defaults)
  const settled = await pollFor(/Permissions restricted|Download[^\n]*restricted\.pdf/i, 90000);
  t.note(`settled: ${settled.kind} err=${settled.error || ''} bodyExcerpt=${(settled.body || '').slice(0, 1500)}`);
  if (settled.kind === 'error') { t.assert(false, `tool error on restrict: ${settled.error}`); return; }
  t.assert(settled.kind === 'output', `produced restrict output/download link (kind=${settled.kind})`);

  const outText = await t.page.locator('[data-wb-output]').first().innerText().catch(() => '');
  const allBody = await t.page.locator('body').innerText().catch(() => '');
  const combined = `${outText}\n${allBody}`;
  t.note(`output excerpt: ${combined.slice(0, 1800)}`);
  t.assert(/Permissions restricted/i.test(combined), 'output meta says Permissions restricted');
  t.assert(/print full/i.test(combined), 'output meta reflects allowPrint=true (print full)');
  t.assert(/modify none/i.test(combined), 'output meta reflects allowModify=false (modify none)');
  t.assert(/copy blocked/i.test(combined), 'output meta reflects allowCopy=false (copy blocked)');
  t.assert(/Download[^\n]*restricted\.pdf/i.test(combined), 'download link for *-restricted.pdf visible');

  // (4a) Capture download, verify magic + encryption flag on disk
  const prevDl = t.downloads.length;
  const clicked = await t.clickDownloadLink(/Download.*restricted\.pdf/i);
  t.note(`clickDownloadLink restricted: ${clicked}`);
  const gotDl = await pollDownloads(prevDl, 30000);
  t.assert(gotDl, 'download event fired for restricted PDF');

  const saved = await t.saveDownloads();
  t.note(`saved downloads: ${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1, 'at least one download saved');
  const restricted = saved.find((d) => /restricted\.pdf$/i.test(d.name || ''));
  t.assert(!!restricted, `restricted.pdf among downloads: ${saved.map((d) => d.name).join(',')}`);
  if (!restricted) return;
  t.assert(restricted.bytes > 0, `restricted PDF non-empty (bytes=${restricted.bytes})`);
  t.assert(restricted.magic === 'pdf', `restricted PDF magic is pdf (magic=${restricted.magic})`);

  const restrictedPath = path.join(DL_DIR, restricted.name);
  t.assert(fs.existsSync(restrictedPath), `restricted file exists on disk: ${restrictedPath}`);
  const rBuf = fs.readFileSync(restrictedPath);
  const rText = rBuf.toString('latin1');
  t.assert(rText.startsWith('%PDF'), 'restricted PDF header is %PDF');
  t.assert(/\/Encrypt\b/.test(rText), 'restricted PDF contains /Encrypt dictionary (encryption flag)');
  t.assert(!rText.includes('Scribbleminds sample page one'), 'restricted PDF does not contain plaintext sample text (content encrypted)');
  t.note(`restricted header: ${rText.slice(0, 20)} encryptIdx=${rText.indexOf('/Encrypt')}`);

  // Sanity: original fixture has no /Encrypt, so flag is from restrict step
  const origBuf = fs.readFileSync(path.join(t.fixtures, 'sample.pdf'));
  t.assert(!origBuf.toString('latin1').includes('/Encrypt'), 'original sample.pdf has no /Encrypt (differentiates restricted output)');

  // (4b) Verify password opens it via pdf-unlock page
  const beforeUnlockDl = t.downloads.length;
  await t.page.goto('http://127.0.0.1:4361/pdf-tools/unlock-pdf/', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await t.page.waitForTimeout(1500);
  const uh = await t.heading().catch(() => '');
  t.note(`unlock heading: ${uh}`);
  t.assert(/Unlock PDF/i.test(uh || ''), `unlock page heading present: ${uh}`);

  await t.uploadFirst([restrictedPath]);
  await t.page.waitForTimeout(800);
  try {
    await t.fill('password', PWD);
  } catch (e) {
    t.note(`unlock t.fill failed, fallback: ${String(e).slice(0, 200)}`);
    await t.page.locator('input[name="password"]').first().fill(PWD);
  }
  const upwd = await t.page.locator('input[name="password"]').first().inputValue().catch(() => '');
  t.assert(upwd === PWD, 'unlock password field holds custom password');

  await t.clickButton(/Unlock PDF/i);
  const usettled = await pollFor(/Download PDF|sample-restricted-unlocked\.pdf|Your PDF is ready/i, 90000);
  t.note(`unlock settled: ${usettled.kind} err=${usettled.error || ''} excerpt=${(usettled.body || '').slice(0, 1200)}`);
  if (usettled.kind === 'error') { t.assert(false, `unlock tool error (password did not open restricted PDF): ${usettled.error}`); return; }
  t.assert(usettled.kind === 'output', 'unlock produced output/download link with our password');

  const uclicked = await t.clickDownloadLink(/Download PDF/i);
  t.note(`clickDownloadLink unlocked: ${uclicked}`);
  const ugot = await pollDownloads(beforeUnlockDl, 30000);
  t.assert(ugot, 'download event fired for unlocked PDF (password accepted)');

  const saved2 = await t.saveDownloads();
  t.note(`saved downloads after unlock: ${JSON.stringify(saved2)}`);
  const unlocked = saved2.filter((d) => /unlocked\.pdf$/i.test(d.name || '')).pop();
  t.assert(!!unlocked, `unlocked.pdf among downloads: ${saved2.map((d) => d.name).join(',')}`);
  if (!unlocked) return;
  t.assert(unlocked.bytes > 0, `unlocked PDF non-empty (bytes=${unlocked.bytes})`);
  t.assert(unlocked.magic === 'pdf', `unlocked PDF magic is pdf (magic=${unlocked.magic})`);

  const unlockedPath = path.join(DL_DIR, unlocked.name);
  t.assert(fs.existsSync(unlockedPath), `unlocked file exists on disk: ${unlockedPath}`);
  const uText = fs.readFileSync(unlockedPath).toString('latin1');
  t.assert(uText.startsWith('%PDF'), 'unlocked PDF header is %PDF');
  t.assert(!/\/Encrypt\b/.test(uText), 'unlocked PDF has no /Encrypt (password correctly decrypted it)');

  const finalErr = await t.errorText().catch(() => '');
  t.assert(!finalErr, `no tool error at end (err=${finalErr})`);
}
