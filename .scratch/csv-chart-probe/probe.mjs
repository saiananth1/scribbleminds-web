// Probe: replicates src/tools/suite/data-extras.ts exactly for csv-chart:
// detectDelimiter (lines 3-15), parseCsv (17-37), the rows/headers setup
// (293-301) and the csv-chart branch (410-460). Blob/download stripped;
// svg string, meta, points and geometry are the processor's own outputs.
// Equivalence: the returned svg is character-identical to the processor's
// string for the same input (same template literals, same arithmetic).
import { writeFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

function detectDelimiter(text) {
  const firstLine = text.split(/\r?\n/)[0] ?? '';
  let best = ',';
  let bestCount = 0;
  for (const delim of [',', '\t', ';', '|']) {
    const count = firstLine.split(delim).length - 1;
    if (count > bestCount) {
      bestCount = count;
      best = delim;
    }
  }
  return best;
}

function parseCsv(text, delimiter = detectDelimiter(text)) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') { cell += '"'; i += 1; }
      else if (ch === '"' ) inQuotes = false;
      else cell += ch;
    } else if (ch === '"' ) inQuotes = true;
    else if (ch === delimiter) { row.push(cell); cell = ''; }
    else if (ch === '\r' && next === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i += 1; }
    else if (ch === '\n' || ch === '\r') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell.length > 0 || row.length > 0) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim() !== ''));
}

