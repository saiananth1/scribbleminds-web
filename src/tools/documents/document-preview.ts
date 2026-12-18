import { fileSize, type Locale } from '../../i18n';
import { listZipDirectory, readZipEntryText } from './zip-reader';

const previewRowLimit = 50;
const previewBlockLimit = 50;
const previewLineLimit = 50;
const previewSlideLimit = 20;
const previewColLimit = 64;
const textPreviewChunk = 128 * 1024;
const rtfPreviewLimit = 2 * 1024 * 1024;

const zipConvertiblePattern = /\.(docx?|xlsx|pptx|od[tsp]|rtf|txt|csv|html?|jpe?g|png|bmp|webp|avif|gif|tiff?|hei[cf]|svg|psd|cr2|dng)$/i;

type DocBlock =
  | { kind: 'heading'; level: 1 | 2 | 3; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'quote'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'table'; rows: string[][] };

interface SheetData {
  name: string;
  rows: string[][];
  truncated: boolean;
}

interface SlideData {
  number: number;
  title?: string;
  blocks: DocBlock[];
}

export type PreviewKind =
  | 'txt'
  | 'html'
  | 'xlsx'
  | 'ods'
  | 'docx'
  | 'doc'
  | 'odt'
  | 'pptx'
  | 'odp'
  | 'rtf'
  | 'zip';

export interface DocumentPreviewResult {
  element: HTMLElement;
  /** Target element whose font-size scales with the preview toolbar zoom controls. */
  zoomTarget: HTMLElement;
  baseRem: number;
}

