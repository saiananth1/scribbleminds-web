/**
 * Compact QR Code generator (byte mode, error-correction level M, versions 1-9).
 * Fixed data mask (0) — format information bits encode it, so any standard
 * scanner decodes the result. Produces a boolean module matrix plus SVG.
 */

const CAPACITY_M = [14, 26, 42, 62, 84, 106, 122, 152, 180]; // max bytes, versions 1..9
const TOTAL_CODEWORDS = [26, 44, 70, 100, 134, 172, 196, 242, 292];
const ECC_PER_BLOCK_M = [10, 16, 26, 18, 24, 16, 18, 22, 22];
// [group1Blocks, group1DataCodewords, group2Blocks, group2DataCodewords]
const BLOCKS_M: [number, number, number, number][] = [
  [1, 16, 0, 0],
  [1, 28, 0, 0],
  [1, 44, 0, 0],
  [2, 32, 0, 0],
  [2, 43, 0, 0],
  [4, 27, 0, 0],
  [4, 31, 0, 0],
  [2, 38, 2, 39],
  [3, 36, 2, 37],
];
const ALIGNMENT_CENTERS: number[][] = [
  [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46],
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) GF_EXP[i] = GF_EXP[i - 255];
}

function gfMul(a: number, b: number): number {
  return a && b ? GF_EXP[GF_LOG[a] + GF_LOG[b]] : 0;
}

function rsDivisor(degree: number): number[] {
  const result = new Array<number>(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i += 1) {
    for (let j = 0; j < result.length; j += 1) {
      result[j] = gfMul(result[j], root);
      if (j + 1 < result.length) result[j] ^= result[j + 1];
    }
    root = gfMul(root, 0x02);
  }
  return result;
}

function rsRemainder(data: Uint8Array, divisor: number[]): Uint8Array {
  const result = new Uint8Array(divisor.length);
  for (const b of data) {
    const factor = b ^ result[0];
    result.copyWithin(0, 1);
    result[result.length - 1] = 0;
    for (let i = 0; i < divisor.length; i += 1) {
      result[i] ^= gfMul(divisor[i], factor);
    }
  }
  return result;
}

export interface QrMatrix {
  size: number;
  version: number;
  modules: boolean[][]; // [y][x], true = dark
}

