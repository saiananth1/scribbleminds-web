// Band-mean analysis using the verbatim (buggy) processor FFT mirror.
// Reproduces the image the tool draws at a given decoded sample rate and
// reports mean blue channel per row band, mirroring what the Playwright
// test measures on the downloaded PNG. Run across rates so test thresholds
// survive browser resampling of the fixtures.
const FFT = 2048, HOP = 1024, ROWS = 128;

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
        re[i + j + len / 2] = ur - vr; im[i + j] = ui - vi; // verbatim bug
        const nwr = cwr * wr - cwi * wi;
        cwi = cwr * wi + cwi * wr; cwr = nwr;
      }
    }
  }
  const mags = [];
  for (let i = 0; i < n / 2; i += 1) mags.push(Math.hypot(re[i], im[i]));
  return mags;
}

const dec = (data) => Float32Array.from(data, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767) / 32768);
const levelOf = (mag) => Math.max(0, Math.min(1, Math.log1p(mag * 8) / Math.log1p(300)));
const blueOf = (lv) => Math.round(44 + lv * 211);
const rowForFreq = (sr, f) => {
  const bin = Math.max(1, Math.floor((f * 2048) / sr));
  let best = 0, bd = 1e9;
  for (let r = 0; r < ROWS; r += 1) {
    const rb = Math.min(1023, Math.max(1, Math.floor(Math.exp(((ROWS - 1 - r) / ROWS) * Math.log(1024)))));
    const d = Math.abs(rb - bin);
    if (d < bd) { bd = d; best = r; }
  }
  return best;
};

function render(ch0, sr) {
  const usable = ch0.subarray(0, Math.min(ch0.length, sr * 60));
  const cols = Math.max(1, Math.floor((usable.length - FFT) / HOP) + 1);
  const width = Math.min(1024, cols);
  const img = [];
  for (let r = 0; r < ROWS; r += 1) img.push(new Array(width).fill(0));
  for (let c = 0; c < width; c += 1) {
    const idx = Math.floor((c / width) * cols) * HOP;
    const mags = fftMagnitudes(usable.subarray(idx, idx + FFT), FFT);
    for (let r = 0; r < ROWS; r += 1) {
      const bin = Math.min(1023, Math.max(1, Math.floor(Math.exp(((ROWS - 1 - r) / ROWS) * Math.log(mags.length)))));
      img[r][c] = blueOf(levelOf(mags[bin]));
    }
  }
  return { img, width };
}
const meanBand = (img, r0, r1, c0, c1) => {
  let s = 0, n = 0;
  for (let r = r0; r <= r1; r += 1) for (let c = c0; c < c1; c += 1) { s += img[r][c]; n += 1; }
  return s / n;
};

for (const sr of [48000, 44100, 22050]) {
  const tone440 = dec(Array.from({ length: sr }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 440 * i) / sr)));
  const steps = dec(Array.from({ length: 2 * sr }, (_, i) => 0.5 * Math.sin((2 * Math.PI * (i < sr ? 440 : 880) * i) / sr)));
  const r440 = rowForFreq(sr, 440);
  const r880 = rowForFreq(sr, 880);
  for (const [name, data] of [['tone440', tone440], ['steps', steps]]) {
    const { img, width } = render(data, sr);
    const half = Math.floor(width / 2);
    const b440 = meanBand(img, r440 - 1, r440 + 1, 0, width);
    const b880 = meanBand(img, r880 - 1, r880 + 1, 0, width);
    const b440L = meanBand(img, r440 - 1, r440 + 1, 0, half);
    const b440R = meanBand(img, r440 - 1, r440 + 1, half, width);
    const b880L = meanBand(img, r880 - 1, r880 + 1, 0, half);
    const b880R = meanBand(img, r880 - 1, r880 + 1, half, width);
    const top = meanBand(img, 0, 9, 0, width);
    console.log(`sr=${sr} ${name} w=${width} r440=${r440} r880=${r880} band440=${b440.toFixed(1)} band880=${b880.toFixed(1)} diff440-880=${(b440 - b880).toFixed(1)} top=${top.toFixed(1)}`);
    console.log(`   left: 440=${b440L.toFixed(1)} 880=${b880L.toFixed(1)} | right: 440=${b440R.toFixed(1)} 880=${b880R.toFixed(1)} | d880(R-L)=${(b880R - b880L).toFixed(1)} d440(L-R)=${(b440L - b440R).toFixed(1)}`);
  }
}