export function previewKindFor(file: File): PreviewKind | undefined {
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  if (name.endsWith('.xlsx') || type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') return 'xlsx';
  if (name.endsWith('.ods') || type === 'application/vnd.oasis.opendocument.spreadsheet') return 'ods';
  if (name.endsWith('.docx') || type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') return 'docx';
  if (name.endsWith('.doc') || type === 'application/msword') return 'doc';
  if (name.endsWith('.odt') || type === 'application/vnd.oasis.opendocument.text') return 'odt';
  if (name.endsWith('.pptx') || type === 'application/vnd.openxmlformats-officedocument.presentationml.presentation') return 'pptx';
  if (name.endsWith('.odp') || type === 'application/vnd.oasis.opendocument.presentation') return 'odp';
  if (name.endsWith('.rtf') || type === 'text/rtf' || type === 'application/rtf') return 'rtf';
  if (name.endsWith('.zip') || type === 'application/zip' || type === 'application/x-zip-compressed') return 'zip';
  if (name.endsWith('.html') || name.endsWith('.htm') || type === 'text/html') return 'html';
  if (name.endsWith('.txt') || type === 'text/plain') return 'txt';
  return undefined;
}

export function previewUnavailableMessage(kind: PreviewKind): string {
  if (kind === 'doc') return 'Preview unavailable for legacy .doc files. Convert to PDF to view.';
  if (kind === 'txt' || kind === 'html') return 'No readable text to preview. Check that the file contains UTF-8 text.';
  if (kind === 'zip') return 'No files to preview. Check that the file is a valid, unencrypted ZIP archive.';
  return 'Preview unavailable. You can still convert this file to PDF.';
}

function parseXml(xml: string): Document | undefined {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) return undefined;
  return doc;
}

function childrenByLocalName(parent: Element, localName: string): Element[] {
  const out: Element[] = [];
  for (const child of Array.from(parent.children)) {
    if (child.localName === localName) out.push(child);
  }
  return out;
}

function firstByLocalName(parent: ParentNode, localName: string): Element | undefined {
  const list = parent instanceof Document || parent instanceof Element
    ? parent.getElementsByTagNameNS('*', localName)
    : undefined;
  return list && list.length ? list[0] : undefined;
}

function allByLocalName(parent: Document | Element, localName: string): Element[] {
  return Array.from(parent.getElementsByTagNameNS('*', localName));
}

function attrByLocalName(element: Element, localName: string): string | undefined {
  for (const attr of Array.from(element.attributes)) {
    if (attr.localName === localName) return attr.value;
  }
  return undefined;
}

function plural(count: number, singular: string, pluralWord = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : pluralWord}`;
}

function trimTrailingEmpty(row: string[]): string[] {
  let end = row.length;
  while (end > 0 && !row[end - 1].trim()) end -= 1;
  return row.slice(0, end);
}

function buildDataTable(rows: string[][], captionText: string): HTMLTableElement {
  const table = document.createElement('table');
  table.className = 'csv-preview';
  table.createCaption().textContent = captionText;
  const head = table.createTHead();
  const body = table.createTBody();
  const columns = Math.max(1, ...rows.map((row) => row.length));
  for (const [rowIndex, values] of rows.entries()) {
    const tr = (rowIndex === 0 ? head : body).insertRow();
    for (let col = 0; col < columns; col += 1) {
      const cell = document.createElement(rowIndex === 0 ? 'th' : 'td');
      if (rowIndex === 0) cell.scope = 'col';
      cell.dir = 'auto';
      cell.textContent = values[col]?.trim() ?? '';
      tr.append(cell);
    }
  }
  return table;
}

function buildSpreadsheetElement(sheets: SheetData[]): DocumentPreviewResult | undefined {
  const populated = sheets.filter((sheet) => sheet.rows.length > 0);
  if (!populated.length) return undefined;

  const makeCaption = (sheet: SheetData) => (
    sheet.truncated ? `First ${previewRowLimit} rows` : plural(sheet.rows.length, 'row')
  );

  if (populated.length === 1) {
    const table = buildDataTable(populated[0].rows, makeCaption(populated[0]));
    return { element: table, zoomTarget: table, baseRem: 0.875 };
  }

  const wrapper = document.createElement('div');
  wrapper.className = 'sheet-preview';

  const tablist = document.createElement('div');
  tablist.className = 'preview-tabs';
  tablist.setAttribute('role', 'tablist');
  tablist.setAttribute('aria-label', 'Workbook sheets');

  const body = document.createElement('div');
  body.className = 'sheet-preview-body';

  const tables = populated.map((sheet) => buildDataTable(sheet.rows, makeCaption(sheet)));
  const tabs: HTMLButtonElement[] = [];

  const activate = (index: number) => {
    tabs.forEach((tab, tabIndex) => {
      const active = tabIndex === index;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    });
    tables.forEach((table, tableIndex) => {
      table.hidden = tableIndex !== index;
    });
  };

  populated.forEach((sheet, index) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'preview-tab';
    tab.setAttribute('role', 'tab');
    tab.textContent = sheet.name || `Sheet ${index + 1}`;
    tab.addEventListener('click', () => activate(index));
    tabs.push(tab);
    tablist.append(tab);
    body.append(tables[index]);
  });

  activate(0);
  wrapper.append(tablist, body);
  return { element: wrapper, zoomTarget: body, baseRem: 0.875 };
}

function renderDocBlocks(container: HTMLElement, blocks: readonly DocBlock[]) {
  for (const block of blocks) {
    if (block.kind === 'heading') {
      const heading = document.createElement(block.level === 1 ? 'h3' : block.level === 2 ? 'h4' : 'h5');
      heading.className = `doc-preview-h${block.level}`;
      heading.dir = 'auto';
      heading.textContent = block.text;
      container.append(heading);
    } else if (block.kind === 'paragraph') {
      const p = document.createElement('p');
      p.dir = 'auto';
      p.textContent = block.text;
      container.append(p);
    } else if (block.kind === 'quote') {
      const quote = document.createElement('blockquote');
      quote.dir = 'auto';
      quote.textContent = block.text;
      container.append(quote);
    } else if (block.kind === 'code') {
      const pre = document.createElement('pre');
      pre.textContent = block.text;
      container.append(pre);
    } else if (block.kind === 'list') {
      const ul = document.createElement('ul');
      for (const itemText of block.items) {
        const li = document.createElement('li');
        li.dir = 'auto';
        li.textContent = itemText;
        ul.append(li);
      }
      container.append(ul);
    } else if (block.kind === 'table' && block.rows.length) {
      const wrap = document.createElement('div');
      wrap.className = 'doc-preview-table-wrap';
      const table = document.createElement('table');
      table.className = 'doc-preview-table';
      const cols = Math.max(1, ...block.rows.map((r) => r.length));
      const head = table.createTHead();
      const body = table.createTBody();
      block.rows.forEach((values, rowIndex) => {
        const tr = (rowIndex === 0 ? head : body).insertRow();
        for (let col = 0; col < cols; col += 1) {
          const cell = document.createElement(rowIndex === 0 ? 'th' : 'td');
          if (rowIndex === 0) cell.scope = 'col';
          cell.dir = 'auto';
          cell.textContent = values[col]?.trim() ?? '';
          tr.append(cell);
        }
      });
      wrap.append(table);
      container.append(wrap);
    }
  }
}

function buildDocumentElement(blocks: DocBlock[], captionText: string, extraClass?: string): DocumentPreviewResult | undefined {
  if (!blocks.length) return undefined;
  const wrapper = document.createElement('div');
  wrapper.className = extraClass ? `doc-preview ${extraClass}` : 'doc-preview';
  const sheet = document.createElement('article');
  sheet.className = 'doc-preview-sheet';
  renderDocBlocks(sheet, blocks);
  const caption = document.createElement('p');
  caption.className = 'preview-caption';
  caption.textContent = captionText;
  wrapper.append(sheet, caption);
  return { element: wrapper, zoomTarget: sheet, baseRem: 0.9375 };
}

function buildSlidesElement(slides: SlideData[], truncated: boolean): DocumentPreviewResult | undefined {
  if (!slides.length) return undefined;
  const wrapper = document.createElement('div');
  wrapper.className = 'slide-preview';
  const list = document.createElement('ol');
  list.className = 'slide-preview-list';

  for (const slide of slides) {
    const card = document.createElement('li');
    card.className = 'slide-preview-card';
    const header = document.createElement('div');
    header.className = 'slide-preview-head';
    header.textContent = `Slide ${slide.number}`;
    const body = document.createElement('div');
    body.className = 'slide-preview-body';
    if (slide.title) {
      const title = document.createElement('h4');
      title.className = 'slide-preview-title';
      title.dir = 'auto';
      title.textContent = slide.title;
      body.append(title);
    }
    if (slide.blocks.length) {
      renderDocBlocks(body, slide.blocks);
    } else if (!slide.title) {
      const empty = document.createElement('p');
      empty.className = 'slide-preview-empty';
      empty.textContent = 'No text content on this slide';
      body.append(empty);
    }
    card.append(header, body);
    list.append(card);
  }

  const caption = document.createElement('p');
  caption.className = 'preview-caption';
  caption.textContent = truncated
    ? `First ${previewSlideLimit} slides`
    : plural(slides.length, 'slide');
  wrapper.append(list, caption);
  return { element: wrapper, zoomTarget: list, baseRem: 0.9375 };
}

/* ── TXT ───────────────────────────────────────────────────────────────────── */

async function previewTxt(file: File, alive: () => boolean): Promise<DocumentPreviewResult | undefined> {
  const chunk = new Uint8Array(await file.slice(0, textPreviewChunk).arrayBuffer());
  if (!alive() || !chunk.length) return undefined;
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(chunk);
  } catch {
    return undefined;
  }
  if (/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]/.test(text)) return undefined;
  const normalized = text.replace(/\r\n?/g, '\n');
  if (!normalized.trim()) return undefined;
  const allLines = normalized.split('\n');
  const hasMoreBytes = file.size > textPreviewChunk;
  const truncated = allLines.length > previewLineLimit || hasMoreBytes;
  const visible = allLines.slice(0, previewLineLimit).map((line) => line.replace(/\t/g, '    ')).join('\n');

  const wrapper = document.createElement('div');
  wrapper.className = 'doc-preview doc-preview-txt';
  const sheet = document.createElement('pre');
  sheet.className = 'doc-preview-sheet doc-preview-pre';
  sheet.dir = 'auto';
  sheet.textContent = visible;
  const caption = document.createElement('p');
  caption.className = 'preview-caption';
  caption.textContent = truncated ? `First ${previewLineLimit} lines` : plural(allLines.length, 'line');
  wrapper.append(sheet, caption);
  return { element: wrapper, zoomTarget: sheet, baseRem: 0.875 };
}

/* ── HTML ──────────────────────────────────────────────────────────────────── */

async function previewHtml(file: File, alive: () => boolean): Promise<DocumentPreviewResult | undefined> {
  const chunk = new Uint8Array(await file.slice(0, Math.min(file.size, 512 * 1024)).arrayBuffer());
  if (!alive() || !chunk.length) return undefined;
  let raw: string;
  try {
    raw = new TextDecoder('utf-8', { fatal: true }).decode(chunk);
  } catch {
    return undefined;
  }
  const doc = new DOMParser().parseFromString(raw, 'text/html');
  if (!alive() || doc.querySelector('parsererror')) return undefined;
  doc.querySelectorAll('script, style, noscript, template, iframe, object, embed, svg').forEach((node) => node.remove());

  const blocks: DocBlock[] = [];
  let truncated = false;
  const push = (block: DocBlock) => {
    if (blocks.length >= previewBlockLimit) {
      truncated = true;
      return false;
    }
    blocks.push(block);
    return true;
  };

  const title = doc.querySelector('title')?.textContent?.trim();
  if (title) push({ kind: 'heading', level: 1, text: title });

  const containerTags = new Set([
    'article', 'aside', 'body', 'dd', 'details', 'div', 'dl', 'dt', 'fieldset',
    'figure', 'footer', 'form', 'header', 'main', 'nav', 'section',
  ]);

  const walk = (root: Element) => {
    let inlineRun = '';
    const flushInline = () => {
      const cleaned = inlineRun.replace(/\s+/g, ' ').trim();
      inlineRun = '';
      if (cleaned) push({ kind: 'paragraph', text: cleaned });
    };

    for (const node of Array.from(root.childNodes)) {
      if (truncated) return;
      if (node.nodeType === Node.TEXT_NODE) {
        inlineRun += node.textContent ?? '';
        continue;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      const el = node as Element;
      const tag = el.tagName.toLowerCase();

      if (/^h[1-6]$/.test(tag)) {
        flushInline();
        const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
        if (text) {
          const lvl = Number(tag[1]);
          push({ kind: 'heading', level: lvl <= 1 ? 1 : lvl === 2 ? 2 : 3, text });
        }
      } else if (tag === 'p' || tag === 'figcaption' || tag === 'summary' || tag === 'address') {
        flushInline();
        const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
        if (text) push({ kind: 'paragraph', text });
      } else if (tag === 'blockquote') {
        flushInline();
        const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
        if (text) push({ kind: 'quote', text });
      } else if (tag === 'pre') {
        flushInline();
        const text = (el.textContent ?? '').replace(/\r\n?/g, '\n').trim();
        if (text) push({ kind: 'code', text: text.slice(0, 4000) });
      } else if (tag === 'ul' || tag === 'ol') {
        flushInline();
        const items = Array.from(el.children)
          .filter((child) => child.tagName.toLowerCase() === 'li')
          .map((li) => (li.textContent ?? '').replace(/\s+/g, ' ').trim())
          .filter(Boolean)
          .slice(0, 40);
        if (items.length) push({ kind: 'list', items });
      } else if (tag === 'table') {
        flushInline();
        const rows: string[][] = [];
        for (const tr of Array.from(el.querySelectorAll('tr')).slice(0, previewRowLimit)) {
          const cells = Array.from(tr.children)
            .filter((cell) => cell.tagName === 'TD' || cell.tagName === 'TH')
            .slice(0, previewColLimit)
            .map((cell) => (cell.textContent ?? '').replace(/\s+/g, ' ').trim());
          if (cells.some(Boolean)) rows.push(cells);
        }
        if (rows.length) push({ kind: 'table', rows });
      } else if (containerTags.has(tag)) {
        flushInline();
        walk(el);
      } else if (tag === 'br') {
        inlineRun += ' ';
      } else {
        inlineRun += el.textContent ?? '';
      }
    }
    flushInline();
  };

  if (doc.body) walk(doc.body);
  if (!blocks.length) return undefined;
  const caption = truncated
    ? `First ${previewBlockLimit} sections`
    : plural(blocks.length, 'section');
  return buildDocumentElement(blocks, caption);
}

/* ── XLSX ──────────────────────────────────────────────────────────────────── */

function colIndexFromRef(ref: string): number | undefined {
  const match = /^([A-Z]+)/i.exec(ref);
  if (!match) return undefined;
  let index = 0;
  for (const ch of match[1].toUpperCase()) {
    index = index * 26 + (ch.charCodeAt(0) - 64);
  }
  return index - 1;
}

function resolveZipPath(baseDir: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = [...baseDir.split('/').filter(Boolean), ...target.split('/')];
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') resolved.pop();
    else resolved.push(part);
  }
  return resolved.join('/');
}

async function previewXlsx(file: File, alive: () => boolean): Promise<DocumentPreviewResult | undefined> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!alive()) return undefined;
  const entries = listZipDirectory(bytes);
  if (!entries) return undefined;

  const sharedStrings: string[] = [];
  const sharedXml = await readZipEntryText(bytes, entries, 'xl/sharedStrings.xml');
  if (!alive()) return undefined;
  if (sharedXml) {
    const ssDoc = parseXml(sharedXml);
    if (ssDoc) {
      for (const si of allByLocalName(ssDoc, 'si')) {
        const text = allByLocalName(si, 't').map((t) => t.textContent ?? '').join('');
        sharedStrings.push(text);
      }
    }
  }

  const sheetDefs: Array<{ name: string; path: string }> = [];
  const workbookXml = await readZipEntryText(bytes, entries, 'xl/workbook.xml');
  const relsXml = await readZipEntryText(bytes, entries, 'xl/_rels/workbook.xml.rels');
  if (!alive()) return undefined;

  if (workbookXml) {
    const wbDoc = parseXml(workbookXml);
    const relMap = new Map<string, string>();
    if (relsXml) {
      const relsDoc = parseXml(relsXml);
      if (relsDoc) {
        for (const rel of allByLocalName(relsDoc, 'Relationship')) {
          const id = rel.getAttribute('Id');
          const target = rel.getAttribute('Target');
          if (id && target) relMap.set(id, resolveZipPath('xl', target));
        }
      }
    }
    if (wbDoc) {
      for (const sheet of allByLocalName(wbDoc, 'sheet')) {
        const name = sheet.getAttribute('name') ?? '';
        const relId = attrByLocalName(sheet, 'id');
        const path = relId ? relMap.get(relId) : undefined;
        if (path) sheetDefs.push({ name, path });
      }
    }
  }

  if (!sheetDefs.length) {
    const fallback = entries
      .filter((entry) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(entry.name))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    fallback.forEach((entry, index) => sheetDefs.push({ name: `Sheet ${index + 1}`, path: entry.name }));
  }

  const sheets: SheetData[] = [];
  for (const def of sheetDefs.slice(0, 10)) {
    const xml = await readZipEntryText(bytes, entries, def.path);
    if (!alive()) return undefined;
    if (!xml) continue;
    const sheetDoc = parseXml(xml);
    if (!sheetDoc) continue;
    const rows: string[][] = [];
    let truncated = false;

    for (const rowEl of allByLocalName(sheetDoc, 'row')) {
      const cells: string[] = [];
      let fallbackCol = 0;
      for (const cellEl of childrenByLocalName(rowEl, 'c')) {
        const ref = cellEl.getAttribute('r') ?? '';
        const col = colIndexFromRef(ref) ?? fallbackCol;
        fallbackCol = col + 1;
        if (col >= previewColLimit) continue;

        const type = cellEl.getAttribute('t') ?? '';
        let value = '';
        if (type === 's') {
          const idx = Number(firstByLocalName(cellEl, 'v')?.textContent ?? '');
          value = Number.isInteger(idx) && idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : '';
        } else if (type === 'inlineStr') {
          value = allByLocalName(cellEl, 't').map((t) => t.textContent ?? '').join('');
        } else if (type === 'b') {
          value = firstByLocalName(cellEl, 'v')?.textContent === '1' ? 'TRUE' : 'FALSE';
        } else {
          const rawVal = firstByLocalName(cellEl, 'v')?.textContent ?? '';
          if (rawVal !== '') {
            value = rawVal;
          } else {
            const formula = firstByLocalName(cellEl, 'f')?.textContent?.trim();
            if (formula) value = `=${formula}`;
          }
        }
        while (cells.length <= col) cells.push('');
        cells[col] = value;
      }

      const trimmed = trimTrailingEmpty(cells);
      if (!trimmed.length) continue;
      if (rows.length >= previewRowLimit) {
        truncated = true;
        break;
      }
      rows.push(trimmed);
    }

    if (rows.length) sheets.push({ name: def.name, rows, truncated });
  }

  return buildSpreadsheetElement(sheets);
}

/* ── ODS ───────────────────────────────────────────────────────────────────── */

function odTextFromElement(element: Element): string {
  const parts: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      parts.push(node.textContent ?? '');
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    if (el.localName === 's') {
      const count = Math.min(20, Number(attrByLocalName(el, 'c') ?? '1') || 1);
      parts.push(' '.repeat(count));
    } else if (el.localName === 'tab') {
      parts.push('    ');
    } else if (el.localName === 'line-break') {
      parts.push('\n');
    } else {
      for (const child of Array.from(el.childNodes)) walk(child);
    }
  };
  walk(element);
  return parts.join('');
}

async function previewOds(file: File, alive: () => boolean): Promise<DocumentPreviewResult | undefined> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!alive()) return undefined;
  const entries = listZipDirectory(bytes);
  if (!entries) return undefined;
  const contentXml = await readZipEntryText(bytes, entries, 'content.xml');
  if (!alive() || !contentXml) return undefined;
  const doc = parseXml(contentXml);
  if (!doc) return undefined;

  const sheets: SheetData[] = [];
  for (const tableEl of allByLocalName(doc, 'table').slice(0, 10)) {
    const name = attrByLocalName(tableEl, 'name') ?? `Sheet ${sheets.length + 1}`;
    const rows: string[][] = [];
    let truncated = false;

    for (const rowEl of childrenByLocalName(tableEl, 'table-row')) {
      const rowRepeat = Math.max(1, Number(attrByLocalName(rowEl, 'number-rows-repeated') ?? '1') || 1);
      const cells: string[] = [];
      for (const child of Array.from(rowEl.children)) {
        if (child.localName !== 'table-cell' && child.localName !== 'covered-table-cell') continue;
        const colRepeat = Math.max(1, Number(attrByLocalName(child, 'number-columns-repeated') ?? '1') || 1);
        const paragraphs = childrenByLocalName(child, 'p').map((p) => odTextFromElement(p).trim()).filter(Boolean);
        let value = paragraphs.join(' ');
        if (!value) {
          value = attrByLocalName(child, 'string-value')
            ?? attrByLocalName(child, 'value')
            ?? attrByLocalName(child, 'date-value')
            ?? attrByLocalName(child, 'boolean-value')
            ?? '';
        }
        if (!value) {
          const formula = attrByLocalName(child, 'formula');
          if (formula) value = formula.replace(/^of:/i, '');
        }
        if (!value && colRepeat > previewColLimit) continue;
        const repeat = Math.min(colRepeat, previewColLimit - cells.length);
        for (let r = 0; r < repeat; r += 1) cells.push(value);
        if (cells.length >= previewColLimit) break;
      }

      const trimmed = trimTrailingEmpty(cells);
      if (!trimmed.length) continue;

      const emitCount = Math.min(rowRepeat, previewRowLimit - rows.length + 1);
      for (let r = 0; r < emitCount; r += 1) {
        if (rows.length >= previewRowLimit) {
          truncated = true;
          break;
        }
        rows.push(trimmed);
      }
      if (truncated) break;
    }

    if (rows.length) sheets.push({ name, rows, truncated });
  }

  return buildSpreadsheetElement(sheets);
}

/* ── DOCX ──────────────────────────────────────────────────────────────────── */

function docxParagraphText(p: Element): string {
  const parts: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    if (el.localName === 't' || el.localName === 'delText') {
      parts.push(el.textContent ?? '');
    } else if (el.localName === 'tab') {
      parts.push('    ');
    } else if (el.localName === 'br' || el.localName === 'cr') {
      parts.push('\n');
    } else {
      for (const child of Array.from(el.childNodes)) walk(child);
    }
  };
  walk(p);
  return parts.join('').trim();
}

function docxHeadingLevel(p: Element): 1 | 2 | 3 | undefined {
  const pStyle = firstByLocalName(p, 'pStyle');
  const val = pStyle ? attrByLocalName(pStyle, 'val') ?? '' : '';
  if (/^title$/i.test(val) || /heading\s*1$/i.test(val)) return 1;
  if (/^subtitle$/i.test(val) || /heading\s*2$/i.test(val)) return 2;
  if (/heading\s*[3-6]$/i.test(val)) return 3;
  return undefined;
}

async function previewDocx(file: File, alive: () => boolean): Promise<DocumentPreviewResult | undefined> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!alive()) return undefined;
  const entries = listZipDirectory(bytes);
  if (!entries) return undefined;
  const xml = await readZipEntryText(bytes, entries, 'word/document.xml');
  if (!alive() || !xml) return undefined;
  const doc = parseXml(xml);
  if (!doc) return undefined;
  const body = firstByLocalName(doc, 'body');
  if (!body) return undefined;

  const blocks: DocBlock[] = [];
  let truncated = false;
  const push = (block: DocBlock) => {
    if (blocks.length >= previewBlockLimit) {
      truncated = true;
      return false;
    }
    blocks.push(block);
    return true;
  };

  for (const child of Array.from(body.children)) {
    if (truncated) break;
    if (child.localName === 'p') {
      const text = docxParagraphText(child);
      if (!text) continue;
      const heading = docxHeadingLevel(child);
      if (heading) push({ kind: 'heading', level: heading, text });
      else push({ kind: 'paragraph', text });
    } else if (child.localName === 'tbl') {
      const rows: string[][] = [];
      for (const tr of childrenByLocalName(child, 'tr').slice(0, previewRowLimit)) {
        const cells = childrenByLocalName(tr, 'tc').slice(0, previewColLimit).map((tc) => (
          childrenByLocalName(tc, 'p').map(docxParagraphText).filter(Boolean).join(' ')
        ));
        if (cells.some(Boolean)) rows.push(cells);
      }
      if (rows.length) push({ kind: 'table', rows });
    }
  }

  if (!blocks.length) return undefined;
  const caption = truncated
    ? `First ${previewBlockLimit} sections`
    : plural(blocks.length, 'section');
  return buildDocumentElement(blocks, caption);
}

/* ── ODT ───────────────────────────────────────────────────────────────────── */

async function previewOdt(file: File, alive: () => boolean): Promise<DocumentPreviewResult | undefined> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!alive()) return undefined;
  const entries = listZipDirectory(bytes);
  if (!entries) return undefined;
  const contentXml = await readZipEntryText(bytes, entries, 'content.xml');
  if (!alive() || !contentXml) return undefined;
  const doc = parseXml(contentXml);
  if (!doc) return undefined;
  const textRoot = firstByLocalName(doc, 'text');
  if (!textRoot) return undefined;

  const blocks: DocBlock[] = [];
  let truncated = false;
  const push = (block: DocBlock) => {
    if (blocks.length >= previewBlockLimit) {
      truncated = true;
      return false;
    }
    blocks.push(block);
    return true;
  };

  for (const child of Array.from(textRoot.children)) {
    if (truncated) break;
    if (child.localName === 'h') {
      const text = odTextFromElement(child).trim();
      if (!text) continue;
      const lvl = Number(attrByLocalName(child, 'outline-level') ?? '1') || 1;
      push({ kind: 'heading', level: lvl <= 1 ? 1 : lvl === 2 ? 2 : 3, text });
    } else if (child.localName === 'p') {
      const text = odTextFromElement(child).trim();
      if (text) push({ kind: 'paragraph', text });
    } else if (child.localName === 'list') {
      const items = allByLocalName(child, 'list-item')
        .map((item) => childrenByLocalName(item, 'p').map((p) => odTextFromElement(p).trim()).filter(Boolean).join(' '))
        .filter(Boolean)
        .slice(0, 40);
      if (items.length) push({ kind: 'list', items });
    } else if (child.localName === 'table') {
      const rows: string[][] = [];
      for (const tr of childrenByLocalName(child, 'table-row').slice(0, previewRowLimit)) {
        const cells = childrenByLocalName(tr, 'table-cell').slice(0, previewColLimit).map((tc) => (
          childrenByLocalName(tc, 'p').map((p) => odTextFromElement(p).trim()).filter(Boolean).join(' ')
        ));
        if (cells.some(Boolean)) rows.push(cells);
      }
      if (rows.length) push({ kind: 'table', rows });
    }
  }

  if (!blocks.length) return undefined;
  const caption = truncated
    ? `First ${previewBlockLimit} sections`
    : plural(blocks.length, 'section');
  return buildDocumentElement(blocks, caption);
}

/* ── PPTX ──────────────────────────────────────────────────────────────────── */

async function previewPptx(file: File, alive: () => boolean): Promise<DocumentPreviewResult | undefined> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!alive()) return undefined;
  const entries = listZipDirectory(bytes);
  if (!entries) return undefined;

  const slidePaths: string[] = [];
  const presXml = await readZipEntryText(bytes, entries, 'ppt/presentation.xml');
  const relsXml = await readZipEntryText(bytes, entries, 'ppt/_rels/presentation.xml.rels');
  if (!alive()) return undefined;

  if (presXml && relsXml) {
    const presDoc = parseXml(presXml);
    const relsDoc = parseXml(relsXml);
    if (presDoc && relsDoc) {
      const relMap = new Map<string, string>();
      for (const rel of allByLocalName(relsDoc, 'Relationship')) {
        const id = rel.getAttribute('Id');
        const target = rel.getAttribute('Target');
        if (id && target) relMap.set(id, resolveZipPath('ppt', target));
      }
      for (const sldId of allByLocalName(presDoc, 'sldId')) {
        const relId = attrByLocalName(sldId, 'id');
        const path = relId ? relMap.get(relId) : undefined;
        if (path) slidePaths.push(path);
      }
    }
  }

  if (!slidePaths.length) {
    entries
      .filter((entry) => /^ppt\/slides\/slide\d+\.xml$/i.test(entry.name))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
      .forEach((entry) => slidePaths.push(entry.name));
  }
  if (!slidePaths.length) return undefined;

  const truncated = slidePaths.length > previewSlideLimit;
  const slides: SlideData[] = [];
  for (const [index, path] of slidePaths.slice(0, previewSlideLimit).entries()) {
    const xml = await readZipEntryText(bytes, entries, path);
    if (!alive()) return undefined;
    if (!xml) continue;
    const sldDoc = parseXml(xml);
    if (!sldDoc) continue;

    let title: string | undefined;
    const blocks: DocBlock[] = [];
    const bullets: string[] = [];
    const flushBullets = () => {
      if (bullets.length) {
        blocks.push({ kind: 'list', items: [...bullets] });
        bullets.length = 0;
      }
    };

    for (const sp of allByLocalName(sldDoc, 'sp')) {
      const ph = firstByLocalName(sp, 'ph');
      const phType = ph?.getAttribute('type') ?? '';
      const isTitle = phType === 'title' || phType === 'ctrTitle';
      const paragraphs = allByLocalName(sp, 'p')
        .map((p) => allByLocalName(p, 't').map((t) => t.textContent ?? '').join('').trim())
        .filter(Boolean);
      if (!paragraphs.length) continue;
      if (isTitle && !title) {
        title = paragraphs.join(' ');
      } else if (paragraphs.length > 1) {
        bullets.push(...paragraphs);
      } else if (title) {
        bullets.push(paragraphs[0]);
      } else {
        title = paragraphs[0];
      }
    }
    flushBullets();

    for (const tbl of allByLocalName(sldDoc, 'tbl')) {
      const rows: string[][] = [];
      for (const tr of childrenByLocalName(tbl, 'tr').slice(0, 20)) {
        const cells = childrenByLocalName(tr, 'tc').slice(0, 12).map((tc) => (
          allByLocalName(tc, 't').map((t) => t.textContent ?? '').join('').trim()
        ));
        if (cells.some(Boolean)) rows.push(cells);
      }
      if (rows.length) blocks.push({ kind: 'table', rows });
    }

    slides.push({ number: index + 1, title, blocks });
  }

  return buildSlidesElement(slides, truncated);
}

/* ── ODP ───────────────────────────────────────────────────────────────────── */

async function previewOdp(file: File, alive: () => boolean): Promise<DocumentPreviewResult | undefined> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!alive()) return undefined;
  const entries = listZipDirectory(bytes);
  if (!entries) return undefined;
  const contentXml = await readZipEntryText(bytes, entries, 'content.xml');
  if (!alive() || !contentXml) return undefined;
  const doc = parseXml(contentXml);
  if (!doc) return undefined;

  const pages = allByLocalName(doc, 'page');
  if (!pages.length) return undefined;
  const truncated = pages.length > previewSlideLimit;
  const slides: SlideData[] = [];

  pages.slice(0, previewSlideLimit).forEach((pageEl, index) => {
    let title: string | undefined;
    const items: string[] = [];
    const blocks: DocBlock[] = [];

    for (const frame of childrenByLocalName(pageEl, 'frame')) {
      const cls = attrByLocalName(frame, 'class') ?? '';
      const textBoxes = childrenByLocalName(frame, 'text-box');
      for (const box of textBoxes) {
        const lines = allByLocalName(box, 'p').map((p) => odTextFromElement(p).trim()).filter(Boolean);
        if (!lines.length) continue;
        if (!title && (cls === 'title' || !items.length)) {
          title = lines[0];
          items.push(...lines.slice(1));
        } else {
          items.push(...lines);
        }
      }
    }
    if (items.length) blocks.push({ kind: 'list', items });

    for (const tbl of allByLocalName(pageEl, 'table')) {
      const rows: string[][] = [];
      for (const tr of childrenByLocalName(tbl, 'table-row').slice(0, 20)) {
        const cells = childrenByLocalName(tr, 'table-cell').slice(0, 12).map((tc) => (
          childrenByLocalName(tc, 'p').map((p) => odTextFromElement(p).trim()).filter(Boolean).join(' ')
        ));
        if (cells.some(Boolean)) rows.push(cells);
      }
      if (rows.length) blocks.push({ kind: 'table', rows });
    }

    slides.push({ number: index + 1, title, blocks });
  });

  return buildSlidesElement(slides, truncated);
}

/* ── RTF ───────────────────────────────────────────────────────────────────── */

const rtfSkipDestinations = new Set([
  'fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'object', 'header',
  'footer', 'headerl', 'headerr', 'headerf', 'footerl', 'footerr', 'footerf',
  'listtable', 'listoverridetable', 'revtbl', 'rsidtbl', 'generator',
  'datastore', 'themedata', 'colorschememapping', 'latentstyles', 'mmathPr',
]);

async function previewRtf(file: File, alive: () => boolean): Promise<DocumentPreviewResult | undefined> {
  const bytes = new Uint8Array(await file.slice(0, Math.min(file.size, rtfPreviewLimit)).arrayBuffer());
  if (!alive() || bytes.length < 6) return undefined;
  const raw = new TextDecoder('latin1').decode(bytes);
  if (!raw.startsWith('{\\rtf')) return undefined;

  const blocks: DocBlock[] = [];
  let truncated = false;
  let currentText = '';
  let currentCells: string[] = [];
  let pendingTable: string[][] = [];
  let inTable = false;
  let bold = false;
  let fontSize = 24;
  let headingCandidate = false;
  let ucSkip = 1;

  interface Frame {
    skip: boolean;
    bold: boolean;
    fontSize: number;
    ucSkip: number;
  }
  const stack: Frame[] = [];
  let skip = false;

  const flushTable = () => {
    if (pendingTable.length) {
      if (blocks.length < previewBlockLimit) blocks.push({ kind: 'table', rows: pendingTable });
      else truncated = true;
      pendingTable = [];
    }
  };

  const flushParagraph = () => {
    const cleaned = currentText.replace(/[ \t]+/g, ' ').trim();
    currentText = '';
    if (!cleaned) {
      headingCandidate = false;
      return;
    }
    flushTable();
    if (blocks.length >= previewBlockLimit) {
      truncated = true;
      headingCandidate = false;
      return;
    }
    if (headingCandidate) blocks.push({ kind: 'heading', level: 1, text: cleaned });
    else blocks.push({ kind: 'paragraph', text: cleaned });
    headingCandidate = false;
  };

  let i = 0;
  while (i < raw.length && !truncated) {
    const ch = raw[i];
    if (ch === '{') {
      stack.push({ skip, bold, fontSize, ucSkip });
      i += 1;
      continue;
    }
    if (ch === '}') {
      const prev = stack.pop();
      if (prev) {
        skip = prev.skip;
        bold = prev.bold;
        fontSize = prev.fontSize;
        ucSkip = prev.ucSkip;
      }
      i += 1;
      continue;
    }
    if (ch === '\r' || ch === '\n') {
      i += 1;
      continue;
    }
    if (ch === '\\') {
      i += 1;
      if (i >= raw.length) break;
      const next = raw[i];
      if (next === '*' && raw[i + 1] === '\\') {
        skip = true;
        i += 1;
        continue;
      }
      if (next === '\\' || next === '{' || next === '}') {
        if (!skip) currentText += next;
        i += 1;
        continue;
      }
      if (next === '~') {
        if (!skip) currentText += ' ';
        i += 1;
        continue;
      }
      if (next === '_' || next === '-') {
        if (!skip) currentText += '-';
        i += 1;
        continue;
      }
      if (next === '\'') {
        const hex = raw.slice(i + 1, i + 3);
        const code = Number.parseInt(hex, 16);
        if (!skip && Number.isFinite(code)) {
          currentText += new TextDecoder('windows-1252').decode(new Uint8Array([code]));
        }
        i += 3;
        continue;
      }
      if (next === '\r' || next === '\n') {
        if (!skip) flushParagraph();
        i += 1;
        continue;
      }
      // Control word
      const wordStart = i;
      while (i < raw.length && /[a-z]/i.test(raw[i])) i += 1;
      const word = raw.slice(wordStart, i);
      let paramStr = '';
      if (i < raw.length && (raw[i] === '-' || /\d/.test(raw[i]))) {
        const pStart = i;
        i += 1;
        while (i < raw.length && /\d/.test(raw[i])) i += 1;
        paramStr = raw.slice(pStart, i);
      }
      if (i < raw.length && raw[i] === ' ') i += 1;
      const param = paramStr ? Number(paramStr) : undefined;

      if (rtfSkipDestinations.has(word)) {
        skip = true;
        continue;
      }
      if (skip) continue;

      if (word === 'uc' && param !== undefined) {
        ucSkip = Math.max(0, param);
      } else if (word === 'u' && param !== undefined) {
        const code = param < 0 ? param + 65536 : param;
        currentText += String.fromCodePoint(code);
        // Skip replacement fallback characters after \uN.
        for (let s = 0; s < ucSkip && i < raw.length; s += 1) {
          if (raw[i] === '\\' && raw[i + 1] === '\'') i += 4;
          else if (raw[i] !== '{' && raw[i] !== '}') i += 1;
        }
      } else if (word === 'pard') {
        inTable = false;
        bold = false;
        fontSize = 24;
      } else if (word === 'intbl') {
        inTable = true;
      } else if (word === 'b') {
        bold = param !== 0;
      } else if (word === 'fs' && param !== undefined) {
        fontSize = param;
      } else if (word === 'tab') {
        currentText += '    ';
      } else if (word === 'line') {
        currentText += '\n';
      } else if (word === 'cell') {
        currentCells.push(currentText.replace(/[ \t]+/g, ' ').trim());
        currentText = '';
      } else if (word === 'row') {
        if (currentText.trim()) {
          currentCells.push(currentText.replace(/[ \t]+/g, ' ').trim());
          currentText = '';
        }
        if (currentCells.some(Boolean)) pendingTable.push(currentCells);
        currentCells = [];
        inTable = false;
      } else if (word === 'par') {
        if (!inTable) {
          if (bold && fontSize >= 28 && !blocks.length) headingCandidate = true;
          flushParagraph();
        } else {
          currentText += ' ';
        }
      }
      continue;
    }

    if (!skip) {
      if (bold && fontSize >= 28 && !currentText.trim() && !blocks.length) headingCandidate = true;
      currentText += ch;
    }
    i += 1;
  }

  flushParagraph();
  flushTable();
  if (!blocks.length) return undefined;
  const caption = truncated
    ? `First ${previewBlockLimit} sections`
    : plural(blocks.length, 'section');
  return buildDocumentElement(blocks, caption);
}

/* ── ZIP ───────────────────────────────────────────────────────────────────── */

async function previewZip(file: File, locale: Locale, alive: () => boolean): Promise<DocumentPreviewResult | undefined> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!alive()) return undefined;
  const entries = listZipDirectory(bytes);
  if (!entries) return undefined;

  const files = entries.filter((entry) => {
    const base = entry.name.split('/').pop() ?? '';
    return Boolean(base) && !entry.name.endsWith('/') && !base.startsWith('._') && base !== '.DS_Store';
  });
  if (!files.length) return undefined;

  const truncated = files.length > previewRowLimit;
  const rows: string[][] = [['File', 'Type', 'Size', 'Status']];
  for (const entry of files.slice(0, previewRowLimit)) {
    const base = entry.name.split('/').pop() ?? entry.name;
    const extMatch = /\.([a-z0-9]+)$/i.exec(base);
    const ext = extMatch ? extMatch[1].toUpperCase() : 'FILE';
    const status = entry.encrypted
      ? 'Encrypted'
      : zipConvertiblePattern.test(base)
        ? 'Will convert'
        : 'Skipped';
    rows.push([entry.name, ext, fileSize(entry.uncompressed, locale), status]);
  }

  const caption = truncated
    ? `First ${previewRowLimit} files`
    : plural(files.length, 'file');
  const table = buildDataTable(rows, caption);
  return { element: table, zoomTarget: table, baseRem: 0.875 };
}

/* ── Dispatcher ────────────────────────────────────────────────────────────── */

export async function documentPreview(
  file: File,
  kind: PreviewKind,
  locale: Locale,
  alive: () => boolean,
): Promise<DocumentPreviewResult | undefined> {
  switch (kind) {
    case 'txt': return previewTxt(file, alive);
    case 'html': return previewHtml(file, alive);
    case 'xlsx': return previewXlsx(file, alive);
    case 'ods': return previewOds(file, alive);
    case 'docx': return previewDocx(file, alive);
    case 'odt': return previewOdt(file, alive);
    case 'pptx': return previewPptx(file, alive);
    case 'odp': return previewOdp(file, alive);
    case 'rtf': return previewRtf(file, alive);
    case 'zip': return previewZip(file, locale, alive);
    case 'doc': return undefined;
  }
}
