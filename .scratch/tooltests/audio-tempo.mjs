import fs from 'node:fs';
import path from 'node:path';

// PRIMARY custom input: our own 2.00s mono 660 Hz WAV at 22050 Hz,
// deliberately distinct from the shipped fixture (1.2s, 440 Hz) and from
// the default factor (1.25). With factor=2 the tool (media-extras.ts
// renderAudio: playbackRate=factor, outputLength=buf.length/factor)
// must report "Tempo ×2 ..." and produce a ~1.00s WAV (parsed duration
// is authoritative; byte size follows the decoded sample rate, 48000 Hz
// in headless Chromium, so 1.0s mono 16-bit = 96044 bytes).
// A second run at factor=0.5 on sample.wav (1.2s) must report "Tempo ×0.5"
// and double the length (~2.4s), proving the factor is honoured.
function writeCustomWav(filePath) {
  const sr = 22050;
  const seconds = 2;
  const len = sr * seconds;
  const buf = Buffer.alloc(44 + len * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + len * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(len * 2, 40);
  for (let i = 0; i < len; i++) {
    const env = Math.min(1, i / 800, (len - i) / 800);
    const v = Math.sin(2 * Math.PI * 660 * (i / sr)) * 0.45 * env;
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  fs.writeFileSync(filePath, buf);
  return { sr, len, bytes: buf.length };
}

function parseWav(buf) {
  if (!buf || buf.length < 44) return null;
  const channels = buf.readUInt16LE(22);
  const sr = buf.readUInt32LE(24);
  const dataBytes = buf.readUInt32LE(40);
  const duration = sr && channels ? dataBytes / (sr * channels * 2) : NaN;
  return { riff: buf.subarray(0, 4).toString(), wave: buf.subarray(8, 12).toString(), channels, sr, dataBytes, duration, bytes: buf.length };
}

export default async function run(t) {
  await t.goto();
  const h = (await t.heading()) || '';
  t.note(`heading: ${h.trim()}`);
  t.assert(!!h.trim(), 'page heading present');
  t.assert(/audio tempo/i.test(h), `heading is Audio Tempo (got: ${h.trim()})`);

  const body0 = await t.page.locator('body').innerText().catch(() => '');
  t.note(`body snippet: ${body0.slice(0, 700).replace(/\s+/g, ' ')}`);
  t.assert(/choose.*(audio|file)/i.test(body0), 'page shows file chooser label');
  t.assert(/audio tempo/i.test(body0), 'page shows Audio Tempo action/controls');

  const info = await t.page.evaluate(() => {
    const inputs = [...document.querySelectorAll('input,select,textarea')].map(el => ({
      tag: el.tagName, type: el.getAttribute('type'), name: el.getAttribute('name'), id: el.id,
      placeholder: el.getAttribute('placeholder'), value: String(el.value).slice(0, 60),
      labels: el.labels ? [...el.labels].map(l => l.textContent.trim().slice(0, 80)) : [],
    }));
    const buttons = [...document.querySelectorAll('button')].map(b => b.textContent.trim());
    return { inputs, buttons };
  }).catch(() => ({ inputs: [], buttons: [] }));
  t.note(`inputs=${JSON.stringify(info.inputs)} buttons=${JSON.stringify(info.buttons)}`);
  t.assert(info.inputs.some(i => i.type === 'file'), 'has file input');
  t.assert(info.inputs.some(i => i.type === 'number' || i.type === 'range' || /factor/i.test(i.name || '') || /factor/i.test(i.id || '') || (i.labels || []).some(l => /factor|tempo|speed/i.test(l))), 'has factor/number input');
  t.assert(info.buttons.some(b => /audio tempo/i.test(b)), 'primary Audio Tempo button present');
  t.assert(info.buttons.some(b => /try sample/i.test(b)), 'has Try sample button');

  const snap = async () => t.page.evaluate(() => {
    const out = document.querySelector('[data-wb-output]');
    const meta = document.querySelector('[data-wb-meta]');
    const inp = document.querySelector('input[type="file"]');
    const anchors = [...document.querySelectorAll('a')];
    const num = document.querySelector('input[type="number"], input[name="factor"], input[id*="factor" i]');
    return {
      output: out ? (out.textContent || '').trim() : '',
      meta: meta ? (meta.textContent || '').trim() : '',
      fileName: inp && inp.files && inp.files[0] ? inp.files[0].name : '',
      factorValue: num ? String(num.value) : '',
      hasDownloadLink: anchors.some(a => /download/i.test(a.textContent || '') && (a.hasAttribute('download') || (a.getAttribute('href') || '').startsWith('blob:'))),
      linkNames: anchors.filter(a => /download/i.test(a.textContent || '')).map(a => (a.textContent || '').trim().slice(0, 80) + ' href=' + (a.getAttribute('href') || '').slice(0, 40) + ' dl=' + (a.getAttribute('download') || '')),
    };
  }).catch(() => ({ output: '', meta: '', fileName: '', factorValue: '', hasDownloadLink: false, linkNames: [] }));

  const setFactor = async (val) => {
    // Try harness fill by name first, then fall back to first number input.
    let ok = false;
    try { await t.fill('factor', val); ok = true; } catch (e) { t.note(`t.fill factor failed: ${String(e.message || e).slice(0, 160)}`); }
    let s = await snap();
    if (String(s.factorValue) !== String(val)) {
      try { await t.page.locator('input[type="number"]').first().fill(String(val)); ok = true; } catch (e) { t.note(`number fill failed: ${String(e.message || e).slice(0, 160)}`); }
      s = await snap();
    }
    t.note(`factor set attempt val=${val} readback=${s.factorValue}`);
    return s.factorValue;
  };

  const pollFor = async (needleRe, label) => {
    let s = await snap();
    for (let i = 0; i < 80; i++) {
      s = await snap();
      const hay = `${s.meta}\n${s.output}`;
      t.note(`${label} poll${i} meta="${s.meta.slice(0, 200)}" out="${s.output.slice(0, 200).replace(/\s+/g, ' ')}" dl=${s.hasDownloadLink}`);
      const placeholderGone = !/Enter input or click Try sample/i.test(s.output);
      if (placeholderGone && needleRe.test(hay) && s.hasDownloadLink) return s;
      const err = await t.errorText().catch(() => '');
      if (err && needleRe.test(hay)) break;
      if (err && i > 10) { t.note(`${label} poll error: ${err}`); break; }
      await t.page.waitForTimeout(500);
    }
    return s;
  };

  // --- PRIMARY: custom 2s WAV at factor 2 ---
  const customName = 'customer-tempo-qa.wav';
  const customPath = path.join(t.fixtures, customName);
  const src = writeCustomWav(customPath);
  t.note(`custom wav bytes=${src.bytes} sr=${src.sr} samples=${src.len}`);
  t.assert(src.bytes === 88244, `custom wav is 88244 bytes (got ${src.bytes})`);

  await t.uploadFirst([customPath]);
  await t.page.waitForTimeout(500);
  let chosen = await snap();
  t.assert(chosen.fileName === customName, `uploaded ${customName} recognised (got: ${chosen.fileName})`);

  const fv1 = await setFactor('2');
  t.assert(String(fv1) === '2', `factor input reads 2 after fill (got: ${fv1})`);

  await t.clickButton(/audio tempo/i);
  const r1 = await pollFor(/Tempo\s*×\s*2\b/, 'custom-x2');
  t.note(`r1 meta: ${r1.meta}`);
  t.note(`r1 output: ${r1.output.slice(0, 800)}`);
  t.note(`r1 links: ${JSON.stringify(r1.linkNames)}`);
  const err1 = await t.errorText().catch(() => '');
  t.assert(!err1, `no tool error after custom run${err1 ? ': ' + err1 : ''}`);
  t.assert(!/Enter input or click Try sample/i.test(r1.output), 'custom output is not placeholder');
  t.assert(/Tempo\s*×\s*2\b/.test(r1.meta), `meta reports Tempo ×2 for our factor=2 (got: ${r1.meta})`);
  t.assert(/pitch shifts/i.test(r1.meta), `meta mentions pitch shifts (got: ${r1.meta})`);
  t.assert(r1.hasDownloadLink, 'download link present after custom run');

  const hadLink = await t.clickDownloadLink().catch(() => false);
  t.note(`clickDownloadLink: ${hadLink}`);
  await t.page.waitForTimeout(1000);
  let dl = await t.saveDownloads();
  t.note(`downloads1: ${JSON.stringify(dl)}`);
  t.assert(dl.length > 0, `download captured for custom run (got ${dl.length})`);
  if (dl.length) {
    const d = dl[dl.length - 1];
    t.assert(d.bytes > 0, `download non-empty (got ${d.bytes})`);
    t.assert(d.magic === 'wave', `download magic is wave/RIFF (got ${d.magic})`);
    t.assert(/-tempo\.wav$/i.test(d.name || ''), `download filename ends -tempo.wav (got ${d.name})`);
    t.assert((d.name || '').includes('customer-tempo-qa'), `download filename derived from our file stem (got ${d.name})`);
    // Duration is the semantic check (parsed below): 2s / 2 = 1.0s.
    // Byte size depends on the decoded sample rate (Chromium resamples
    // to 48000 Hz here, so 1.0s mono 16-bit = 96044 bytes, larger than
    // the 22050 Hz input despite being half the duration).
    t.assert(d.bytes >= 30000 && d.bytes <= 120000, `download size plausible for 1.0s mono 16-bit WAV in [30000,120000] (got ${d.bytes})`);
    const savedPath = path.join(t.fixtures, '..', 'downloads', 'audio-tempo', d.name);
    const buf = fs.existsSync(savedPath) ? fs.readFileSync(savedPath) : null;
    const parsed = parseWav(buf);
    t.note(`parsed wav: ${JSON.stringify(parsed)}`);
    t.assert(!!parsed && parsed.riff === 'RIFF' && parsed.wave === 'WAVE', 'download header is RIFF/WAVE');
    t.assert(!!parsed && Number.isFinite(parsed.duration) && parsed.duration >= 0.85 && parsed.duration <= 1.15, `download duration ~1.00s (got ${parsed && parsed.duration})`);
    t.assert(!!parsed && parsed.channels === 1, `download is mono 1 channel (got ${parsed && parsed.channels})`);
  }

  // --- SECOND: shipped fixture at factor 0.5 (slow down, double length) ---
  const before2 = (await t.saveDownloads()).length;
  await t.uploadFirst(['sample.wav']);
  await t.page.waitForTimeout(500);
  const fv2 = await setFactor('0.5');
  t.assert(String(fv2) === '0.5', `factor input reads 0.5 after fill (got: ${fv2})`);
  // Ensure the previous ×2 meta cannot satisfy this poll: wait until meta changes.
  await t.page.waitForTimeout(300);
  await t.clickButton(/audio tempo/i);
  const r2 = await pollFor(/Tempo\s*×\s*0\.5\b/, 'fixture-x0.5');
  t.note(`r2 meta: ${r2.meta}`);
  t.note(`r2 output: ${r2.output.slice(0, 800)}`);
  const err2 = await t.errorText().catch(() => '');
  t.assert(!err2, `no tool error after fixture run${err2 ? ': ' + err2 : ''}`);
  t.assert(/Tempo\s*×\s*0\.5\b/.test(r2.meta), `meta reports Tempo ×0.5 for our factor=0.5 (got: ${r2.meta})`);
  t.assert(r2.hasDownloadLink, 'download link present after fixture run');

  const had2 = await t.clickDownloadLink().catch(() => false);
  t.note(`clickDownloadLink2: ${had2}`);
  await t.page.waitForTimeout(1000);
  dl = await t.saveDownloads();
  t.note(`downloads2 (total captured=${dl.length}, before=${before2}): ${JSON.stringify(dl)}`);
  t.assert(dl.length > before2, `second download captured (total ${dl.length} > ${before2})`);
  if (dl.length > before2) {
    const d2 = dl[dl.length - 1];
    t.assert(d2.bytes > 0 && d2.magic === 'wave', `second download non-empty wave (got ${d2.bytes}/${d2.magic})`);
    t.assert(/sample-tempo\.wav$/i.test(d2.name || ''), `second filename is sample-tempo.wav (got ${d2.name})`);
    // 1.2s / 0.5 = 2.4s (parsed duration below is authoritative);
    // at the decoded 48000 Hz rate that is 230444 bytes.
    t.assert(d2.bytes >= 70000 && d2.bytes <= 300000, `second download size plausible for 2.4s mono 16-bit WAV in [70000,300000] (got ${d2.bytes})`);
    const savedPath2 = path.join(t.fixtures, '..', 'downloads', 'audio-tempo', d2.name);
    const buf2 = fs.existsSync(savedPath2) ? fs.readFileSync(savedPath2) : null;
    const p2 = parseWav(buf2);
    t.note(`parsed wav2: ${JSON.stringify(p2)}`);
    t.assert(!!p2 && Number.isFinite(p2.duration) && p2.duration >= 2.0 && p2.duration <= 2.8, `second download duration ~2.40s (got ${p2 && p2.duration})`);
  }
}
