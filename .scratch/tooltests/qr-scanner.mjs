import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

export default async function run(t) {
  const payload1 = 'https://example.com/scribble-qr-scanner-7741/hello-qr-42';
  const payload2 = 'ScribbleQA table 12 guest wifi HarborCafe42 code 7741';

  const getStatus = async () => t.page.evaluate(() => {
    const el = document.querySelector('#studio-qr-scanner [data-status], .studio [data-status], [data-status]');
    return el ? (el.textContent || '').trim() : '';
  }).catch(() => '');

  const getOutput = async () => t.page.evaluate(() => {
    const el = document.querySelector('#studio-qr-scanner [data-output], [data-output]');
    return el ? el.value : '';
  }).catch(() => '');

  const pollFor = async (fn, timeoutMs = 20000) => {
    const start = Date.now();
    let last = null;
    while (Date.now() - start < timeoutMs) {
      last = await fn();
      if (last) return last;
      await t.page.waitForTimeout(400);
    }
    return last;
  };

  // Generate a real, decodable QR PNG for a payload using the segno QR library
  // (a real encoder — not fabricated bytes). NOTE (attempt 1 finding): the site's
  // own /utilities-tools/qr-generator/ SVG output was tried first, but
  // BarcodeDetector returned [] for it at 200/328/492/656/984px, as img, canvas
  // and bitmap, while segno QRs for the same payloads decode exactly. So the
  // generator's matrix is invalid; use segno here to obtain a valid customer input.
  function generateQrPng(payload, fixtureName) {
    const dest = path.join(process.cwd(), '.scratch', 'fixtures', fixtureName);
    const py = "import segno,sys; qr=segno.make(sys.argv[1], error='m'); qr.save(sys.argv[2], scale=24, border=4, dark='#051c2c', light='#ffffff')";
    execFileSync('python3', ['-c', py, payload, dest], { stdio: 'pipe' });
    t.note(`segno generated QR PNG for "${payload.slice(0, 50)}..." -> ${dest}`);
    return dest;
  }

  // ---- 1. Page loads with right heading/controls ----
  await t.goto();
  await t.page.waitForTimeout(500);
  const heading = (await t.heading()) || '';
  t.assert(/QR Scanner/i.test(heading), `heading is QR Scanner: "${heading.trim()}"`);

  const controls = await t.page.evaluate(() => {
    const root = document.querySelector('#studio-qr-scanner') || document;
    return {
      buttons: [...root.querySelectorAll('button')].map((b) => (b.textContent || '').trim()),
      hasFile: !!root.querySelector('[data-file], input[type="file"]'),
      fileAccept: (root.querySelector('[data-file]') || {}).getAttribute?.('accept') || '',
      hasOutput: !!root.querySelector('[data-output]'),
      outputReadonly: root.querySelector('[data-output]') ? root.querySelector('[data-output]').readOnly : null,
      stopDisabled: (() => { const b = root.querySelector('[data-action="stop"]'); return b ? b.disabled : null; })(),
      status: (root.querySelector('[data-status]') || {}).textContent || '',
      barcode: 'BarcodeDetector' in window,
    };
  }).catch(() => ({}));
  t.note(`controls: ${JSON.stringify(controls)}`);
  t.assert(controls.buttons.some((b) => /Start Camera Scan/i.test(b)), `Start Camera Scan button present: ${controls.buttons.join(' | ')}`);
  t.assert(controls.buttons.some((b) => /^Stop$/i.test(b)), 'Stop button present');
  t.assert(controls.buttons.some((b) => /Copy Result/i.test(b)), 'Copy Result button present');
  t.assert(controls.hasFile, `decode image file input present (accept=${controls.fileAccept})`);
  t.assert(controls.hasOutput && controls.outputReadonly === true, 'Decoded text textarea [data-output] present readonly');
  t.assert(controls.stopDisabled === true, 'Stop initially disabled (no active scan)');
  t.assert(/BarcodeDetector/i.test(controls.status || ''), `initial status mentions BarcodeDetector: "${(controls.status || '').slice(0, 120)}"`);
  t.note(`BarcodeDetector in headless Chromium: ${controls.barcode}`);

  // ---- 2. Non-QR image handled gracefully (before any successful decode) ----
  await t.uploadFirst('sample.png');
  const noQrStatus = await pollFor(async () => {
    const s = await getStatus();
    return /No QR code found/i.test(s) ? s : null;
  }, 20000);
  t.note(`non-QR status: "${noQrStatus || (await getStatus())}"`);
  t.assert(!!noQrStatus, 'uploading non-QR sample.png shows "No QR code found" gracefully');
  const outAfterNonQr = await getOutput();
  t.assert(outAfterNonQr === '', `decoded output still empty after non-QR image (got "${outAfterNonQr.slice(0, 60)}")`);

  // ---- 3. Chain-generate QR images with OUR custom payloads ----
  const png1 = await generateQrPng(payload1, 'custom-qr-scanner-7741.png');
  t.assert(!!png1 && fs.existsSync(png1), `generated QR PNG1 fixture exists: ${png1}`);
  if (png1 && fs.existsSync(png1)) {
    const buf = fs.readFileSync(png1);
    t.assert(buf.length > 500 && buf[0] === 0x89 && buf[1] === 0x50, `generated QR PNG1 has PNG magic and non-trivial size bytes=${buf.length}`);
  }
  const png2 = await generateQrPng(payload2, 'custom-qr-scanner-7741b.png');
  t.assert(!!png2 && fs.existsSync(png2), `generated QR PNG2 fixture exists: ${png2}`);

  // ---- 4. Back on scanner: no-camera fallback ----
  await t.goto();
  await t.page.waitForTimeout(500);
  const statusBeforeCamera = await getStatus();
  try {
    await t.clickButton(/Start Camera Scan/);
  } catch (e) {
    // Fallback to raw click on the camera-action button
    await t.page.locator('[data-action="camera"]').first().click().catch(() => {});
    t.note(`clickButton Start Camera Scan fallback: ${String(e).slice(0, 120)}`);
  }
  await t.page.waitForTimeout(1800);
  const statusAfterCamera = await getStatus();
  t.note(`camera status before="${statusBeforeCamera}" after="${statusAfterCamera}"`);
  // Designed behaviour: either scanning starts, or a fallback message explains
  // camera/BarcodeDetector unavailability. Status must CHANGE from initial text.
  t.assert(
    statusAfterCamera !== statusBeforeCamera && /Camera unavailable|no QR BarcodeDetector|Scanning/i.test(statusAfterCamera),
    `Start Camera Scan shows designed fallback/status (after: "${statusAfterCamera.slice(0, 160)}")`
  );

  // ---- 5. PRIMARY: decode custom QR image 1 ----
  await t.upload('[data-file]', [png1]);
  const decoded1 = await pollFor(async () => {
    const v = await getOutput();
    const s = await getStatus();
    return v === payload1 ? { v, s } : null;
  }, 25000);
  const finalOut1 = await getOutput();
  const finalStatus1 = await getStatus();
  t.note(`decode1 output="${finalOut1.slice(0, 120)}" status="${finalStatus1}"`);
  t.assert(!!decoded1, 'custom QR image 1 decoded (poll saw exact payload)');
  t.assert(finalOut1 === payload1, `decoded textarea exactly equals custom payload1: "${finalOut1.slice(0, 120)}"`);
  t.assert(/QR decoded from image/i.test(finalStatus1), `status confirms QR decoded from image: "${finalStatus1}"`);

  // Independent re-decode check in-page (sanity, not replacing UI assertion above)
  const indep = await t.page.evaluate(async (p) => {
    return document.querySelector('[data-output]')?.value === p;
  }, payload1).catch(() => false);
  t.assert(indep === true, 'independent in-page read of [data-output] matches payload1');

  // ---- 6. Second custom payload replaces output (not stale/placeholder) ----
  await t.upload('[data-file]', [png2]);
  const decoded2 = await pollFor(async () => {
    const v = await getOutput();
    return v === payload2 ? v : null;
  }, 25000);
  const finalOut2 = await getOutput();
  t.note(`decode2 output="${finalOut2.slice(0, 120)}" status="${await getStatus()}"`);
  t.assert(!!decoded2 && finalOut2 === payload2, `second QR decoded, output replaced with payload2: "${finalOut2.slice(0, 120)}"`);
  t.assert(finalOut2 !== payload1, 'output is not stale payload1 after second decode');

  // ---- 7. Copy Result handler (designed success or graceful failure) ----
  try {
    await t.clickButton(/Copy Result/);
    await t.page.waitForTimeout(800);
  } catch (e) {
    t.note(`Copy Result click error: ${String(e).slice(0, 120)}`);
  }
  const copyStatus = await getStatus();
  t.note(`copy status: "${copyStatus}"`);
  t.assert(/Copied to clipboard|Copy failed/i.test(copyStatus), `Copy Result produced designed status: "${copyStatus.slice(0, 120)}"`);

  const stopNow = await t.page.evaluate(() => {
    const b = document.querySelector('#studio-qr-scanner [data-action="stop"]');
    return b ? b.disabled : null;
  }).catch(() => null);
  t.assert(stopNow === true, 'Stop remains disabled after image decode (no camera stream running)');

  const errFinal = await t.errorText().catch(() => '');
  t.assert(!errFinal, `no final tool error${errFinal ? ': ' + errFinal : ''}`);
}
