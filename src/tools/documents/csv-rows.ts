// Retain quote and CRLF state across chunks so preview and export agree.
export function csvRows(limit = Infinity) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let closingQuote = false;
  let afterCR = false;

  function endCell() {
    row.push(cell);
    cell = '';
  }

  function endRow() {
    endCell();
    if (row.some(value => value.trim())) rows.push(row);
    row = [];
  }

  function write(chunk: string) {
    for (let ch of chunk) {
      if (rows.length >= limit) break;
      if (afterCR && ch === '\n') {
        afterCR = false;
        continue;
      }
      afterCR = ch === '\r';
      if (afterCR) ch = '\n';
      if (closingQuote) {
        closingQuote = false;
        if (ch === '"') {
          cell += '"';
          continue;
        }
        quoted = false;
      }
      if (ch === '"') {
        if (quoted) closingQuote = true;
        else quoted = true;
      } else if (!quoted && ch === ',') endCell();
      else if (!quoted && ch === '\n') endRow();
      else cell += ch;
    }
  }

  return {
    write,
    get full() { return rows.length >= limit; },
    finish() {
      if (rows.length < limit) endRow();
      return rows;
    },
  };
}
