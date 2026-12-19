function parsePageRanges(text, total) {
  const out = new Set();
  for (const part of String(text || '').split(/[,，]/)) {
    const t = part.trim();
    if (!t) continue;
    const range = /^(\d+)\s*-\s*(\d+)$/.exec(t);
    if (range) {
      const a = Number(range[1]);
      const b = Number(range[2]);
      for (let i = Math.min(a, b); i <= Math.max(a, b); i += 1) if (i >= 1 && i <= total) out.add(i - 1);
    } else if (/^\d+$/.test(t)) {
      const n = Number(t);
      if (n >= 1 && n <= total) out.add(n - 1);
    }
  }
  return [...out].sort((a, b) => a - b);
}
for (const v of ['1-100000000', '1-1000000000', '1-10000000000']) {
  const t0 = performance.now();
  const r = parsePageRanges(v, 12);
  console.log(v, '->', r.length, 'indices in', Math.round(performance.now() - t0), 'ms');
}