export function encodeQr(text: string): QrMatrix {
  const bytes = new TextEncoder().encode(text);
  const versionIdx = CAPACITY_M.findIndex((cap) => bytes.length <= cap);
  if (versionIdx < 0) throw new Error(`Text is too long for a local QR code (max ${CAPACITY_M[8]} bytes at ECC medium). Shorten it or split it across codes.`);
  const version = versionIdx + 1;
  const size = version * 4 + 17;
  const [g1Blocks, g1Len, g2Blocks, g2Len] = BLOCKS_M[versionIdx];
  const dataCapacity = g1Blocks * g1Len + g2Blocks * g2Len;

  // Bit stream: mode (0100), length (8 bits, versions 1-9), data, terminator, padding.
  const bits: number[] = [];
  const appendBits = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
  };
  appendBits(0b0100, 4);
  appendBits(bytes.length, 8);
  for (const b of bytes) appendBits(b, 8);
  const capacityBits = dataCapacity * 8;
  appendBits(0, Math.min(4, capacityBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);
  const dataCodewords = new Uint8Array(dataCapacity);
  for (let i = 0; i < bits.length; i += 1) {
    if (bits[i]) dataCodewords[i >>> 3] |= 0x80 >>> (i & 7);
  }
  for (let i = bits.length >>> 3, pad = 0xec; i < dataCapacity; i += 1, pad ^= 0xec ^ 0x11) {
    dataCodewords[i] = pad;
  }

  // Blocks + ECC + interleave.
  const eccLen = ECC_PER_BLOCK_M[versionIdx];
  const divisor = rsDivisor(eccLen);
  const blocks: Uint8Array[] = [];
  const eccBlocks: Uint8Array[] = [];
  {
    let offset = 0;
    const takeBlocks = (count: number, len: number) => {
      for (let i = 0; i < count; i += 1) {
        const block = dataCodewords.subarray(offset, offset + len);
        offset += len;
        blocks.push(block);
        eccBlocks.push(rsRemainder(block, divisor));
      }
    };
    takeBlocks(g1Blocks, g1Len);
    takeBlocks(g2Blocks, g2Len);
  }
  const finalBits: number[] = [];
  const appendByteBits = (arr: Uint8Array, index: number) => {
    const byte = arr[index];
    for (let i = 7; i >= 0; i -= 1) finalBits.push((byte >>> i) & 1);
  };
  const maxDataLen = Math.max(g1Len, g2Len);
  for (let i = 0; i < maxDataLen; i += 1) {
    for (const block of blocks) if (i < block.length) appendByteBits(block, i);
  }
  for (let i = 0; i < eccLen; i += 1) {
    for (const ecc of eccBlocks) appendByteBits(ecc, i);
  }
  void TOTAL_CODEWORDS;

  // Module matrix with function patterns.
  const modules: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const isFunction: boolean[][] = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const setFunction = (x: number, y: number, dark: boolean) => {
    if (x >= 0 && x < size && y >= 0 && y < size) {
      modules[y][x] = dark;
      isFunction[y][x] = true;
    }
  };

  const drawFinder = (x0: number, y0: number) => {
    for (let dy = -1; dy <= 7; dy += 1) {
      for (let dx = -1; dx <= 7; dx += 1) {
        const dark = (dx >= 0 && dx <= 6 && (dy === 0 || dy === 6))
          || (dy >= 0 && dy <= 6 && (dx === 0 || dx === 6))
          || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4);
        setFunction(x0 + dx, y0 + dy, dark);
      }
    }
  };
  // Timing patterns first; finder patterns overwrite the ends.
  for (let i = 0; i < size; i += 1) {
    setFunction(6, i, i % 2 === 0);
    setFunction(i, 6, i % 2 === 0);
  }
  drawFinder(0, 0);
  drawFinder(size - 7, 0);
  drawFinder(0, size - 7);

  const centers = ALIGNMENT_CENTERS[versionIdx];
  for (const cy of centers) {
    for (const cx of centers) {
      const overlapsFinder = (cx <= 8 && cy <= 8) || (cx >= size - 9 && cy <= 8) || (cx <= 8 && cy >= size - 9);
      if (overlapsFinder) continue;
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          setFunction(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }
  }

  // Reserve format information areas (filled after masking).
  for (let i = 0; i <= 8; i += 1) {
    setFunction(8, i, false);
    setFunction(i, 8, false);
  }
  for (let i = 0; i < 8; i += 1) {
    setFunction(size - 1 - i, 8, false);
    setFunction(8, size - 1 - i, false);
  }
  setFunction(8, size - 8, true); // dark module

  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i += 1) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const versionBits = (version << 12) | rem;
    for (let i = 0; i < 18; i += 1) {
      const dark = ((versionBits >>> i) & 1) === 1;
      setFunction(size - 11 + (i % 3), (i / 3) | 0, dark);
      setFunction((i / 3) | 0, size - 11 + (i % 3), dark);
    }
  }

  // Data placement (zig-zag), mask 0: invert where (row + col) % 2 === 0.
  let bitIndex = 0;
  const nextBit = () => {
    const bit = bitIndex < finalBits.length ? finalBits[bitIndex] === 1 : false;
    bitIndex += 1;
    return bit;
  };
  let upward = true;
  for (let colPair = size - 1; colPair > 0; colPair -= 2) {
    if (colPair === 6) colPair = 5;
    for (let v = 0; v < size; v += 1) {
      const row = upward ? size - 1 - v : v;
      for (let d = 0; d < 2; d += 1) {
        const col = colPair - d;
        if (!isFunction[row][col]) {
          let dark = nextBit();
          if ((row + col) % 2 === 0) dark = !dark;
          modules[row][col] = dark;
        }
      }
    }
    upward = !upward;
  }

  // Format information: ECC level M (00) + mask 0 (000), BCH(15,5), xor 0x5412.
  {
    let data = 0b00000; // M=00, mask=000
    let rem = data;
    for (let i = 0; i < 10; i += 1) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const formatBits = ((data << 10) | rem) ^ 0x5412;
    const bitAt = (i: number) => ((formatBits >>> i) & 1) === 1; // i: 0 = LSB
    // Copy 1 (around top-left finder): bit 0 (LSB) at (8,0), increasing along the path.
    const pos1: [number, number][] = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
    ];
    pos1.forEach(([x, y], idx) => { modules[y][x] = bitAt(idx); });
    // Copy 2 (split between top-right row and bottom-left column), LSB first.
    for (let i = 0; i < 8; i += 1) modules[8][size - 1 - i] = bitAt(i);
    for (let i = 8; i < 15; i += 1) modules[size - 15 + i][8] = bitAt(i);
    modules[size - 8][8] = true; // dark module
  }

  return { size, version, modules };
}

export function qrToSvg(modules: boolean[][], size: number, scale = 8, foreground = '#051c2c', background = '#ffffff'): string {
  const quiet = 4;
  const dim = (size + quiet * 2) * scale;
  let rects = '';
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (modules[y][x]) rects += `<rect x="${(x + quiet) * scale}" y="${(y + quiet) * scale}" width="${scale}" height="${scale}"/>`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${dim}" height="${dim}" viewBox="0 0 ${dim} ${dim}"><rect width="${dim}" height="${dim}" fill="${background}"/><g fill="${foreground}">${rects}</g></svg>`;
}
