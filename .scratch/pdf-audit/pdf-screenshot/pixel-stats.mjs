import { readdir } from 'node:fs/promises';
import sharp from 'sharp';

const dir = '/Users/sai/Documents/Scribbleminds/.scratch/pdf-audit/pdf-screenshot/downloads';
for (const name of (await readdir(dir)).sort()) {
  if (!name.endsWith('.png')) continue;
  const { data, info } = await sharp(`${dir}/${name}`).raw().toBuffer({ resolveWithObject: true });
  let lo = 255, hi = 0, sum = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    for (let c = 0; c < 3; c += 1) {
      const v = data[i + c];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
      sum += v;
    }
  }
  const mean = sum / (data.length / info.channels * 3);
  console.log(`${name}: ${info.width}x${info.height} range=${lo}-${hi} mean=${mean.toFixed(1)}${hi === lo ? ' UNIFORM' : ''}`);
}
