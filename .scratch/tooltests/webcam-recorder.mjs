import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  const studioSel = '#studio-webcam-recorder';
  const statusSel = `${studioSel} [data-status]`;
  const getStatus = async () => (await t.page.locator(statusSel).first().textContent().catch(() => ''))?.trim() || '';
  const startBtn = t.page.locator(`${studioSel} [data-action="start"]`);
  const stopBtn = t.page.locator(`${studioSel} [data-action="stop"]`);
  const preview = t.page.locator(`${studioSel} [data-preview]`);

  await t.goto();
  const h = await t.heading();
  t.note(`heading=${JSON.stringify(h)}`);
  t.assert(/webcam recorder/i.test(h || ''), `heading is Webcam Recorder: ${h}`);

  const initialStatus = await getStatus();
  t.note(`initial status=${JSON.stringify(initialStatus)}`);
  t.assert(/idle/i.test(initialStatus), `initial idle status: ${initialStatus}`);
  t.assert(await startBtn.isVisible().catch(() => false), 'Start Recording button visible');
  t.assert(await startBtn.isEnabled().catch(() => false), 'Start Recording initially enabled');
  t.assert((await stopBtn.isEnabled().catch(() => true)) === false, 'Stop initially disabled');
  t.assert(await preview.isVisible().catch(() => false), 'video preview element visible');
  const noteText = await t.page.locator(studioSel).innerText().catch(() => '');
  t.assert(/permissions are requested only when you press/i.test(noteText), 'permission-on-press note present');
  t.assert(/record video from your camera/i.test(noteText) || /webcam recorder/i.test(noteText), 'tool description/heading scope in studio region');

  const caps = await t.page.evaluate(() => ({
    hasMediaRecorder: typeof MediaRecorder !== 'undefined',
    webmVp9: typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus'),
    webmVp8: typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus'),
    webm: typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/webm'),
    mp4: typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/mp4'),
    hasGetUserMedia: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
  })).catch((e) => ({ error: String(e) }));
  t.note(`caps=${JSON.stringify(caps)}`);
  t.assert(caps.hasMediaRecorder === true, 'MediaRecorder available in browser');
  t.assert(caps.hasGetUserMedia === true, 'getUserMedia API present');
  t.assert(caps.webmVp9 || caps.webmVp8 || caps.webm || caps.mp4, 'a supported recording mime type exists');

  // ---- Phase 1: real customer click with no stubbed camera (headless) ----
  let phase1Status = initialStatus;
  await t.clickButton(/Start Recording/i);
  for (let i = 0; i < 12; i++) {
    await t.page.waitForTimeout(500);
    phase1Status = await getStatus();
    if (/could not start recording/i.test(phase1Status) || /recording…/i.test(phase1Status) || /recording\.\.\./i.test(phase1Status)) break;
  }
  t.note(`phase1 (real getUserMedia) status=${JSON.stringify(phase1Status)}`);
  if (/could not start recording/i.test(phase1Status)) {
    t.assert(true, 'headless camera/mic unavailable handled gracefully with Could not start recording status');
    t.assert(await startBtn.isEnabled().catch(() => false), 'Start re-enabled/remains enabled after failed start');
    t.assert((await stopBtn.isEnabled().catch(() => true)) === false, 'Stop remains disabled after failed start');
  } else if (/recording/i.test(phase1Status) && !/could not/i.test(phase1Status)) {
    t.note('phase1 unexpectedly entered recording state headless');
    await stopBtn.click().catch(() => {});
    await t.page.waitForTimeout(800);
  } else {
    t.note(`phase1 produced no status change within 6s: ${phase1Status}`);
    t.assert(/idle|could not/i.test(phase1Status), 'no crash/hang visible in status after real permission attempt');
  }

  // ---- Phase 2: reload clean, supply synthetic webcam source ----
  // Headless Chromium has no camera/mic; an animated canvas.captureStream()
  // (+ a quiet oscillator audio track) is the headless analogue of a webcam,
  // exercising the tool's own Start -> MediaRecorder -> Stop -> download path.
  await t.goto();
  const h2 = await t.heading();
  t.assert(/webcam recorder/i.test(h2 || ''), `after reload heading present: ${h2}`);
  t.assert(/idle/i.test(await getStatus()), 'after reload idle status restored');

  const stubbed = await t.page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 640; canvas.height = 360;
    const ctx = canvas.getContext('2d');
    let tick = 0;
    const draw = () => {
      tick++;
      const grad = ctx.createLinearGradient(0, 0, 640, 360);
      grad.addColorStop(0, tick % 2 ? '#2251ff' : '#10b981');
      grad.addColorStop(1, '#0f172a');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, 640, 360);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 34px sans-serif';
      ctx.fillText('CUSTOM WEBCAM RECORD QA 7741', 28, 80);
      ctx.font = '400 24px sans-serif';
      ctx.fillText(`frame ${tick} ${new Date().toISOString()}`, 28, 140);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath(); ctx.arc(60 + (tick * 7) % 520, 240, 26, 0, Math.PI * 2); ctx.fill();
    };
    draw();
    const timer = setInterval(draw, 100);
    window.__wrCanvasTimer = timer;
    const fake = async () => {
      draw();
      if (typeof canvas.captureStream !== 'function') throw new Error('captureStream unavailable in this browser');
      const videoStream = canvas.captureStream(30);
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return videoStream;
        const actx = new AC();
        await actx.resume().catch(() => {});
        const osc = actx.createOscillator();
        osc.frequency.value = 440; osc.type = 'sine';
        const gain = actx.createGain(); gain.gain.value = 0.05;
        const dest = actx.createMediaStreamDestination();
        osc.connect(gain); gain.connect(dest); osc.start();
        window.__wrAudioCtx = actx; window.__wrOsc = osc;
        const combined = new MediaStream([...videoStream.getVideoTracks(), ...dest.stream.getAudioTracks()]);
        window.__wrTrackKinds = combined.getTracks().map((tr) => tr.kind).join(',');
        return combined;
      } catch (e) {
        window.__wrTrackKinds = videoStream.getTracks().map((tr) => tr.kind).join(',');
        return videoStream;
      }
    };
    try {
      navigator.mediaDevices.getUserMedia = fake;
    } catch (e) { /* fall through to defineProperty */ }
    if (!navigator.mediaDevices.getUserMedia || navigator.mediaDevices.getUserMedia !== fake) {
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: fake, configurable: true });
    }
    return navigator.mediaDevices.getUserMedia === fake;
  }).catch((e) => `eval-error: ${e}`);
  t.note(`stub installed=${stubbed}`);
  t.assert(stubbed === true, 'synthetic webcam source (canvas+audio stream) installed headless');

  await t.clickButton(/Start Recording/i);
  let recStatus = '';
  for (let i = 0; i < 20; i++) {
    await t.page.waitForTimeout(500);
    recStatus = await getStatus();
    if (/recording…/i.test(recStatus) || /could not start/i.test(recStatus)) break;
  }
  t.note(`phase2 recording status=${JSON.stringify(recStatus)}`);
  const trackKinds = await t.page.evaluate(() => window.__wrTrackKinds || '').catch(() => '');
  t.note(`synthetic track kinds=${trackKinds}`);
  t.assert(/recording…/i.test(recStatus) || /recording\.\.\./i.test(recStatus), `entered Recording state with synthetic webcam: ${recStatus}`);
  if (!/recording/i.test(recStatus) || /could not/i.test(recStatus)) {
    t.blocked(`headless webcam capture could not start even with synthetic stream: ${recStatus}`);
    return;
  }
  t.assert((await startBtn.isEnabled().catch(() => true)) === false, 'Start disabled while recording');
  t.assert(await stopBtn.isEnabled().catch(() => false), 'Stop enabled while recording');

  // Custom action: let the synthetic webcam animate ~2.6s (audio tone playing).
  await t.page.waitForTimeout(2600);
  const midStatus = await getStatus();
  t.note(`mid-recording status=${JSON.stringify(midStatus)}`);
  t.assert(/recording…/i.test(midStatus), `recording timer advancing: ${midStatus}`);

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
    const root = document.getElementById('studio-webcam-recorder');
    const video = root?.querySelector('[data-result] video');
    const audio = root?.querySelector('[data-result] audio');
    const link = root?.querySelector('[data-result] a');
    return {
      hasVideo: !!video,
      hasAudio: !!audio,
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
      const buf = fs.readFileSync(path.join(process.cwd(), '.scratch', 'downloads', 'webcam-recorder', d.name));
      const isWebm = buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
      const isMp4 = buf.length > 8 && buf.subarray(4, 8).toString() === 'ftyp';
      magicNote = `${d.name} firstBytes=${buf.subarray(0, 8).toString('hex')} webm=${isWebm} mp4=${isMp4}`;
      if (isWebm || isMp4) magicOk = true;
    } catch (e) { magicNote = String(e); }
  }
  t.note(`magic: ${magicNote}`);
  t.assert(magicOk, `download magic is webm(EBML) or mp4(ftyp): ${magicNote}`);
}
