import type { WorkbenchOutput } from '../types';

function detectDelimiter(text: string): string {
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

function parseCsv(text: string, delimiter = detectDelimiter(text)): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') { cell += '"'; i += 1; }
      else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === delimiter) { row.push(cell); cell = ''; }
    else if (ch === '\r' && next === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i += 1; }
    else if (ch === '\n' || ch === '\r') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell.length > 0 || row.length > 0) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim() !== ''));
}

function toCsv(rows: (string | number | boolean)[][], delimiter = ','): string {
  return rows
    .map((row) => row.map((val) => {
      const s = String(val ?? '');
      return s.includes(delimiter) || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(delimiter))
    .join('\n');
}

function parseNumbers(raw: string): number[] {
  return raw.split(/[\s,;]+/).map((s) => Number(s)).filter((n) => Number.isFinite(n));
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return lo === hi ? sorted[lo] : sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

const FIRST = ['Alice', 'Bob', 'Carol', 'David', 'Emma', 'Frank', 'Grace', 'Hugo', 'Ivy', 'Jonah', 'Kira', 'Liam', 'Maya', 'Noah', 'Olivia', 'Peter', 'Quinn', 'Rosa', 'Sam', 'Tara'];
const LAST = ['Smith', 'Johnson', 'Garcia', 'Kim', 'Novak', 'Patel', 'Haddad', 'Muller', 'Rossi', 'Dubois', 'Nagy', 'Singh', 'Costa', 'Larsen', 'Ivanov', 'Moreau'];
const CITIES = ['New York', 'Tokyo', 'Berlin', 'Toronto', 'Sydney', 'Lisbon', 'Oslo', 'Nairobi', 'Seoul', 'Austin'];
const DOMAINS = ['example.com', 'mail.org', 'corp.net', 'team.io'];

function seededRandom(seed: number) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function mockRows(count: number, rand: () => number): Record<string, string | number>[] {
  const rows: Record<string, string | number>[] = [];
  for (let i = 0; i < count; i += 1) {
    const first = FIRST[Math.floor(rand() * FIRST.length)];
    const last = LAST[Math.floor(rand() * LAST.length)];
    const name = `${first} ${last}`;
    const amount = Math.round((10 + rand() * 990) * 100) / 100;
    const day = 1 + Math.floor(rand() * 28);
    rows.push({
      id: i + 1,
      name,
      email: `${first.toLowerCase()}.${last.toLowerCase()}@${DOMAINS[Math.floor(rand() * DOMAINS.length)]}`,
      city: CITIES[Math.floor(rand() * CITIES.length)],
      amount,
      active: rand() > 0.35 ? 'true' : 'false',
      created_at: `2026-${String(1 + Math.floor(rand() * 12)).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    });
  }
  return rows;
}

export async function processDataExtras(
  slug: string,
  values: Record<string, unknown>,
): Promise<WorkbenchOutput | null> {
  const input = String(values.input || '');

  if (slug === 'standard-deviation') {
    const nums = parseNumbers(input);
    if (!nums.length) throw new Error('Enter at least one number.');
    const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
    const variancePop = nums.reduce((s, n) => s + (n - mean) ** 2, 0) / nums.length;
    const varianceSample = nums.length > 1 ? nums.reduce((s, n) => s + (n - mean) ** 2, 0) / (nums.length - 1) : 0;
    return {
      meta: `Population SD ${Math.sqrt(variancePop).toFixed(4)} · Sample SD ${Math.sqrt(varianceSample).toFixed(4)}`,
      rows: [
        ['Metric', 'Value'],
        ['Count', String(nums.length)],
        ['Mean', mean.toFixed(4)],
        ['Variance (population)', variancePop.toFixed(4)],
        ['Std. deviation (population)', Math.sqrt(variancePop).toFixed(4)],
        ['Variance (sample)', varianceSample.toFixed(4)],
        ['Std. deviation (sample)', Math.sqrt(varianceSample).toFixed(4)],
      ],
    };
  }

  if (slug === 'percentile-calculator') {
    const nums = parseNumbers(input).sort((a, b) => a - b);
    if (!nums.length) throw new Error('Enter at least one number.');
    const rows: string[][] = [['Percentile', 'Value']];
    for (const p of [0, 10, 25, 50, 75, 90, 95, 99, 100]) rows.push([`P${p}`, percentile(nums, p).toFixed(4)]);
    const target = Math.max(0, Math.min(100, Number(values.percentile) || 50));
    rows.push([`Custom P${target}`, percentile(nums, target).toFixed(4)]);
    return { meta: `${nums.length} value(s) · median (P50) = ${percentile(nums, 50).toFixed(4)}`, rows };
  }

  if (slug === 'mock-data-generator' || slug === 'mock-csv') {
    const count = Math.max(1, Math.min(500, Math.round(Number(values.count) || 10)));
    const seed = Math.round(Number(values.seed) || 42);
    const rows = mockRows(count, seededRandom(seed));
    const format = slug === 'mock-csv' ? 'csv' : String(values.format || 'json');
    if (format === 'csv') {
      const headers = Object.keys(rows[0]);
      const text = toCsv([headers, ...rows.map((r) => headers.map((h) => String(r[h])))]);
      return { meta: `Generated ${count} mock row(s) (seed ${seed}).`, text, downloads: [{ filename: 'mock-data.csv', blob: new Blob([text], { type: 'text/csv' }) }] };
    }
    if (format === 'sql') {
      const headers = Object.keys(rows[0]);
      const text = rows.map((r) => `INSERT INTO users (${headers.join(', ')}) VALUES (${headers.map((h) => (typeof r[h] === 'number' ? String(r[h]) : `'${String(r[h]).replace(/'/g, "''")}'`)).join(', ')});`).join('\n');
      return { meta: `Generated ${count} mock INSERT(s).`, text, format: 'code' };
    }
    if (format === 'typescript') {
      const text = `export interface User { ${Object.keys(rows[0]).map((h) => `${h}: ${typeof rows[0][h] === 'number' ? 'number' : 'string'}`).join('; ')} }\n\nexport const users: User[] = ${JSON.stringify(rows, null, 2)};`;
      return { meta: `Generated ${count} typed mock row(s).`, text, format: 'code' };
    }
    const text = JSON.stringify(rows, null, 2);
    return { meta: `Generated ${count} mock row(s) (seed ${seed}).`, text, format: 'json', downloads: [{ filename: 'mock-data.json', blob: new Blob([text], { type: 'application/json' }) }] };
  }

  if (slug === 'json-validator') {
    try {
      const parsed: unknown = JSON.parse(input);
      const kind = Array.isArray(parsed) ? 'array' : parsed === null ? 'null' : typeof parsed;
      return { meta: `Valid JSON (${kind}).`, text: JSON.stringify(parsed, null, 2), format: 'json' };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const posMatch = /position\s+(\d+)/i.exec(message);
      let where = '';
      if (posMatch) {
        const pos = Number(posMatch[1]);
        const before = input.slice(0, pos);
        const line = before.split('\n').length;
        const col = pos - before.lastIndexOf('\n');
        where = `Error at line ${line}, column ${col} (offset ${pos}): …${input.slice(Math.max(0, pos - 20), pos + 20).replace(/\n/g, ' ')}…`;
      }
      return { meta: 'Invalid JSON.', text: [message, where].filter(Boolean).join('\n') };
    }
  }

  if (slug === 'json-viewer') {
    try {
      const parsed: unknown = JSON.parse(input);
      const lines: string[] = [];
      const walk = (value: unknown, path: string, depth: number) => {
        const pad = '  '.repeat(depth);
        if (Array.isArray(value)) {
          lines.push(`${pad}${path} — array[${value.length}]`);
          value.slice(0, 200).forEach((v, i) => walk(v, `${path}[${i}]`, depth + 1));
          if (value.length > 200) lines.push(`${pad}  … ${value.length - 200} more items`);
        } else if (value && typeof value === 'object') {
          const entries = Object.entries(value);
          lines.push(`${pad}${path} — object{${entries.length}}`);
          entries.slice(0, 200).forEach(([k, v]) => walk(v, `${path}.${k}`, depth + 1));
        } else {
          lines.push(`${pad}${path} = ${JSON.stringify(value)}`);
        }
      };
      walk(parsed, '$', 0);
      return { meta: `Tree view, ${lines.length} node(s).`, text: lines.join('\n') };
    } catch (err) {
      throw new Error(`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (slug === 'json-studio') {
    const mode = String(values.mode || 'format');
    try {
      const parsed: unknown = JSON.parse(input);
      if (mode === 'minify') return { text: JSON.stringify(parsed), format: 'json', meta: 'Minified JSON.' };
      if (mode === 'path') {
        const path = String(values.path || '$').trim();
        let cur: unknown = parsed;
        const cleaned = path.replace(/^\$\.?/, '');
        for (const part of cleaned.split('.').filter(Boolean)) {
          const m = /^([^[]+)(?:\[(\d+)\])?$/.exec(part);
          if (!m) throw new Error(`Unsupported path segment: ${part}`);
          if (cur && typeof cur === 'object') cur = (cur as Record<string, unknown>)[m[1]];
          if (m[2] !== undefined && Array.isArray(cur)) cur = cur[Number(m[2])];
        }
        return { meta: `Value at ${path}`, text: JSON.stringify(cur, null, 2) ?? 'undefined', format: 'json' };
      }
      return { text: JSON.stringify(parsed, null, 2), format: 'json', meta: 'Formatted JSON (2-space indent).' };
    } catch (err) {
      return { meta: 'JSON error.', text: err instanceof Error ? err.message : String(err) };
    }
  }

  if (slug === 'json-schema') {
    let parsed: unknown;
    try {
      parsed = JSON.parse(input);
    } catch {
      throw new Error('Enter valid JSON to infer a schema.');
    }
    const infer = (value: unknown): unknown => {
      if (Array.isArray(value)) {
        return { type: 'array', items: value.length ? infer(value[0]) : {}, minItems: value.length };
      }
      if (value && typeof value === 'object') {
        const properties: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(value)) properties[k] = infer(v);
        return { type: 'object', properties, required: Object.keys(properties) };
      }
      if (value === null) return { type: 'null' };
      return { type: typeof value === 'number' ? (Number.isInteger(value) ? 'integer' : 'number') : typeof value };
    };
    const schema = { $schema: 'https://json-schema.org/draft/2020-12/schema', ...infer(parsed) as object };
    const text = JSON.stringify(schema, null, 2);
    return { meta: 'Inferred JSON Schema (draft 2020-12).', text, format: 'json', downloads: [{ filename: 'schema.json', blob: new Blob([text], { type: 'application/json' }) }] };
  }

  if (slug === 'json-diff') {
    let left: unknown;
    let right: unknown;
    try {
      left = JSON.parse(String(values.left || ''));
      right = JSON.parse(String(values.right || ''));
    } catch {
      throw new Error('Both inputs must be valid JSON.');
    }
    const diffs: string[] = [];
    const walk = (a: unknown, b: unknown, path: string) => {
      if (JSON.stringify(a) === JSON.stringify(b)) return;
      if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
        const keys = new Set([...Object.keys(a as object), ...Object.keys(b as object)]);
        for (const k of keys) walk((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${path}.${k}`);
        return;
      }
      if (Array.isArray(a) && Array.isArray(b)) {
        const max = Math.max(a.length, b.length);
        for (let i = 0; i < max; i += 1) walk(a[i], b[i], `${path}[${i}]`);
        return;
      }
      diffs.push(`${path}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`);
    };
    walk(left, right, '$');
    return {
      meta: diffs.length ? `${diffs.length} difference(s) (key order ignored).` : 'Documents are equal (key order ignored).',
      text: diffs.join('\n') || 'No differences.',
      rows: [['Path', 'Change'], ...diffs.map((d) => { const [p, ...rest] = d.split(': '); return [p, rest.join(': ')]; })],
    };
  }

  if (slug === 'csv-json' || slug === 'json-csv') {
    // Aliases with Jellykit slugs; delegate through this module's own conversions.
    if (slug === 'csv-json') {
      const rows = parseCsv(input);
      if (rows.length < 2) throw new Error('CSV needs a header row and at least one data row.');
      const headers = rows[0].map((h) => h.trim());
      const out = rows.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ''])));
      return { meta: `Converted ${out.length} row(s) to JSON.`, text: JSON.stringify(out, null, 2), format: 'json' };
    }
    const parsed: unknown = JSON.parse(input);
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    const headers = [...new Set(arr.flatMap((r) => (r && typeof r === 'object' ? Object.keys(r as object) : [])))];
    const text = toCsv([headers, ...arr.map((r) => headers.map((h) => String((r as Record<string, unknown>)?.[h] ?? '')))]);
    return { meta: `Converted ${arr.length} object(s) to CSV.`, text };
  }

  const rows = parseCsv(input);
  if (!rows.length) {
    if (['csv-studio', 'csv-analyzer', 'csv-chart', 'csv-missing', 'csv-split-column', 'csv-merge-columns', 'csv-sort-filter', 'csv-validator', 'csv-formatter'].includes(slug)) {
      throw new Error('Enter CSV text (or import a .csv file) first.');
    }
    return null;
  }
  const headers = rows[0].map((h) => h.trim() || `column${rows[0].indexOf(h) + 1}`);
  const dataRows = rows.slice(1);

  if (slug === 'csv-formatter') {
    const delim = String(values.delimiter || ',') === '\\t' ? '\t' : String(values.delimiter || ',').slice(0, 1);
    const text = toCsv(rows.map((r) => r.map((c) => c.trim())), delim);
    return { meta: `Reformatted ${rows.length} row(s) with “${delim === '\t' ? 'TAB' : delim}” delimiter, trimmed cells, LF endings.`, text };
  }

  if (slug === 'csv-validator') {
    const problems: string[] = [];
    const seen = new Set<string>();
    for (const h of headers) {
      if (!h.trim()) problems.push('A header cell is empty.');
      const key = h.toLowerCase();
      if (seen.has(key)) problems.push(`Duplicate header: “${h}”.`);
      seen.add(key);
    }
    dataRows.forEach((r, i) => {
      if (r.length !== headers.length) problems.push(`Row ${i + 2} has ${r.length} cell(s), expected ${headers.length}.`);
    });
    const emptyCells = dataRows.reduce((s, r) => s + r.filter((c) => !c.trim()).length, 0);
    return {
      meta: problems.length ? `${problems.length} problem(s) found.` : 'CSV looks valid: headers unique, all rows rectangular.',
      rows: [['Check', 'Result'], ['Columns', String(headers.length)], ['Data rows', String(dataRows.length)], ['Empty cells', String(emptyCells)], ['Problems', problems.length ? problems.join(' ') : 'None']],
    };
  }

  if (slug === 'csv-missing') {
    const counts = headers.map((h, ci) => dataRows.filter((r) => !String(r[ci] ?? '').trim()).length);
    const totalMissing = counts.reduce((a, b) => a + b, 0);
    return {
      meta: `${totalMissing} empty cell(s) across ${dataRows.length} row(s).`,
      rows: [['Column', 'Empty', 'Filled', 'Missing %'], ...headers.map((h, i) => [h, String(counts[i]), String(dataRows.length - counts[i]), dataRows.length ? `${((counts[i] / dataRows.length) * 100).toFixed(1)}%` : '—'])],
    };
  }

  if (slug === 'csv-analyzer') {
    const summaries = headers.map((h, ci) => {
      const values = dataRows.map((r) => String(r[ci] ?? '').trim());
      const nums = values.map(Number).filter((n) => Number.isFinite(n) && String(values[values.indexOf(String(n))] ?? '') !== '');
      const numeric = values.filter((v) => v !== '' && Number.isFinite(Number(v))).length;
      const isNum = numeric > values.filter(Boolean).length * 0.8 && numeric > 0;
      const sortedNums = [...nums].sort((a, b) => a - b);
      const mean = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
      const distinct = new Set(values).size;
      return {
        h,
        type: isNum ? 'number' : 'text',
        count: values.filter(Boolean).length,
        missing: values.filter((v) => !v).length,
        distinct,
        min: isNum ? String(Math.min(...nums)) : '—',
        max: isNum ? String(Math.max(...nums)) : '—',
        mean: isNum ? mean.toFixed(2) : '—',
        median: isNum ? percentile(sortedNums, 50).toFixed(2) : '—',
      };
    });
    return {
      meta: `${headers.length} column(s) · ${dataRows.length} data row(s).`,
      rows: [['Column', 'Type', 'Filled', 'Missing', 'Distinct', 'Min', 'Max', 'Mean', 'Median'], ...summaries.map((s) => [s.h, s.type, String(s.count), String(s.missing), String(s.distinct), s.min, s.max, s.mean, s.median])],
    };
  }

  if (slug === 'csv-split-column') {
    const colName = String(values.column || headers[0]);
    const ci = Math.max(0, headers.indexOf(colName) >= 0 ? headers.indexOf(colName) : Number(values.columnIndex) || 0);
    const parts = Math.max(2, Math.min(6, Math.round(Number(values.parts) || 2)));
    const outRows = [headers.flatMap((h, i) => (i === ci ? Array.from({ length: parts }, (_, p) => `${h}_${p + 1}`) : [h]))];
    for (const r of dataRows) {
      const cell = String(r[ci] ?? '');
      const chunks = cell.match(new RegExp(`[^\\s]{1,${Math.max(1, Math.ceil(cell.length / parts))}}`, 'g')) ?? [cell];
      const pieces = Array.from({ length: parts }, (_, p) => chunks[p] ?? '');
      outRows.push(r.flatMap((c, i) => (i === ci ? pieces : [c])));
    }
    const text = toCsv(outRows);
    return { meta: `Split “${headers[ci]}” into ${parts} column(s).`, text, rows: outRows.slice(0, 50) };
  }

  if (slug === 'csv-merge-columns') {
    const separator = String(values.separator ?? ' ');
    const from = new Set(String(values.columns || headers.slice(0, 2).join(',')).split(',').map((s) => s.trim()).filter(Boolean));
    const keep = values.keepOriginal !== false;
    const pickedIdx = headers.map((h, i) => (from.has(h) ? i : -1)).filter((i) => i >= 0);
    const keptIdx = headers.map((h, i) => (keep || !pickedIdx.includes(i) ? i : -1)).filter((i) => i >= 0 && !pickedIdx.includes(i));
    const mergedName = String(values.mergedName || 'combined');
    const outRows = [[...keptIdx.map((i) => headers[i]), mergedName]];
    for (const r of dataRows) {
      outRows.push([...keptIdx.map((i) => r[i] ?? ''), pickedIdx.map((i) => r[i] ?? '').join(separator)]);
    }
    const text = toCsv(outRows);
    return { meta: `Merged ${pickedIdx.length} column(s) with separator “${separator}”.`, text, rows: outRows.slice(0, 50) };
  }

  if (slug === 'csv-sort-filter') {
    const sortName = String(values.sortColumn || headers[0]);
    const ci = Math.max(0, headers.indexOf(sortName));
    const dir = String(values.direction || 'asc') === 'desc' ? -1 : 1;
    const filterText = String(values.filterText || '').toLowerCase();
    const numeric = dataRows.every((r) => !String(r[ci] ?? '').trim() || Number.isFinite(Number(r[ci])));
    let out = [...dataRows].sort((a, b) => {
      const av = String(a[ci] ?? '');
      const bv = String(b[ci] ?? '');
      return dir * (numeric ? Number(av) - Number(bv) : av.localeCompare(bv));
    });
    if (filterText) out = out.filter((r) => r.join(' ').toLowerCase().includes(filterText));
    const text = toCsv([headers, ...out]);
    return { meta: `Sorted by “${headers[ci]}” (${dir === 1 ? 'ascending' : 'descending'}), ${out.length} row(s)${filterText ? ` matching “${filterText}”` : ''}.`, text, rows: [headers, ...out].slice(0, 50) };
  }

  if (slug === 'csv-chart') {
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
      text: svg,
      format: 'code',
      downloads: [{ filename: 'csv-chart.svg', blob: new Blob([svg], { type: 'image/svg+xml' }) }],
    };
  }

  if (slug === 'csv-studio') {
    const cleaned = rows.map((r) => r.map((c) => c.trim()));
    const deduped = cleaned.filter((r, i, arr) => i === 0 || arr.findIndex((x) => x.join('\u0001') === r.join('\u0001')) === i);
    const text = toCsv(deduped);
    return {
      meta: `Studio clean: ${dataRows.length} → ${Math.max(0, deduped.length - 1)} data row(s), trimmed + de-duplicated.`,
      text,
      rows: deduped.slice(0, 50),
      downloads: [{ filename: 'cleaned.csv', blob: new Blob([text], { type: 'text/csv' }) }],
    };
  }

  return null;
}
