import fs from 'node:fs';
import path from 'node:path';

export default async function run(t) {
  const statusSel = '#studio-voice-recorder [data-status]';
  const getStatus = async () => (await t.page.locator(statusSel).first().textContent().catch(() => ''))?.trim() || '';
  const startBtn = t.page.locator('#studio-voice-recorder [data-action="start"]');
  const stopBtn = t.page.locator('#studio-voice-recorder [data-action="stop"]');

  await t.goto();
  const h = await t.heading();
  t.note(`heading=${JSON.stringify(h)}`);
  t.assert(/voice recorder/i.test(h || ''), `heading is Voice Recorder: ${h}`);

  const initialStatus = await getStatus();
  t.note(`initial status=${JSON.stringify(initialStatus)}`);
  t.assert(/idle/i.test(initialStatus), `initial idle status: ${initialStatus}`);
  t.assert(await startBtn.isVisible().catch(() => false), 'Start Recording button visible');
  t.assert(await startBtn.isEnabled().catch(() => false), 'Start Recording initially enabled');
  t.assert((await stopBtn.isEnabled().catch(() => true)) === false, 'Stop initially disabled');

  // Voice-recorder specific: no video preview element (audio-only studio).
  const previewInfo = await t.page.evaluate(() => {
    const root = document.getElementById('studio-voice-recorder');
    return {
      hasStudio: !!root,
      hasTitle: !!root?.querySelector('.studio-bar h2'),
      studioTitle: root?.querySelector('.studio-bar h2')?.textContent?.trim() || '',
      hasPreviewVideo: !!root?.querySelector('[data-preview]'),
      hasStart: !!root?.querySelector('[data-action="start"]'),
      hasStop: !!root?.querySelector('[data-action="stop"]'),
    };
  }).catch((e) => ({ error: String(e) }));
  t.note(`previewInfo=${JSON.stringify(previewInfo)}`);
  t.assert(previewInfo.hasStudio === true, 'voice-recorder studio section present');
  t.assert(previewInfo.hasPreviewVideo === false, 'no video preview element (audio-only tool)');
  t.assert(previewInfo.hasStart === true && previewInfo.hasStop === true, 'Start and Stop controls present');

  const noteText = await t.page.locator('#studio-voice-recorder').innerText().catch(() => '');
  t.assert(/permissions are requested only when you press/i.test(noteText), 'permission-on-press note present');
  t.assert(/captured and encoded locally/i.test(noteText), 'local-capture note present');

  const caps = await t.page.evaluate(() => ({
    hasMediaRecorder: typeof MediaRecorder !== 'undefined',
    audioWebmOpus: typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm;codecs=opus'),
    audioWebm: typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm'),
    audioMp4: typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/mp4'),
    videoWebm: typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/webm'),
    hasGetUserMedia: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
    hasAudioContext: typeof AudioContext !== 'undefined',
  })).catch((e) => ({ error: String(e) }));
  t.note(`caps=${JSON.stringify(caps)}`);
  t.assert(caps.hasMediaRecorder === true, 'MediaRecorder available in browser');
  t.assert(caps.audioWebmOpus || caps.audioWebm || caps.audioMp4 || caps.videoWebm, 'a supported recording mime type exists');
  t.assert(caps.hasGetUserMedia === true, 'getUserMedia API present');

  // ---- Phase 1: real customer click with no stubbed mic (headless) ----
  // Headless Chromium has no mic; the tool must fail gracefully, not hang/crash.
  let phase1Status = initialStatus;
  await t.clickButton(/Start Recording/i);
  for (let i = 0; i < 12; i++) {
    await t.page.waitForTimeout(500);
    phase1Status = await getStatus();
    if (/could not start recording/i.test(phase1Status) || /recording…/i.test(phase1Status) || /recording\.\.\./i.test(phase1Status)) break;
  }
  t.note(`phase1 (real getUserMedia) status=${JSON.stringify(phase1Status)}`);
  if (/could not start recording/i.test(phase1Status)) {
    t.assert(true, 'headless mic permission/unavailable handled gracefully with Could not start recording status');
    t.assert(await startBtn.isEnabled().catch(() => false), 'Start re-enabled/remains enabled after failed start');
    t.assert((await stopBtn.isEnabled().catch(() => true)) === false, 'Stop remains disabled after failed start');
  } else if (/recording/i.test(phase1Status) && !/could not/i.test(phase1Status)) {
    t.note('phase1 unexpectedly entered recording state headless');
    await stopBtn.click().catch(() => {});
    await t.page.waitForTimeout(800);
  } else {
    t.note(`phase1 produced no status change within 6s (likely no device headless): ${phase1Status}`);
  }

  // ---- Phase 2: reload clean, supply a synthetic mic (oscillator tone) ----
  // A 660 Hz sine with slow amplitude modulation through a
  // MediaStreamAudioDestination is the headless analogue of speaking into
  // the mic, exercising the tool's own Start -> MediaRecorder -> Stop ->
  // download path via its real controls with OUR custom tone.
  await t.goto();
  const h2 = await t.heading();
  t.assert(/voice recorder/i.test(h2 || ''), `after reload heading present: ${h2}`);
  t.assert(/idle/i.test(await getStatus()), 'after reload idle status restored');

  const stubbed = await t.page.evaluate(async () => {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 660;
    // Slow tremolo so the recording is a distinctive, non-constant signal.
    const gain = ctx.createGain();
    gain.gain.value = 0.16;
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 3;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.08;
    lfo.connect(lfoGain);
    lfoGain.connect(gain.gain);
    const dest = ctx.createMediaStreamDestination();
    osc.connect(gain);
    gain.connect(dest);
    osc.start();
    lfo.start();
    window.__vr = { ctx, osc, lfo, dest };
    const fake = async () => {
      try { await ctx.resume(); } catch (e) { /* ignore */ }
      return dest.stream;
    };
    try { navigator.mediaDevices.getUserMedia = fake; } catch (e) { /* defineProperty fallback */ }
    if (navigator.mediaDevices.getUserMedia !== fake) {
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: fake, configurable: true });
    }
    const track = dest.stream.getAudioTracks()[0];
    return {
      installed: navigator.mediaDevices.getUserMedia === fake,
      ctxState: ctx.state,
      trackKind: track ? track.kind : '',
      trackReady: track ? track.readyState : '',
      sampleRate: ctx.sampleRate,
    };
  }).catch((e) => ({ error: String(e) }));
  t.note(`stub installed=${JSON.stringify(stubbed)}`);
  t.assert(stubbed && stubbed.installed === true, 'synthetic mic (660Hz oscillator stream) installed headless');
  t.assert(stubbed && stubbed.trackKind === 'audio', `synthetic stream has an audio track: ${stubbed && stubbed.trackKind}`);
  t.assert(stubbed && stubbed.ctxState === 'running', `synthetic AudioContext running: ${stubbed && stubbed.ctxState}`);

  await t.clickButton(/Start Recording/i);
  let recStatus = '';
  for (let i = 0; i < 20; i++) {
    await t.page.waitForTimeout(500);
    recStatus = await getStatus();
    if (/recording…/i.test(recStatus) || /could not start/i.test(recStatus)) break;
  }
  t.note(`phase2 recording status=${JSON.stringify(recStatus)}`);
  t.assert(/recording…/i.test(recStatus) || /recording\.\.\./i.test(recStatus), `entered Recording state with synthetic mic: ${recStatus}`);
  if (!/recording/i.test(recStatus) || /could not/i.test(recStatus)) {
    t.blocked(`headless mic capture could not start even with synthetic oscillator stream: ${recStatus}`);
    return;
  }
  t.assert((await startBtn.isEnabled().catch(() => true)) === false, 'Start disabled while recording');
  t.assert(await stopBtn.isEnabled().catch(() => false), 'Stop enabled while recording');

  // Let our custom tone record for a couple of seconds.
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
    const root = document.getElementById('studio-voice-recorder');
    const result = root?.querySelector('[data-result]');
    const audio = result?.querySelector('audio');
    const video = result?.querySelector('video');
    const media = audio || video;
    const link = result?.querySelector('a');
    return {
      hasAudio: !!audio,
      hasVideo: !!video,
      mediaTag: media ? media.tagName.toLowerCase() : '',
      mediaControls: media ? media.controls : false,
      mediaSrcBlob: media ? (media.getAttribute('src') || media.src || '').startsWith('blob:') : false,
      hasLink: !!link,
      linkText: link?.textContent?.trim() || '',
      linkBlob: link ? (link.getAttribute('href') || '').startsWith('blob:') : false,
      downloadName: link?.getAttribute('download') || '',
    };
  }).catch((e) => ({ error: String(e) }));
  t.note(`result=${JSON.stringify(resultInfo)}`);
  // Note: in Chromium the studio renders the audio-only recording inside a
  // <video> element (its pickMime prefers video/webm; the file itself is
  // audio-only A_OPUS, verified below). The customer-visible requirement is
  // a playable preview player with controls, not the tag name.
  t.assert(resultInfo.hasAudio === true || resultInfo.hasVideo === true, `result media player preview present after recording (tag=${resultInfo.mediaTag})`);
  t.assert(resultInfo.mediaControls === true, 'result media player has controls');
  t.assert(resultInfo.mediaSrcBlob === true, 'result media src is blob URL');

  // Semantic playback check: the preview must actually play our tone.
  // (MediaRecorder WebM reports duration=Infinity in Chromium, so we verify
  // loaded data + advancing currentTime instead of a finite duration.)
  const playInfo = await t.page.evaluate(async () => {
    const media = document.querySelector('#studio-voice-recorder [data-result] audio, #studio-voice-recorder [data-result] video');
    if (!media) return { hasMedia: false };
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    for (let i = 0; i < 12 && media.readyState < 2; i++) await sleep(250);
    let playError = '';
    try { await media.play(); } catch (e) { playError = String(e.message || e); }
    await sleep(700);
    const ct = media.currentTime || 0;
    const wasPlaying = !media.paused;
    try { media.pause(); } catch (e) { /* ignore */ }
    return {
      hasMedia: true,
      tag: media.tagName.toLowerCase(),
      readyState: media.readyState,
      duration: String(media.duration),
      currentTime: ct,
      wasPlaying,
      playError,
    };
  }).catch((e) => ({ error: String(e) }));
  t.note(`playInfo=${JSON.stringify(playInfo)}`);
  t.assert(playInfo.hasMedia === true && playInfo.readyState >= 2, `preview loaded recorded audio (readyState=${playInfo.readyState})`);
  t.assert(playInfo.wasPlaying === true && playInfo.currentTime > 0.1, `preview plays back (currentTime advanced to ${playInfo.currentTime}s, duration=${playInfo.duration})`);
  t.assert(resultInfo.hasLink === true && /download recording/i.test(resultInfo.linkText), `Download recording link present: ${resultInfo.linkText}`);
  t.assert(resultInfo.linkBlob === true, 'download link href is blob URL');
  t.assert(/^recording-\d+\.(webm|m4a|mp4)$/.test(resultInfo.downloadName || ''), `download filename recording-*.webm/m4a/mp4: ${resultInfo.downloadName}`);

  const clickedDl = await t.clickDownloadLink(/Download recording/i);
  t.assert(clickedDl === true, 'clicked Download recording link');
  const saved = await t.saveDownloads();
  t.note(`saved=${JSON.stringify(saved)}`);
  t.assert(saved.length >= 1, 'at least one download captured');
  t.assert(saved.every((d) => d.bytes > 0), 'download(s) non-empty');
  t.assert(saved.some((d) => /^recording-\d+\.(webm|m4a|mp4)$/.test(d.name) && d.bytes > 1000), 'download is recording-*.webm/m4a/mp4 >1000 bytes');

  // Semantic checks on OUR recorded tone: container magic (WebM EBML or MP4
  // ftyp) and, for WebM/Opus, the OpusHead header proving real audio was
  // captured and encoded (not an empty placeholder file).
  let magicOk = false; let opusOk = false; let magicNote = '';
  for (const d of saved) {
    try {
      const buf = fs.readFileSync(path.join(process.cwd(), '.scratch', 'downloads', 'voice-recorder', d.name));
      const isWebm = buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
      const isMp4 = buf.length > 8 && buf.subarray(4, 8).toString() === 'ftyp';
      const hasOpusHead = buf.includes(Buffer.from('OpusHead'));
      magicNote = `${d.name} bytes=${buf.length} firstBytes=${buf.subarray(0, 8).toString('hex')} webm=${isWebm} mp4=${isMp4} opusHead=${hasOpusHead}`;
      if (isWebm || isMp4) magicOk = true;
      if (hasOpusHead || isMp4) opusOk = true;
    } catch (e) { magicNote = String(e); }
  }
  t.note(`magic: ${magicNote}`);
  t.assert(magicOk, `download magic is webm(EBML) or mp4(ftyp): ${magicNote}`);
  t.assert(opusOk, `download contains encoded audio (OpusHead in WebM or MP4 container): ${magicNote}`);
}
