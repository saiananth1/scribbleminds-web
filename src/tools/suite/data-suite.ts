import { processDataExtras } from './data-extras';
import type { WorkbenchSuiteProcessor } from '../types';

function detectDelimiter(text: string, preferred: string): string {
  if (preferred && preferred !== 'auto') return preferred === '\\t' ? '\t' : preferred;
  const firstLine = text.split(/\r?\n/)[0] ?? '';
  const candidates = [',', '\t', ';', '|'];
  let best = ',';
  let bestCount = 0;
  for (const delim of candidates) {
    const count = firstLine.split(delim).length - 1;
    if (count > bestCount) {
      bestCount = count;
      best = delim;
    }
  }
  return best;
}

function parseCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((v) => v.trim() !== ''));
}

function toCsv(rows: string[][], delimiter = ','): string {
  return rows
    .map((row) =>
      row
        .map((val) => {
          const s = String(val ?? '');
          return s.includes(delimiter) || s.includes('"') || s.includes('\n')
            ? `"${s.replace(/"/g, '""')}"`
            : s;
        })
        .join(delimiter),
    )
    .join('\n');
}

function sortJsonKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortJsonKeys);
  if (value && typeof value === 'object') {
    const sorted: Record<string, unknown> = Object.create(null);
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      sorted[key] = sortJsonKeys((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

function jsonToTs(value: unknown, rootName = 'Root'): string {
  const defs: string[] = [];
  const seen = new Set<string>();

  function inferType(val: unknown, name: string): string {
    if (val === null) return 'null';
    if (Array.isArray(val)) {
      if (!val.length) return 'unknown[]';
      const elemTypes = [...new Set(val.map((item) => inferType(item, `${name}Item`)))];
      return elemTypes.length === 1 ? `${elemTypes[0]}[]` : `(${elemTypes.join(' | ')})[]`;
    }
    if (typeof val === 'object') {
      const safeName = name.replace(/[^a-zA-Z0-9_]/g, '') || 'Item';
      if (!seen.has(safeName)) {
        seen.add(safeName);
        const lines = Object.entries(val as Record<string, unknown>).map(([k, v]) => {
          const prop = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
          const childName = k.charAt(0).toUpperCase() + k.slice(1);
          return `  ${prop}: ${inferType(v, childName)};`;
        });
        defs.push(`export interface ${safeName} {\n${lines.join('\n')}\n}`);
      }
      return safeName;
    }
    return typeof val;
  }

  const top = inferType(value, rootName);
  if (!defs.length) return `export type ${rootName} = ${top};`;
  return defs.reverse().join('\n\n');
}

function parseSimpleYaml(yaml: string): unknown {
  const lines = yaml.replace(/\r\n/g, '\n').split('\n').filter((l) => l.trim() && !l.trim().startsWith('#'));
  const parseScalar = (v: string): unknown => {
    const s = v.trim();
    if (s === 'true') return true;
    if (s === 'false') return false;
    if (s === 'null' || s === '~') return null;
    if (/^-?\d+(?:\.\d+)?$/.test(s)) return Number(s);
    if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) return s.slice(1, -1);
    return s;
  };

  let idx = 0;
  function parseBlock(indent: number): unknown {
    if (idx >= lines.length) return null;
    const isArray = lines[idx].trim().startsWith('- ');
    if (isArray) {
      const arr: unknown[] = [];
      while (idx < lines.length) {
        const line = lines[idx];
        const currIndent = line.search(/\S/);
        if (currIndent < indent || !line.trim().startsWith('- ')) break;
        const rest = line.trim().slice(2);
        idx += 1;
        if (rest.includes(': ')) {
          const [k, ...v] = rest.split(': ');
          const obj: Record<string, unknown> = { [k.trim()]: parseScalar(v.join(': ')) };
          while (idx < lines.length && lines[idx].search(/\S/) > currIndent && !lines[idx].trim().startsWith('- ')) {
            const sub = lines[idx].trim();
            const colon = sub.indexOf(':');
            if (colon > 0) {
              obj[sub.slice(0, colon).trim()] = parseScalar(sub.slice(colon + 1));
            }
            idx += 1;
          }
          arr.push(obj);
        } else {
          arr.push(parseScalar(rest));
        }
      }
      return arr;
    }

    const obj: Record<string, unknown> = {};
    while (idx < lines.length) {
      const line = lines[idx];
      const currIndent = line.search(/\S/);
      if (currIndent < indent || line.trim().startsWith('- ')) break;
      const trimmed = line.trim();
      const colon = trimmed.indexOf(':');
      if (colon < 0) {
        idx += 1;
        continue;
      }
      const key = trimmed.slice(0, colon).trim();
      const rest = trimmed.slice(colon + 1).trim();
      idx += 1;
      if (rest === '') {
        if (idx < lines.length && lines[idx].search(/\S/) > currIndent) {
          obj[key] = parseBlock(lines[idx].search(/\S/));
        } else {
          obj[key] = null;
        }
      } else {
        obj[key] = parseScalar(rest);
      }
    }
    return obj;
  }

  return parseBlock(lines[0]?.search(/\S/) ?? 0);
}

function toYaml(value: unknown, indent = 0): string {
  const pad = '  '.repeat(indent);
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  if (typeof value === 'string') {
    return /[:#\n"']|^\s|\s$/.test(value) ? JSON.stringify(value) : value;
  }
  if (Array.isArray(value)) {
    if (!value.length) return '[]';
    return value
      .map((item) => {
        if (item && typeof item === 'object') {
          const nested = toYaml(item, indent + 1).split('\n');
          return `${pad}- ${nested[0].trimStart()}\n${nested.slice(1).join('\n')}`.trimEnd();
        }
        return `${pad}- ${toYaml(item, indent + 1)}`;
      })
      .join('\n');
  }
  const entries = Object.entries(value as Record<string, unknown>);
  if (!entries.length) return '{}';
  return entries
    .map(([k, v]) => {
      if (v && typeof v === 'object') {
        return `${pad}${k}:\n${toYaml(v, indent + 1)}`;
      }
      return `${pad}${k}: ${toYaml(v, indent + 1)}`;
    })
    .join('\n');
}

function sqlLiteral(v: unknown): string {
  if (v === null || v === undefined || v === '') return 'NULL';
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  return `'${String(v).replace(/'/g, "''")}'`;
}

export const processDataSuite: WorkbenchSuiteProcessor = async (slug, values, files) => {
  const extra = await processDataExtras(slug, values);
  if (extra) return extra;
  const input = String(values.input || '');

  if (slug === 'csv-to-json') {
    if (!input.trim()) throw new Error('Paste CSV/TSV data or import a file.');
    const delim = detectDelimiter(input, String(values.delimiter || 'auto'));
    const rows = parseCsv(input, delim);
    if (!rows.length) throw new Error('No data rows found.');
    const hasHeader = values.headers !== 'no';
    const dynamic = values.dynamicTyping !== 'off';
    const cast = (v: string): unknown => {
      if (!dynamic) return v;
      if (v === 'true') return true;
      if (v === 'false') return false;
      if (v !== '' && !/^0\d+$/.test(v) && Number.isFinite(Number(v)) && v.length < 16) return Number(v);
      return v;
    };
    const data = hasHeader
      ? rows.slice(1).map((r) => Object.fromEntries(rows[0].map((h, i) => [h || `col_${i + 1}`, cast(r[i] ?? '')])))
      : rows.map((r) => r.map(cast));
    const indent = Number(values.indent ?? 2);
    const json = JSON.stringify(data, null, indent);
    return {
      meta: `Parsed ${data.length} record(s) using ${delim === '\t' ? 'Tab' : `"${delim}"`} delimiter.`,
      text: json,
      format: 'json',
      downloads: [{ filename: 'data.json', blob: new Blob([json], { type: 'application/json' }) }],
    };
  }

  if (slug === 'json-to-csv') {
    let parsed: unknown;
    try {
      parsed = JSON.parse(input);
    } catch (err) {
      throw new Error(`Invalid JSON: ${(err as Error).message}`);
    }
    if (!Array.isArray(parsed) || !parsed.length) {
      throw new Error('Provide a non-empty JSON array of objects or arrays.');
    }
    let rows: string[][];
    if (Array.isArray(parsed[0])) {
      rows = parsed.map((r) => (Array.isArray(r) ? r.map((v) => String(v ?? '')) : [String(r ?? '')]));
    } else {
      const headers = [...new Set(parsed.flatMap((row) => (row && typeof row === 'object' ? Object.keys(row) : [])))];
      rows = [
        headers,
        ...parsed.map((row) =>
          headers.map((h) => {
            const val = (row as Record<string, unknown>)?.[h];
            return val && typeof val === 'object' ? JSON.stringify(val) : String(val ?? '');
          }),
        ),
      ];
    }
    const csv = toCsv(rows);
    return {
      meta: `Exported ${rows.length} CSV row(s).`,
      text: csv,
      rows: rows.slice(0, 100),
      downloads: [{ filename: 'data.csv', blob: new Blob([csv], { type: 'text/csv' }) }],
    };
  }

  if (slug === 'csv-preview') {
    if (!input.trim()) throw new Error('Paste CSV/TSV data to preview.');
    const delim = detectDelimiter(input, String(values.delimiter || 'auto'));
    const rows = parseCsv(input, delim);
    if (!rows.length) throw new Error('No CSV rows found.');
    const maxCols = Math.max(...rows.map((r) => r.length));
    return {
      meta: `${rows.length} row(s) × ${maxCols} column(s).`,
      rows: rows.slice(0, 200),
    };
  }

  if (slug === 'csv-cleaner') {
    if (!input.trim()) throw new Error('Paste CSV/TSV data to clean.');
    const delim = detectDelimiter(input, 'auto');
    const rows = parseCsv(input, delim).map((r) => r.map((c) => c.trim().replace(/\s+/g, ' ')));
    const dedupe = values.dedupe !== false;
    const seen = new Set<string>();
    const out: string[][] = [];
    for (const r of rows) {
      const key = JSON.stringify(r);
      if (dedupe && seen.has(key)) continue;
      seen.add(key);
      out.push(r);
    }
    const csv = toCsv(out, ',');
    return {
      meta: `Kept ${out.length} clean row(s) (removed ${rows.length - out.length} duplicate(s)).`,
      text: csv,
      rows: out.slice(0, 100),
      downloads: [{ filename: 'cleaned.csv', blob: new Blob([csv], { type: 'text/csv' }) }],
    };
  }

  if (slug === 'json-formatter') {
    let parsed: unknown;
    try {
      parsed = JSON.parse(input);
    } catch (err) {
      throw new Error(`Invalid JSON: ${(err as Error).message}`);
    }
    if (values.sortKeys) parsed = sortJsonKeys(parsed);
    const indent = Number(values.indent ?? 2);
    const formatted = JSON.stringify(parsed, null, indent);
    return {
      meta: `Valid JSON (${formatted.length.toLocaleString()} chars).`,
      text: formatted,
      format: 'json',
      downloads: [{ filename: 'formatted.json', blob: new Blob([formatted], { type: 'application/json' }) }],
    };
  }

  if (slug === 'json-to-typescript') {
    let parsed: unknown;
    try {
      parsed = JSON.parse(input);
    } catch (err) {
      throw new Error(`Invalid JSON: ${(err as Error).message}`);
    }
    const rootName = String(values.rootName || 'Root').trim() || 'Root';
    const ts = jsonToTs(parsed, rootName);
    return {
      meta: `Generated TypeScript definitions for ${rootName}.`,
      text: ts,
      format: 'code',
      downloads: [{ filename: `${rootName.toLowerCase()}.d.ts`, blob: new Blob([ts], { type: 'text/plain' }) }],
    };
  }

  if (slug === 'json-to-sql' || slug === 'csv-to-sql') {
    const table = String(values.tableName || 'records').replace(/[^a-zA-Z0-9_]/g, '_') || 'records';
    let records: Record<string, unknown>[];
    if (slug === 'csv-to-sql') {
      const rows = parseCsv(input, detectDelimiter(input, 'auto'));
      if (rows.length < 2) throw new Error('CSV must include a header row and at least one data row.');
      const headers = rows[0].map((h, i) => h.replace(/[^a-zA-Z0-9_]/g, '_') || `col_${i + 1}`);
      records = rows.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? null])));
    } else {
      const parsed = JSON.parse(input);
      if (!Array.isArray(parsed) || !parsed.length) throw new Error('Provide a non-empty JSON array of objects.');
      records = parsed;
    }
    const cols = [...new Set(records.flatMap((r) => Object.keys(r)))];
    const inserts = records.map(
      (r) => `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map((c) => sqlLiteral(r[c])).join(', ')});`,
    );
    const sql = inserts.join('\n');
    return {
      meta: `Generated ${inserts.length} SQL INSERT statement(s) for "${table}".`,
      text: sql,
      format: 'code',
      downloads: [{ filename: `${table}.sql`, blob: new Blob([sql], { type: 'text/plain' }) }],
    };
  }

  if (slug === 'yaml-json') {
    const direction = String(values.direction || 'auto');
    const trimmed = input.trim();
    if (!trimmed) throw new Error('Enter YAML or JSON to convert.');
    const isJson = direction === 'json-to-yaml' || (direction === 'auto' && (trimmed.startsWith('{') || trimmed.startsWith('[')));
    if (isJson) {
      const parsed = JSON.parse(trimmed);
      const yaml = toYaml(parsed);
      return { meta: 'Converted JSON → YAML.', text: yaml, format: 'code' };
    }
    const parsed = parseSimpleYaml(trimmed);
    const json = JSON.stringify(parsed, null, 2);
    return { meta: 'Converted YAML → JSON.', text: json, format: 'json' };
  }

  if (slug === 'statistics-calculator') {
    const nums = (input.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number).filter(Number.isFinite);
    if (!nums.length) throw new Error('Enter numbers separated by commas, spaces, or newlines.');
    const sorted = [...nums].sort((a, b) => a - b);
    const count = nums.length;
    const sum = nums.reduce((a, b) => a + b, 0);
    const mean = sum / count;
    const mid = Math.floor(count / 2);
    const median = count % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    const variance = nums.reduce((acc, x) => acc + (x - mean) ** 2, 0) / count;
    const stdDev = Math.sqrt(variance);
    const p95 = sorted[Math.min(count - 1, Math.max(0, Math.ceil(0.95 * count) - 1))];
    return {
      meta: `Analyzed ${count} numeric value(s).`,
      rows: [
        ['Statistic', 'Value'],
        ['Count', String(count)],
        ['Sum', sum.toFixed(4).replace(/\.?0+$/, '')],
        ['Mean (Average)', mean.toFixed(4).replace(/\.?0+$/, '')],
        ['Median', median.toFixed(4).replace(/\.?0+$/, '')],
        ['Min / Max', `${sorted[0]} / ${sorted[count - 1]}`],
        ['Std. Deviation (pop)', stdDev.toFixed(4).replace(/\.?0+$/, '')],
        ['95th Percentile (P95)', String(p95)],
      ],
    };
  }

  if (slug === 'json-minifier' || slug === 'json-sort-keys') {
    const parsed = JSON.parse(input);
    const out = slug === 'json-minifier' ? JSON.stringify(parsed) : JSON.stringify(sortJsonKeys(parsed), null, 2);
    return { meta: `${out.length.toLocaleString()} chars`, text: out, format: 'json' };
  }

  if (slug === 'json-flatten') {
    const parsed = JSON.parse(input);
    const flat: Record<string, unknown> = {};
    const walk = (obj: unknown, prefix: string) => {
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        for (const [k, v] of Object.entries(obj)) walk(v, prefix ? `${prefix}.${k}` : k);
      } else if (Array.isArray(obj)) {
        obj.forEach((v, idx) => walk(v, `${prefix}[${idx}]`));
      } else {
        flat[prefix] = obj;
      }
    };
    walk(parsed, '');
    return { text: JSON.stringify(flat, null, 2), format: 'json' };
  }

  if (slug === 'json-unflatten') {
    const parsed = JSON.parse(input) as Record<string, unknown>;
    const root: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(parsed)) {
      const parts = key.split('.');
      let cur = root;
      parts.forEach((p, idx) => {
        if (idx === parts.length - 1) cur[p] = val;
        else {
          if (!cur[p] || typeof cur[p] !== 'object') cur[p] = {};
          cur = cur[p] as Record<string, unknown>;
        }
      });
    }
    return { text: JSON.stringify(root, null, 2), format: 'json' };
  }

  if (slug === 'json-escape' || slug === 'json-unescape') {
    if (slug === 'json-unescape') {
      const trimmed = input.trim();
      const parsed = JSON.parse(trimmed.startsWith('"') ? trimmed : `"${trimmed}"`);
      return { text: String(parsed) };
    }
    return { text: JSON.stringify(input) };
  }

  if (slug === 'json-path') {
    const parsed = JSON.parse(input);
    const expr = String(values.path || '$').trim().replace(/^\$\.?/, '');
    const segments = expr.match(/[^.[\]]+/g) ?? [];
    let cur: unknown = parsed;
    for (const seg of segments) {
      if (cur == null || typeof cur !== 'object') { cur = undefined; break; }
      cur = (cur as Record<string, unknown>)[seg];
    }
    return { meta: `Path: $.${segments.join('.')}`, text: JSON.stringify(cur, null, 2) ?? 'undefined', format: 'json' };
  }

  if (slug === 'csv-to-tsv' || slug === 'tsv-to-csv' || slug === 'csv-delimiter-converter') {
    const inDelim = slug === 'tsv-to-csv' ? '\t' : detectDelimiter(input, 'auto');
    const outDelim = slug === 'csv-to-tsv' ? '\t' : slug === 'tsv-to-csv' ? ',' : String(values.toDelimiter || ';') === '\\t' ? '\t' : String(values.toDelimiter || ';');
    const rows = parseCsv(input, inDelim);
    const out = toCsv(rows, outDelim);
    return { meta: `Converted ${rows.length} row(s).`, text: out, rows: rows.slice(0, 100) };
  }

  if (files.length && !input) {
    throw new Error('Selected file was empty.');
  }
  throw new Error(`Unknown data-suite tool: ${slug}`);
};
