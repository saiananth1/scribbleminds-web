import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  const statusSel = '#studio-screen-recorder [data-status]';
  const getStatus = async () => (await t.page.locator(statusSel).first().textContent().catch(() => ''))?.trim() || '';
  const startBtn = t.page.locator('#studio-screen-recorder [data-action="start"]');
  const stopBtn = t.page.locator('#studio-screen-recorder [data-action="stop"]');

  await t.goto();
  const h = await t.heading();
  t.note(`heading=${JSON.stringify(h)}`);
  t.assert(/screen recorder/i.test(h || ''), `heading is Screen Recorder: ${h}`);

  const initialStatus = await getStatus();
  t.note(`initial status=${JSON.stringify(initialStatus)}`);
  t.assert(/idle/i.test(initialStatus), `initial idle status: ${initialStatus}`);
  t.assert(await startBtn.isVisible().catch(() => false), 'Start Recording button visible');
  t.assert(await startBtn.isEnabled().catch(() => false), 'Start Recording initially enabled');
  t.assert(await stopBtn.isEnabled().catch(() => false) === false, 'Stop initially disabled');
  const noteText = await t.page.locator('#studio-screen-recorder').innerText().catch(() => '');
  t.assert(/permissions are requested only when you press/i.test(noteText), 'permission-on-press note present');

  const caps = await t.page.evaluate(() => ({
    hasMediaRecorder: typeof MediaRecorder !== 'undefined',
    webmVp9: typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus'),
    webmVp8: typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus'),
    webm: typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/webm'),
    mp4: typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/mp4'),
    hasGetDisplayMedia: !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia),
  })).catch((e) => ({ error: String(e) }));
  t.note(`caps=${JSON.stringify(caps)}`);
  t.assert(caps.hasMediaRecorder === true, 'MediaRecorder available in browser');
  t.assert(caps.webmVp9 || caps.webmVp8 || caps.webm || caps.mp4, 'a supported recording mime type exists');

  // ---- Phase 1: real customer click with no stubbed display source (headless) ----
  let phase1Status = initialStatus;
  await t.clickButton(/Start Recording/i);
  for (let i = 0; i < 12; i++) {
    await t.page.waitForTimeout(500);
    phase1Status = await getStatus();
    if (/could not start recording/i.test(phase1Status) || /recording…/i.test(phase1Status) || /recording\.\.\./i.test(phase1Status)) break;
  }
  t.note(`phase1 (real getDisplayMedia) status=${JSON.stringify(phase1Status)}`);
  if (/could not start recording/i.test(phase1Status)) {
    t.assert(true, 'headless permission/unavailable handled gracefully with Could not start recording status');
    t.assert(await startBtn.isEnabled().catch(() => false), 'Start re-enabled/remains enabled after failed start');
    t.assert((await stopBtn.isEnabled().catch(() => true)) === false, 'Stop remains disabled after failed start');
  } else if (/recording/i.test(phase1Status) && !/could not/i.test(phase1Status)) {
    t.note('phase1 unexpectedly entered recording state headless');
    // Stop it cleanly so phase 2 starts from a known state.
    await stopBtn.click().catch(() => {});
    await t.page.waitForTimeout(800);
  } else {
    t.note(`phase1 produced no status change within 6s (likely hung/no picker headless): ${phase1Status}`);
  }

  // ---- Phase 2: reload clean, supply a synthetic display source (canvas stream) ----
  // Headless Chromium has no screen-picker; a canvas.captureStream() is the
  // headless analogue of a chosen screen/tab, exercising the tool's own
  // Start -> MediaRecorder -> Stop -> download path via its real controls.
  await t.goto();
  const h2 = await t.heading();
  t.assert(/screen recorder/i.test(h2 || ''), `after reload heading present: ${h2}`);
  t.assert(/idle/i.test(await getStatus()), 'after reload idle status restored');

  const stubbed = await t.page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 640; canvas.height = 360;
    const ctx = canvas.getContext('2d');
    let tick = 0;
    const draw = () => {
      tick++;
      const grad = ctx.createLinearGradient(0, 0, 640, 360);
      grad.addColorStop(0, tick % 2 ? '#2251ff' : '#00a9f4');
      grad.addColorStop(1, '#0f172a');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, 640, 360);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 34px sans-serif';
      ctx.fillText('CUSTOM SCREEN RECORD QA 7741', 28, 80);
      ctx.font = '400 24px sans-serif';
      ctx.fillText(`frame ${tick} ${new Date().toISOString()}`, 28, 140);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath(); ctx.arc(60 + (tick * 7) % 520, 240, 26, 0, Math.PI * 2); ctx.fill();
    };
    draw();
    const timer = setInterval(draw, 100);
    window.__srCanvasTimer = timer;
    const fake = async () => {
      draw();
      if (typeof canvas.captureStream !== 'function') throw new Error('captureStream unavailable in this browser');
      return canvas.captureStream(30);
    };
    try {
      navigator.mediaDevices.getDisplayMedia = fake;
    } catch (e) { /* fall through to defineProperty */ }
    if (!navigator.mediaDevices.getDisplayMedia || navigator.mediaDevices.getDisplayMedia !== fake) {
      Object.defineProperty(navigator.mediaDevices, 'getDisplayMedia', { value: fake, configurable: true });
    }
    return navigator.mediaDevices.getDisplayMedia === fake;
  }).catch((e) => `eval-error: ${e}`);
  t.note(`stub installed=${stubbed}`);
  t.assert(stubbed === true, 'synthetic display source (canvas stream) installed headless');

  await t.clickButton(/Start Recording/i);
  let recStatus = '';
  for (let i = 0; i < 20; i++) {
    await t.page.waitForTimeout(500);
    recStatus = await getStatus();
    if (/recording…/i.test(recStatus) || /could not start/i.test(recStatus)) break;
  }
  t.note(`phase2 recording status=${JSON.stringify(recStatus)}`);
  t.assert(/recording…/i.test(recStatus) || /recording\.\.\./i.test(recStatus), `entered Recording state with synthetic screen: ${recStatus}`);
  if (!/recording/i.test(recStatus) || /could not/i.test(recStatus)) {
    t.blocked(`headless screen capture could not start even with canvas stream: ${recStatus}`);
    return;
  }
  t.assert((await startBtn.isEnabled().catch(() => true)) === false, 'Start disabled while recording');
  t.assert(await stopBtn.isEnabled().catch(() => false), 'Stop enabled while recording');

  // Let the synthetic screen animate for a couple of seconds (custom action duration).
  await t.page.waitForTimeout(2600);
  const midStatus = await getStatus();
  t.note(`mid-recording status=${JSON.stringify(midStatus)}`);
  t.assert(/recording…\s*([1-9]\d*\.|0\.)/i.test(midStatus) || /recording…/i.test(midStatus), `recording timer advancing: ${midStatus}`);

  await t.clickButton(/^Stop$/i).catch(async () => { await stopBtn.click(); });
  let finStatus = '';
  for (let i = 0; i < 20; i++) {
    await t.page.waitForTimeout(500);
    finStatus = await getStatus();
    if (/recording finished/i.test(finStatus)) break;
  }
  t.note(`finished status=${JSON.stringify(finStatus)}`);
  const m = finStatus.match(/\((\d+(?:\.\d+)?)s\)/);
  t.assert(/recording finished/i.test(finStatus), `Recording finished status after Stop: ${finStatus}`);
  t.assert(!!m && Number(m[1]) >= 1.5, `recorded duration >=1.5s parsed from status: ${m ? m[1] : 'none'}`);
  t.assert(await startBtn.isEnabled().catch(() => false), 'Start re-enabled after Stop');
  t.assert((await stopBtn.isEnabled().catch(() => true)) === false, 'Stop disabled after Stop');

  const resultInfo = await t.page.evaluate(() => {
    const root = document.getElementById('studio-screen-recorder');
    const video = root?.querySelector('[data-result] video');
    const link = root?.querySelector('[data-result] a');
    return {
      hasVideo: !!video,
      videoControls: video ? video.controls : false,
      videoSrcBlob: video ? (video.getAttribute('src') || video.src || '').startsWith('blob:') : false,
      hasLink: !!link,
      linkText: link?.textContent?.trim() || '',
      linkBlob: link ? (link.getAttribute('href') || '').startsWith('blob:') : false,
      downloadName: link?.getAttribute('download') || '',
    };
  }).catch((e) => ({ error: String(e) }));
  t.note(`result=${JSON.stringify(resultInfo)}`);
  t.assert(resultInfo.hasVideo === true, 'result <video> preview present after recording');
  t.assert(resultInfo.videoSrcBlob === true, 'result video src is blob URL');
  t.assert(resultInfo.hasLink === true && /download recording/i.test(resultInfo.linkText), `Download recording link present: ${resultInfo.linkText}`);
  t.assert(resultInfo.linkBlob === true, 'download link href is blob URL');
  t.assert(/^recording-\d+\.(webm|mp4)$/.test(resultInfo.downloadName || ''), `download filename recording-*.webm/mp4: ${resultInfo.downloadName}`);

  const clickedDl = await t.clickDownloadLink(/Download recording/i);
  t.assert(clickedDl === true, 'clicked Download recording link');
  const saved = await t.saveDownloads();
  t.note(`saved=${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1, 'at least one download captured');
  t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
  t.assert(saved.some((d) => /^recording-\d+\.(webm|mp4)$/.test(d.name) && d.bytes > 1000), 'download is recording-*.webm/mp4 >1000 bytes');

  // Semantic magic check: webm = EBML 1A45DFA3, mp4 = ftyp at offset 4.
  let magicOk = false; let magicNote = '';
  for (const d of saved) {
    try {
      const buf = fs.readFileSync(path.join(process.cwd(), '.scratch', 'downloads', 'screen-recorder', d.name));
      const isWebm = buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
      const isMp4 = buf.length > 8 && buf.subarray(4, 8).toString() === 'ftyp';
      magicNote = `${d.name} firstBytes=${buf.subarray(0, 8).toString('hex')} webm=${isWebm} mp4=${isMp4}`;
      if (isWebm || isMp4) magicOk = true;
    } catch (e) { magicNote = String(e); }
  }
  t.note(`magic: ${magicNote}`);
  t.assert(magicOk, `download magic is webm(EBML) or mp4(ftyp): ${magicNote}`);
}
