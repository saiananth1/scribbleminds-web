// Probe for src/tools/definitions/audio-spectrogram/landing.astro
// Writes deterministic 16-bit PCM WAV fixtures, then mirrors the processor's
// STFT (media-extras.ts fftMagnitudes: Hann window + radix-2 FFT, 2048/1024,
// 128 log rows, level = log1p(mag*8)/log1p(300)) in plain JS on the decoded
// channel-0 samples. Canvas rendering itself is browser-side; this mirror
// only establishes which row each tone lands on and how bright it is.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const outDir = dirname(fileURLToPath(import.meta.url));
const SR = 48000;

function writeWav(name, channelsData) {
  const ch = channelsData.length;
  const frames = channelsData[0].length;
  const dataBytes = frames * ch * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + dataBytes, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(ch, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * ch * 2, 28);
  buf.writeUInt16LE(ch * 2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(dataBytes, 40);
  let off = 44;
  for (let i = 0; i < frames; i += 1) {
    for (let c = 0; c < ch; c += 1) {
      buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, channelsData[c][i])) * 32767), off);
      off += 2;
    }
  }
  writeFileSync(`${outDir}/${name}`, buf);
  console.log(`${name}: ${buf.length} bytes, ${frames} frames, ${ch} ch @ ${SR} Hz`);
  return buf;
}

const sine = (freq, amps) => amps.map((_, i) => 0.5 * Math.sin((2 * Math.PI * freq * i) / SR));

// tone440.wav — 1.00 s mono 440 Hz at half level
const tone1s = sine(440, new Array(SR).fill(0));
writeWav('tone440.wav', [tone1s]);

// steps.wav — 2.00 s mono: 0–1 s 440 Hz, 1–2 s 880 Hz, half level throughout
const steps = Array.from({ length: 2 * SR }, (_, i) =>
  0.5 * Math.sin((2 * Math.PI * (i < SR ? 440 : 880) * i) / SR));
writeWav('steps.wav', [steps]);

// stereo.wav — 1.00 s stereo: left 440 Hz, right 880 Hz (right must NOT appear)
writeWav('stereo.wav', [sine(440, new Array(SR).fill(0)), sine(880, new Array(SR).fill(0))]);

// silent.wav — 0.50 s of silence
writeWav('silent.wav', [new Float32Array(Math.floor(SR / 2))]);


// ---- mirror of media-extras.ts fftMagnitudes (Hann + radix-2 FFT) ----
function fftMagnitudes(samples, fftSize) {
  const n = fftSize;
  const re = new Float32Array(n);
  const im = new Float32Array(n);
  re.set(samples.subarray(0, n));
  for (let i = 0; i < n; i += 1) re[i] *= 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1)));
  for (let i = 1, j = 0; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang); const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cwr = 1; let cwi = 0;
      for (let j = 0; j < len / 2; j += 1) {
        const ur = re[i + j]; const ui = im[i + j];
        const vr = re[i + j + len / 2] * cwr - im[i + j + len / 2] * cwi;
        const vi = re[i + j + len / 2] * cwi + im[i + j + len / 2] * cwr;
        re[i + j] = ur + vr; im[i + j] = ui + vi;
        re[i + j + len / 2] = ur - vr; im[i + j] = ui - vi;
        const nwr = cwr * wr - cwi * wi;
        cwi = cwr * wi + cwi * wr; cwr = nwr;
      }
    }
  }
  const mags = [];
  for (let i = 0; i < n / 2; i += 1) mags.push(Math.hypot(re[i], im[i]));
  return mags;
}

const FFT = 2048, HOP = 1024, ROWS = 128;
const rowBin = (r) => Math.min(1023, Math.max(1, Math.floor(Math.exp(((ROWS - 1 - r) / ROWS) * Math.log(1024)))));
const levelOf = (mag) => Math.max(0, Math.min(1, Math.log1p(mag * 8) / Math.log1p(300)));
const rgb = (lv) => [Math.round(5 + lv * 34), Math.round(28 + lv * 81), Math.round(44 + lv * 211)];

function analyse(name, channelFloat) {
  const usable = channelFloat.subarray(0, Math.min(channelFloat.length, SR * 60));
  const cols = Math.max(1, Math.floor((usable.length - FFT) / HOP) + 1);
  const width = Math.min(1024, cols);
  console.log(`\n== ${name}: len=${channelFloat.length} cols=${cols} canvas=${width}x128`);
  for (const c of [0, Math.floor(width / 4), Math.floor(width / 2), width - 1]) {
    const idx = Math.floor((c / width) * cols) * HOP;
    const mags = fftMagnitudes(usable.subarray(idx, idx + FFT), FFT);
    let peakBin = 0;
    for (let b = 1; b < mags.length; b += 1) if (mags[b] > mags[peakBin]) peakBin = b;
    const rows = [];
    for (let r = 0; r < ROWS; r += 1) {
      const bin = rowBin(r);
      rows.push({ r, bin, freq: (bin * SR) / FFT, mag: mags[bin], lv: levelOf(mags[bin]) });
    }
    const top = [...rows].sort((a, b) => b.lv - a.lv).slice(0, 3);
    const sortedLv = rows.map((x) => x.lv).sort((a, b) => a - b);
    const median = sortedLv[64];
    console.log(` col=${c} sampleIdx=${idx} peakBin=${peakBin} (${((peakBin * SR) / FFT).toFixed(1)} Hz) mag=${mags[peakBin].toFixed(1)} lv=${levelOf(mags[peakBin]).toFixed(3)} rgb=${rgb(levelOf(mags[peakBin]))}`);
    console.log(`   brightest rows: ${top.map((t) => `r${t.r}(bin${t.bin},${t.freq.toFixed(0)}Hz,lv${t.lv.toFixed(2)})`).join(' ')} medianLv=${median.toFixed(3)}`);
  }
}

// feed the mirror int16-rounded samples /32768, as a decoder would present them
const dec = (data) => Float32Array.from(data, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767) / 32768);
analyse('tone440 ch0', dec(tone1s));
analyse('steps ch0', dec(steps));
analyse('stereo ch0 (left only is drawn)', dec(sine(440, new Array(SR).fill(0))));
console.log('\n== silent ch0');
analyse('silent ch0', new Float32Array(Math.floor(SR / 2)));

// row for a frequency at a given decoded sample rate (bin = f*2048/sr)
console.log('\n== row(bin) lookup: rows are 0=top');
for (const sr of [22050, 44100, 48000]) {
  const bw = sr / 2048;
  const line = [110, 220, 440, 880, 1760, 3520, 7040].map((f) => {
    const bin = Math.max(1, Math.floor((f * 2048) / sr));
    // invert rowBin: find r minimising |rowBin(r)-bin|
    let best = 0; let bd = 1e9;
    for (let r = 0; r < ROWS; r += 1) { const d = Math.abs(rowBin(r) - bin); if (d < bd) { bd = d; best = r; } }
    return `${f}Hz->r${best}(bin${bin},${(bin * bw).toFixed(0)}Hz)`;
  }).join(' ');
  console.log(`sr=${sr} binWidth=${bw.toFixed(2)}Hz frame=${(2048 / sr * 1000).toFixed(1)}ms hop=${(1024 / sr * 1000).toFixed(1)}ms: ${line}`);
}
console.log(`row step ratio=${Math.pow(1024, 1 / 128).toFixed(4)} rows/octave=${(Math.log(2) / (Math.log(1024) / 128)).toFixed(1)}`);
console.log(`dark rgb=${rgb(0)} bright rgb=${rgb(1)}`);
mkdirSync(outDir, { recursive: true });
