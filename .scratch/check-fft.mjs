import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../src/tools/suite/media-extras.ts', import.meta.url), 'utf8');
const start = src.indexOf('function fftMagnitudes');
const end = src.indexOf('\n}\n', start) + 3;
const code = src.slice(start, end).replace('samples: Float32Array, fftSize: number', 'samples, fftSize').replace(': number[]', '').replaceAll(': number[]', '');
eval(code + '\n;globalThis.fftMagnitudes = fftMagnitudes;');
const fftMagnitudes = globalThis.fftMagnitudes;

// n=8 cosine bin 1 (no window change: function applies Hann always — compare vs naive DFT with same window)
function naive(samples, n) {
  const re = new Float32Array(n); const im = new Float32Array(n);
  for (let i = 0; i < n; i += 1) re[i] = samples[i] * 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1)));
  const mags = [];
  for (let k = 0; k < n / 2; k += 1) {
    let sr = 0, si = 0;
    for (let t = 0; t < n; t += 1) { const a = (-2 * Math.PI * k * t) / n; sr += re[t] * Math.cos(a); si += re[t] * Math.sin(a); }
    mags.push(Math.hypot(sr, si));
  }
  return mags;
}
const cos8 = Float32Array.from({ length: 8 }, (_, i) => Math.cos((2 * Math.PI * i) / 8));
console.log('fft8:', fftMagnitudes(cos8, 8).map((v) => +v.toFixed(2)));
console.log('naive8:', naive(cos8, 8).map((v) => +v.toFixed(2)));

// 440 Hz tone at 48k, n=2048: bin = 440*2048/48000 = 18.77
const sr = 48000, n = 2048;
const tone = Float32Array.from({ length: n }, (_, i) => Math.sin((2 * Math.PI * 440 * i) / sr));
const mags = fftMagnitudes(tone, n);
const naiveMags = naive(tone, n);
let peakBin = 0; for (let i = 0; i < mags.length; i++) if (mags[i] > mags[peakBin]) peakBin = i;
console.log('fft2048 peak bin', peakBin, 'mag', mags[peakBin].toFixed(1), 'bin72', mags[72].toFixed(1));
console.log('naive2048 bin18', naiveMags[18].toFixed(1), 'bin19', naiveMags[19].toFixed(1), 'bin72', naiveMags[72].toFixed(1));
let maxDiff = 0;
for (let i = 0; i < mags.length; i++) maxDiff = Math.max(maxDiff, Math.abs(mags[i] - naiveMags[i]));
console.log('max abs diff vs naive DFT:', maxDiff.toFixed(3));