function chart(input, values = {}) {
  const rows = parseCsv(String(input || ''));
  if (!rows.length) throw new Error('Enter CSV text (or import a .csv file) first.');
  const headers = rows[0].map((h) => h.trim() || `column${rows[0].indexOf(h) + 1}`);
  const dataRows = rows.slice(1);
  const labelCol = 0;
  const valueCol = Math.min(headers.length - 1, Math.max(1, Number(values.valueColumn) || 1));
  const type = String(values.type || 'bar');
  const points = dataRows.map((r) => ({ label: String(r[labelCol] ?? ''), value: Number(r[valueCol]) || 0 })).filter((p) => p.label);
  if (!points.length) throw new Error('No chartable rows found.');
  const max = Math.max(...points.map((p) => Math.abs(p.value)), 1);
  const W = 640;
  const H = 360;
  const pad = 48;
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`;
  svg += `<rect width="${W}" height="${H}" fill="#ffffff"/><text x="${pad}" y="24" font-family="sans-serif" font-size="16" fill="#051c2c">${String(values.title || 'CSV Chart')}</text>`;
  if (type === 'pie') {
    const total = points.reduce((s, p) => s + Math.max(0, p.value), 0) || 1;
    let angle = -Math.PI / 2;
    const cx = W / 2;
    const cy = H / 2;
    const rad = Math.min(W, H) / 2 - 30;
    const colors = ['#2251ff', '#00a9f4', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#14b8a6', '#f97316'];
    points.forEach((p, i) => {
      const sweep = (Math.max(0, p.value) / total) * Math.PI * 2;
      const x1 = cx + rad * Math.cos(angle);
      const y1 = cy + rad * Math.sin(angle);
      angle += sweep;
      const x2 = cx + rad * Math.cos(angle);
      const y2 = cy + rad * Math.sin(angle);
      const large = sweep > Math.PI ? 1 : 0;
      svg += `<path d="M${cx},${cy} L${x1.toFixed(1)},${y1.toFixed(1)} A${rad},${rad} 0 ${large} 1 ${x2.toFixed(1)},${y2.toFixed(1)} Z" fill="${colors[i % colors.length]}" stroke="#fff"/>`;
    });
  } else if (type === 'line') {
    const stepX = (W - pad * 2) / Math.max(1, points.length - 1);
    const coords = points.map((p, i) => `${pad + i * stepX},${H - pad - (Math.abs(p.value) / max) * (H - pad * 2)}`);
    svg += `<polyline points="${coords.join(' ')}" fill="none" stroke="#2251ff" stroke-width="3"/>`;
    points.forEach((p, i) => {
      svg += `<circle cx="${pad + i * stepX}" cy="${H - pad - (Math.abs(p.value) / max) * (H - pad * 2)}" r="4" fill="#2251ff"/><text x="${pad + i * stepX}" y="${H - 12}" font-size="10" text-anchor="middle" fill="#334155">${p.label.slice(0, 12)}</text>`;
    });
  } else {
    const slot = (W - pad * 2) / points.length;
    points.forEach((p, i) => {
      const h = (Math.abs(p.value) / max) * (H - pad * 2);
      svg += `<rect x="${pad + i * slot + 4}" y="${H - pad - h}" width="${Math.max(6, slot - 8)}" height="${h}" fill="#2251ff"/><text x="${pad + i * slot + slot / 2}" y="${H - 12}" font-size="10" text-anchor="middle" fill="#334155">${p.label.slice(0, 12)}</text>`;
    });
  }
  svg += '</svg>';
  return {
    meta: `${type} chart of “${headers[valueCol]}” by “${headers[labelCol]}” (${points.length} points).`,
    svg,
    points,
    headers,
    valueCol,
    max,
    delimiter: detectDelimiter(String(input || '')),
  };
}

const approx = (a, b) => Math.abs(a - b) < 1e-9;
const rects = (svg) => [...svg.matchAll(/<rect x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)" fill="#2251ff"\/>/g)]
  .map((m) => ({ x: Number(m[1]), y: Number(m[2]), width: Number(m[3]), height: Number(m[4]) }));
const texts = (svg) => [...svg.matchAll(/>([^<]*)<\/text>/g)].map((m) => m[1]);
const paths = (svg) => [...svg.matchAll(/<path d="([^"]+)" fill="([^"]+)"/g)].map((m) => ({ d: m[1], fill: m[2] }));

const FIXTURE_CSV = 'month,visitors\nJan,25\nFeb,50\nMar,75\nApr,100\n';
const bar = chart(FIXTURE_CSV, { type: 'bar', valueColumn: 1, title: 'Visitors by month' });
assert.equal(bar.meta, 'bar chart of “visitors” by “month” (4 points).');
assert.deepEqual(bar.points, [
  { label: 'Jan', value: 25 }, { label: 'Feb', value: 50 }, { label: 'Mar', value: 75 }, { label: 'Apr', value: 100 },
]);
assert.equal(bar.max, 100);
assert.ok(bar.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">'));
assert.ok(bar.svg.endsWith('</svg>'));
assert.deepEqual(rects(bar.svg), [
  { x: 52, y: 246, width: 128, height: 66 },
  { x: 188, y: 180, width: 128, height: 132 },
  { x: 324, y: 114, width: 128, height: 198 },
  { x: 460, y: 48, width: 128, height: 264 },
]);
assert.deepEqual(texts(bar.svg), ['Visitors by month', 'Jan', 'Feb', 'Mar', 'Apr']);
assert.equal((bar.svg.match(/<line/g) || []).length, 0, 'no axis/grid lines');

const line = chart(FIXTURE_CSV, { type: 'line', valueColumn: 1, title: 'Visitors by month' });
assert.equal(line.meta, 'line chart of “visitors” by “month” (4 points).');
const poly = line.svg.match(/<polyline points="([^"]+)"/)[1];
assert.equal(poly, '48,246 229.33333333333334,180 410.6666666666667,114 592,48');
assert.equal((line.svg.match(/<circle/g) || []).length, 4);
assert.ok(line.svg.includes('<circle cx="48" cy="246" r="4" fill="#2251ff"/>'));
assert.ok(line.svg.includes('<circle cx="592" cy="48" r="4" fill="#2251ff"/>'));

const pie = chart(FIXTURE_CSV, { type: 'pie', valueColumn: 1, title: 'Visitors by month' });
assert.equal(pie.meta, 'pie chart of “visitors” by “month” (4 points).');
assert.deepEqual(paths(pie.svg).map((p) => p.fill), ['#2251ff', '#00a9f4', '#f59e0b', '#10b981']);
assert.equal(paths(pie.svg)[0].d, 'M320,180 L320.0,30.0 A150,150 0 0 1 408.2,58.6 Z');
assert.deepEqual(texts(pie.svg), ['Visitors by month'], 'pie draws no category labels');

assert.throws(() => chart('', {}), { message: 'Enter CSV text (or import a .csv file) first.' });
assert.throws(() => chart('  \n  \n', {}), { message: 'Enter CSV text (or import a .csv file) first.' });
assert.throws(() => chart('month,visitors\n', {}), { message: 'No chartable rows found.' });
assert.throws(() => chart('month,visitors\n,25\n,50\n', {}), { message: 'No chartable rows found.' });
// Single-column file: valueCol clamps to the last (only) column, so the
// label column is read as its own value column and charts as zeros.
const singleCol = chart('month\nJan\nFeb\n', { type: 'bar', valueColumn: 1 });
assert.equal(singleCol.valueCol, 0);
assert.deepEqual(singleCol.points, [{ label: 'Jan', value: 0 }, { label: 'Feb', value: 0 }]);
assert.equal(singleCol.meta, 'bar chart of “month” by “month” (2 points).');

// Non-numeric values do not refuse: Number(...)||0 makes them zero-height points.
const mixed = chart('label,score\nAlpha,100\nBeta,abc\nGamma,12abc\nDelta,$50\nEpsilon,\nZeta,25%\nEta,-50\nTheta, 50 \n', { type: 'bar', valueColumn: 1 });
assert.equal(mixed.points.length, 8);
assert.deepEqual(mixed.points.map((p) => p.value), [100, 0, 0, 0, 0, 0, -50, 50]);
assert.deepEqual(rects(mixed.svg).map((r) => r.height), [264, 0, 0, 0, 0, 0, 132, 132]);
assert.deepEqual(rects(mixed.svg).map((r) => r.y), [48, 312, 312, 312, 312, 312, 180, 180]);

// Negative pie values contribute zero sweep; total uses positives only.
const negPie = chart('label,score\nDown,-10\nUp,30\n', { type: 'pie', valueColumn: 1 });
assert.equal(paths(negPie.svg).length, 2);
assert.ok(paths(negPie.svg)[0].d.startsWith('M320,180 L320.0,30.0'), paths(negPie.svg)[0].d);
assert.ok(paths(negPie.svg)[1].d.includes(' 1 1 '), 'full-circle slice flagged large-arc');

// Scale floor: max is at least 1, so 0.5 reaches half plot height.
const tiny = chart('label,score\nA,0.5\nB,0.25\n', { type: 'bar', valueColumn: 1 });
assert.equal(tiny.max, 1);
assert.deepEqual(rects(tiny.svg).map((r) => r.height), [132, 66]);

// valueColumn: clamps to min 1 and to the last column; names in meta follow.
const three = 'label,a,b\nJan,10,999\nFeb,20,888\n';
assert.equal(chart(three, { valueColumn: 0 }).valueCol, 1);
assert.equal(chart(three, { valueColumn: 99 }).valueCol, 2);
assert.deepEqual(chart(three, { valueColumn: 2 }).points.map((p) => p.value), [999, 888]);
assert.equal(chart(three, { valueColumn: 2 }).meta, 'bar chart of “b” by “label” (2 points).');
assert.equal(chart(three, { valueColumn: 'x' }).valueCol, 1);

// Empty header cell is renamed column<index+1> (indexOf based) in meta.
const noHead = chart(',score\nJan,10\n', { type: 'bar', valueColumn: 1 });
assert.ok(noHead.meta.includes('by “column1”'), noHead.meta);

// Single data row.
const one = chart('label,score\nOnly,40\n', { type: 'bar', valueColumn: 1 });
assert.deepEqual(rects(one.svg), [{ x: 52, y: 48, width: 536, height: 264 }]);
const oneLine = chart('label,score\nOnly,40\n', { type: 'line', valueColumn: 1 });
assert.equal(oneLine.svg.match(/<polyline points="([^"]+)"/)[1], '48,48');

// Labels truncated to 12 characters (bar and line); default title.
const long = chart('label,score\nLongCategoryName,10\nOther,20\n', { type: 'bar', valueColumn: 1 });
assert.ok(texts(long.svg).includes('LongCategory'));
assert.ok(!long.svg.includes('LongCategoryName'));
assert.ok(texts(long.svg).includes('CSV Chart'), 'default title when title empty');

// Delimiters: detected from first line among , \t ; | (comma wins ties).
assert.equal(chart('label;score\nJan;10\nFeb;20\n', { valueColumn: 1 }).delimiter, ';');
assert.deepEqual(chart('label;score\nJan;10\nFeb;20\n', { valueColumn: 1 }).points.map((p) => p.value), [10, 20]);
assert.equal(chart('label|score\nJan|10\n', { valueColumn: 1 }).delimiter, '|');
assert.equal(chart('label\tscore\nJan\t10\n', { valueColumn: 1 }).delimiter, '\t');
assert.equal(chart('labelscore\nJan10\n', { valueColumn: 1 }).delimiter, ',');
const quoted = chart('name,score\n"Reyes, Amelia",42\nJonas,7\n', { valueColumn: 1 });
assert.equal(quoted.points[0].label, 'Reyes, Amelia');

// Blank/all-empty rows dropped before counting; empty-label rows dropped from points.
const blanks = chart('label,score\n\nJan,10\n,999\nFeb,20\n,,\n', { valueColumn: 1 });
assert.deepEqual(blanks.points, [{ label: 'Jan', value: 10 }, { label: 'Feb', value: 20 }]);
const spaceLabel = chart('label,score\n ,30\nFeb,60\n', { valueColumn: 1 });
assert.equal(spaceLabel.points.length, 2);
assert.equal(spaceLabel.points[0].label, ' ');

// Title/labels inserted raw (no XML escaping in processor).
const raw = chart('label,score\nA&B,10\n', { type: 'bar', valueColumn: 1, title: 'Fish & <Chips>' });
assert.ok(raw.svg.includes('Fish & <Chips>') && raw.svg.includes('A&B'));

// Unknown type falls through to the bar branch.
const other = chart(FIXTURE_CSV, { type: 'scatter', valueColumn: 1 });
assert.ok(other.svg.includes('<rect x="52"') && !other.svg.includes('<circle'));
assert.ok(other.meta.startsWith('scatter chart of'));

// Pie colors cycle every 8 slices.
const nineCsv = `label,score\n${Array.from({ length: 9 }, (_, i) => `P${i + 1},${i + 1}`).join('\n')}\n`;
const nine = chart(nineCsv, { type: 'pie', valueColumn: 1 });
assert.equal(paths(nine.svg)[8].fill, '#2251ff');
assert.ok(approx(150, Math.min(640, 360) / 2 - 30));

mkdirSync('tests/fixtures/examples/csv-chart', { recursive: true });
writeFileSync('tests/fixtures/examples/csv-chart/input.csv', FIXTURE_CSV);
writeFileSync('tests/fixtures/examples/csv-chart/expected-bar.svg', bar.svg);
const cases = {
  fixtureCsv: FIXTURE_CSV,
  bar: { meta: bar.meta, svgBytes: Buffer.byteLength(bar.svg), rects: rects(bar.svg), texts: texts(bar.svg) },
  line: { meta: line.meta, points: poly, circles: (line.svg.match(/<circle/g) || []).length },
  pie: { meta: pie.meta, fills: paths(pie.svg).map((p) => p.fill), firstSweep: paths(pie.svg)[0].d },
};
writeFileSync('tests/fixtures/examples/csv-chart/cases.json', JSON.stringify(cases, null, 2) + '\n');
console.log(JSON.stringify(cases, null, 2));
console.log(`OK csv-chart probe: bar ${Buffer.byteLength(bar.svg)} bytes, rects ${JSON.stringify(rects(bar.svg))}`);
