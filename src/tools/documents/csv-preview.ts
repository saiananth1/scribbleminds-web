import { csvRows } from './csv-rows';

const previewLimit = 50;

export async function csvPreview(file: File, alive: () => boolean) {
  const parser = csvRows(previewLimit + 1);
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const chunkSize = 64 * 1024;
  for (let offset = 0; offset < file.size && !parser.full; offset += chunkSize) {
    const bytes = await file.slice(offset, offset + chunkSize).arrayBuffer();
    if (!alive()) return;
    parser.write(decoder.decode(bytes, { stream: offset + chunkSize < file.size }));
  }
  const rows = parser.finish();
  if (!rows.length) return;
  const table = document.createElement('table');
  table.className = 'csv-preview';
  table.createCaption().textContent = rows.length > previewLimit
    ? 'First 50 rows'
    : `${rows.length} ${rows.length === 1 ? 'row' : 'rows'}`;
  const head = table.createTHead();
  const body = table.createTBody();
  const visible = rows.slice(0, previewLimit);
  const columns = Math.max(...visible.map(row => row.length));
  for (const [i, values] of visible.entries()) {
    const row = (i ? body : head).insertRow();
    for (let c = 0; c < columns; c++) {
      const cell = document.createElement(i ? 'td' : 'th');
      if (!i) cell.scope = 'col';
      cell.dir = 'auto';
      cell.textContent = values[c]?.trim() ?? '';
      row.append(cell);
    }
  }
  return table;
}
