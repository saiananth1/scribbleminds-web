export function encodeGif89a(frames: Uint8ClampedArray[], width: number, height: number, delayCs = 50): Uint8Array<ArrayBuffer> {
  const bytes: number[] = [];
  const str = (s: string) => { for (let i = 0; i < s.length; i += 1) bytes.push(s.charCodeAt(i)); };
  const u16 = (v: number) => bytes.push(v & 0xff, (v >> 8) & 0xff);

  str('GIF89a');
  u16(width);
  u16(height);
  bytes.push(0xf7, 0, 0); // 256 global colors

  // 216 web-safe RGB palette + 40 grayscale ramp entries = 256 colors
  for (let r = 0; r < 6; r += 1) {
    for (let g = 0; g < 6; g += 1) {
      for (let b = 0; b < 6; b += 1) bytes.push(r * 51, g * 51, b * 51);
    }
  }
  for (let i = 0; i < 40; i += 1) {
    const v = Math.round((i / 39) * 255);
    bytes.push(v, v, v);
  }

  // Netscape 2.0 infinite loop extension
  bytes.push(0x21, 0xff, 11);
  str('NETSCAPE2.0');
  bytes.push(3, 1, 0, 0, 0);

  const quantize = (r: number, g: number, b: number) =>
    Math.round((r / 255) * 5) * 36 + Math.round((g / 255) * 5) * 6 + Math.round((b / 255) * 5);

  const encodeLzw = (indices: Uint8Array) => {
    const minCode = 8;
    const clearCode = 1 << minCode;
    const endCode = clearCode + 1;
    let codeSize = minCode + 1;
    let nextCode = endCode + 1;
    let dict = new Map<string, number>();
    const resetDict = () => {
      dict = new Map();
      codeSize = minCode + 1;
      nextCode = endCode + 1;
    };

    const out: number[] = [];
    let bitBuf = 0;
    let bitCount = 0;
    const writeBits = (code: number, size: number) => {
      bitBuf |= code << bitCount;
      bitCount += size;
      while (bitCount >= 8) {
        out.push(bitBuf & 0xff);
        bitBuf >>= 8;
        bitCount -= 8;
      }
    };

    writeBits(clearCode, codeSize);
    let prefix = String(indices[0] ?? 0);
    for (let i = 1; i < indices.length; i += 1) {
      const k = String(indices[i]);
      const combined = `${prefix},${k}`;
      if (dict.has(combined)) {
        prefix = combined;
      } else {
        writeBits(prefix.includes(',') ? dict.get(prefix)! : Number(prefix), codeSize);
        if (nextCode < 4096) {
          dict.set(combined, nextCode);
          nextCode += 1;
          if (nextCode > 1 << codeSize && codeSize < 12) codeSize += 1;
        } else {
          writeBits(clearCode, codeSize);
          resetDict();
        }
        prefix = k;
      }
    }
    writeBits(prefix.includes(',') ? dict.get(prefix)! : Number(prefix), codeSize);
    writeBits(endCode, codeSize);
    if (bitCount > 0) out.push(bitBuf & 0xff);
    return out;
  };

  for (const rgba of frames) {
    bytes.push(0x21, 0xf9, 4, 0);
    u16(delayCs);
    bytes.push(0, 0);
    bytes.push(0x2c);
    u16(0); u16(0); u16(width); u16(height);
    bytes.push(0, 8);

    const indices = new Uint8Array(width * height);
    for (let p = 0; p < indices.length; p += 1) {
      indices[p] = quantize(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2]);
    }
    const lzw = encodeLzw(indices);
    for (let i = 0; i < lzw.length; i += 255) {
      const chunk = lzw.slice(i, i + 255);
      bytes.push(chunk.length, ...chunk);
    }
    bytes.push(0);
  }
  bytes.push(0x3b);
  return new Uint8Array(bytes);
}

