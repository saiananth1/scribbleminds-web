import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  const statusSel = '#studio-webcam-photo [data-status]';
  const getStatus = async () => (await t.page.locator(statusSel).first().textContent().catch(() => ''))?.trim() || '';
  const photoBtn = t.page.locator('#studio-webcam-photo [data-action="photo"]');
  const cameraBtn = t.page.locator('#studio-webcam-photo [data-action="camera"]');
  const countdownSel = t.page.locator('#studio-webcam-photo [data-countdown]');
  const videoSel = '#studio-webcam-photo [data-preview]';

  // ---- Load page, verify heading/controls ----
  await t.goto();
  const h = await t.heading();
  t.note(`heading=${JSON.stringify(h)}`);
  t.assert(/webcam photo/i.test(h || ''), `heading is Webcam Photo: ${h}`);

  const initialStatus = await getStatus();
  t.note(`initial status=${JSON.stringify(initialStatus)}`);
  t.assert(/idle/i.test(initialStatus), `initial idle status: ${initialStatus}`);
  t.assert(await photoBtn.isVisible().catch(() => false), 'Take Photo button visible');
  t.assert(await photoBtn.isEnabled().catch(() => false), 'Take Photo button enabled');
  t.assert(((await photoBtn.textContent().catch(() => '')) || '').trim() === 'Take Photo', 'Take Photo button label exact');
  t.assert(await cameraBtn.isVisible().catch(() => false), 'Open Camera button visible');
  t.assert(await countdownSel.isVisible().catch(() => false), 'Countdown select visible');
  const countdownOpts = await countdownSel.evaluate((el) => [...el.options].map((o) => `${o.value}:${o.textContent.trim()}`)).catch(() => []);
  t.note(`countdown options=${JSON.stringify(countdownOpts)}`);
  t.assert(countdownOpts.join(',') === '0:None,3:3s,5:5s', `countdown options None/3s/5s: ${countdownOpts.join(',')}`);
  const videoPresent = await t.page.locator(videoSel).count();
  t.assert(videoPresent === 1, 'preview <video> present');
  const noteText = await t.page.locator('#studio-webcam-photo').innerText().catch(() => '');
  t.assert(/permissions are requested only when you press/i.test(noteText), 'permission-on-press note present');
  t.assert(/captured and encoded locally/i.test(noteText), 'local-processing note present');

  // ---- Phase 1: real customer click with no synthetic source (headless) ----
  // Verifies graceful handling if camera is unavailable, or notes a fake device if granted.
  let phase1Status = initialStatus;
  await photoBtn.click().catch(() => {});
  for (let i = 0; i < 16; i++) {
    await t.page.waitForTimeout(500);
    phase1Status = await getStatus();
    if (/could not take photo|camera unavailable|captured/i.test(phase1Status)) break;
  }
  t.note(`phase1 (real getUserMedia) status=${JSON.stringify(phase1Status)}`);
  if (/could not take photo|camera unavailable/i.test(phase1Status)) {
    t.assert(true, `headless permission/unavailable handled gracefully: ${phase1Status}`);
    t.assert(await photoBtn.isEnabled().catch(() => false), 'Take Photo still enabled after failed attempt');
  } else if (/captured/i.test(phase1Status)) {
    t.note('phase1 unexpectedly captured with a real/fake headless device; will reload for controlled custom scene');
    t.assert(true, `phase1 produced a capture with available device: ${phase1Status}`);
  } else {
    t.note(`phase1 produced no clear status change within 8s (hung/no device headless): ${phase1Status}`);
    // Do not fake-assert; phase 2 with synthetic stream is the decisive capture test.
    // If phase 2 also fails we mark BLOCKED below.
  }

  // ---- Phase 2: reload, supply synthetic camera (canvas.captureStream) ----
  await t.goto();
  const h2 = await t.heading();
  t.assert(/webcam photo/i.test(h2 || ''), `after reload heading present: ${h2}`);
  t.assert(/idle/i.test(await getStatus()), 'after reload idle status restored');

  const stubbed = await t.page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 640; canvas.height = 480;
    const ctx = canvas.getContext('2d');
    const draw = () => {
      // Custom scene: magenta-pink background, white label, green block bottom-right.
      ctx.fillStyle = '#e91e7a';
      ctx.fillRect(0, 0, 640, 480);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 42px sans-serif';
      ctx.fillText('CUSTOM-WEBCAM-42', 40, 120);
      ctx.fillStyle = '#00ff66';
      ctx.fillRect(400, 300, 140, 90);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(90, 350, 34, 0, Math.PI * 2); ctx.fill();
    };
    draw();
    const timer = setInterval(draw, 100);
    window.__wpCanvasTimer = timer;
    const fake = async () => {
      draw();
      if (typeof canvas.captureStream !== 'function') throw new Error('captureStream unavailable in this browser');
      return canvas.captureStream(30);
    };
    try { navigator.mediaDevices.getUserMedia = fake; } catch (e) { /* fall through */ }
    if (!navigator.mediaDevices.getUserMedia || navigator.mediaDevices.getUserMedia !== fake) {
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: fake, configurable: true });
    }
    return navigator.mediaDevices.getUserMedia === fake;
  }).catch((e) => `eval-error: ${e}`);
  t.note(`stub installed=${stubbed}`);
  t.assert(stubbed === true, 'synthetic camera source (canvas stream) installed headless');

  // Customer prep: open camera explicitly, wait for preview frames.
  await cameraBtn.click().catch(() => {});
  let camStatus = '';
  let vidInfo = null;
  for (let i = 0; i < 20; i++) {
    await t.page.waitForTimeout(400);
    camStatus = await getStatus();
    vidInfo = await t.page.locator(videoSel).evaluate((v) => ({ w: v.videoWidth, h: v.videoHeight, readyState: v.readyState, paused: v.paused })).catch(() => null);
    if (/camera on/i.test(camStatus) && vidInfo && vidInfo.w > 0) break;
    if (/camera unavailable/i.test(camStatus)) break;
  }
  t.note(`camera-on status=${JSON.stringify(camStatus)} video=${JSON.stringify(vidInfo)}`);
  t.assert(/camera on/i.test(camStatus), `Camera on status after Open Camera: ${camStatus}`);
  t.assert(!!vidInfo && vidInfo.w === 640 && vidInfo.h === 480, `preview video is 640x480: ${JSON.stringify(vidInfo)}`);

  if (!/camera on/i.test(camStatus)) {
    t.blocked(`headless camera could not start even with synthetic canvas stream: ${camStatus} video=${JSON.stringify(vidInfo)}`);
    return;
  }

  // ---- Custom action: 3s countdown (non-default), then primary Take Photo ----
  await countdownSel.selectOption('3');
  const selVal = await countdownSel.inputValue().catch(() => '');
  t.assert(selVal === '3', `countdown custom-selected to 3s: value=${selVal}`);

  await t.clickButton(/Take Photo/i).catch(async () => { await photoBtn.click(); });
  let smileSeen = false;
  let finStatus = '';
  for (let i = 0; i < 30; i++) {
    await t.page.waitForTimeout(500);
    finStatus = await getStatus();
    if (/smile/i.test(finStatus)) smileSeen = true;
    if (/captured 640×480 photo/i.test(finStatus) || /could not take photo/i.test(finStatus)) break;
  }
  t.note(`after Take Photo status=${JSON.stringify(finStatus)} smileSeen=${smileSeen}`);
  t.assert(smileSeen, '3s countdown displayed Smile… status before capture');
  t.assert(/captured 640×480 photo/i.test(finStatus), `Captured 640x480 status: ${finStatus}`);
  if (!/captured/i.test(finStatus)) {
    t.blocked(`capture failed even with synthetic stream: ${finStatus}`);
    return;
  }

  // ---- Result semantics: image present, dims, and OUR custom pixels ----
  const resultInfo = await t.page.evaluate(() => {
    const root = document.getElementById('studio-webcam-photo');
    const img = root?.querySelector('[data-result] img');
    const link = root?.querySelector('[data-result] a');
    let pixels = null;
    if (img) {
      try {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        const cx = c.getContext('2d');
        cx.drawImage(img, 0, 0);
        const bg = cx.getImageData(12, 12, 1, 1).data;       // magenta bg
        const green = cx.getImageData(470, 340, 1, 1).data;   // green block
        const whiteDot = cx.getImageData(90, 350, 1, 1).data; // white circle
        pixels = { bg: [bg[0], bg[1], bg[2]], green: [green[0], green[1], green[2]], whiteDot: [whiteDot[0], whiteDot[1], whiteDot[2]] };
      } catch (e) { pixels = { error: String(e) }; }
    }
    return {
      hasImg: !!img,
      alt: img?.getAttribute('alt') || '',
      naturalWidth: img ? img.naturalWidth : 0,
      naturalHeight: img ? img.naturalHeight : 0,
      imgBlob: img ? (img.getAttribute('src') || img.src || '').startsWith('blob:') : false,
      hasLink: !!link,
      linkText: link?.textContent?.trim() || '',
      linkBlob: link ? (link.getAttribute('href') || '').startsWith('blob:') : false,
      downloadName: link?.getAttribute('download') || '',
      pixels,
    };
  }).catch((e) => ({ error: String(e) }));
  t.note(`result=${JSON.stringify(resultInfo)}`);
  t.assert(resultInfo.hasImg === true && resultInfo.alt === 'Captured webcam photo', `result img present with alt: ${resultInfo.alt}`);
  t.assert(resultInfo.naturalWidth === 640 && resultInfo.naturalHeight === 480, `result img natural size 640x480: ${resultInfo.naturalWidth}x${resultInfo.naturalHeight}`);
  t.assert(resultInfo.imgBlob === true, 'result img src is blob URL');
  // Expected custom colours: bg #e91e7a=(233,30,122), green #00ff66=(0,255,102), white=(255,255,255)
  const px = resultInfo.pixels || {};
  const near = (a, b, tol = 40) => Array.isArray(a) && a.length === 3 && a.every((v, i) => Math.abs(v - b[i]) <= tol);
  t.assert(near(px.bg, [233, 30, 122]), `captured bg pixel is custom magenta #e91e7a: ${JSON.stringify(px.bg)}`);
  t.assert(near(px.green, [0, 255, 102]), `captured green-block pixel is custom #00ff66: ${JSON.stringify(px.green)}`);
  t.assert(near(px.whiteDot, [255, 255, 255]), `captured white-circle pixel: ${JSON.stringify(px.whiteDot)}`);

  t.assert(resultInfo.hasLink === true && /download png/i.test(resultInfo.linkText), `Download PNG link present: ${resultInfo.linkText}`);
  t.assert(resultInfo.linkBlob === true, 'download link href is blob URL');
  t.assert(/^webcam-\d+\.png$/.test(resultInfo.downloadName || ''), `download filename webcam-*.png: ${resultInfo.downloadName}`);

  // ---- Download via customer link-click and verify file ----
  const clickedDl = await t.clickDownloadLink(/Download PNG/i);
  t.assert(clickedDl === true, 'clicked Download PNG link');
  const saved = await t.saveDownloads();
  t.note(`saved=${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1, 'at least one download captured');
  t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
  t.assert(saved.some((d) => /^webcam-\d+\.png$/.test(d.name) && d.bytes > 1000), 'download is webcam-*.png >1000 bytes');

  let magicOk = false; let magicNote = '';
  for (const d of saved) {
    try {
      const buf = fs.readFileSync(path.join(process.cwd(), '.scratch', 'downloads', 'webcam-photo', d.name));
      const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
      magicNote = `${d.name} bytes=${buf.length} firstBytes=${buf.subarray(0, 8).toString('hex')} png=${isPng}`;
      if (isPng) magicOk = true;
    } catch (e) { magicNote = String(e); }
  }
  t.note(`magic: ${magicNote}`);
  t.assert(magicOk, `download magic is PNG (89504e47): ${magicNote}`);
}
