import type { TextContent, TextItem } from 'pdfjs-dist/types/src/display/api';

function readLine(line: TextItem[]) {
  // PDF.js resolves direction within each item. A change of font for
  // Western digits can still leave Arabic phrases in left-to-right order.
  // Keep already ordered content and separated table columns untouched.
  let fragments = line.map(item => item.str);
  if (line.length > 1 && line.some(item => item.dir === 'rtl')
    && line.every((item, i) => (i === 0 || item.transform[4] >= line[i - 1].transform[4])
      && (item.dir === 'rtl' || /^[0-9.,]+$/.test(item.str) || (item.str === ' ' && item.width < line[0].height)))) {
    // Keep adjacent number fragments in their original digit order.
    fragments = [];
    for (const [i, item] of line.entries()) {
      if (i > 0 && item.dir === 'ltr' && item.str !== ' '
        && line[i - 1].dir === 'ltr' && line[i - 1].str !== ' ') {
        fragments[fragments.length - 1] += item.str;
      } else fragments.push(item.str);
    }
    fragments.reverse();
  }
  // A vowel mark at the end of a word can fall inside an inferred space.
  return fragments.join('').replace(/(\p{Script=Arabic}) +(\p{M}+)(?= )/gu, '$1$2');
}

// PDF.js emits explicit spaces for gaps and can split a single word into
// multiple items when the font changes. Only line endings need a separator.
export function extractPageText(items: TextContent['items']) {
  const lines: string[] = [];
  let line: TextItem[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!('str' in item)) continue;
    const next = items[i + 1];
    // A zero-width vowel at the visual start of an Arabic line may arrive
    // before PDF.js detects the line break on the first full-width glyph.
    if (item.hasEOL && item.width === 0 && /^\p{M}+$/u.test(item.str)
      && next && 'str' in next && next.dir === 'rtl'
      && Math.abs(next.transform[5] - item.transform[5]) < next.height / 2) {
      lines.push(readLine(line));
      line = [{ ...next, str: next.str + item.str }];
      i++;
      if (!next.hasEOL) continue;
    } else {
      if (item.str) line.push(item);
      if (!item.hasEOL) continue;
    }
    lines.push(readLine(line));
    line = [];
  }
  lines.push(readLine(line));
  return lines.join(' ').replace(/\s+/g, ' ').trim();
}
