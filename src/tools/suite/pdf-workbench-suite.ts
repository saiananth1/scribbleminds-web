import { resultCount } from '../result-summary';
import { beginVisiblePage } from '../pdf/edit-pdf';
import { headerFooterSettings, headerFooterPositions, headerFooterStampLayout, stampLabelText, textUnits, wrapText } from '../pdf/page-layout';
import { PDFDocument, PDFName, PDFRef, StandardFonts, degrees, popGraphicsState, rgb } from 'pdf-lib';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { processPdfExtras } from './pdf-extras';
import type { WorkbenchOutput, WorkbenchSuiteProcessor } from '../types';

async function loadPdfDoc(file: File): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false });
  } catch {
    throw new Error(`Could not read "${file.name}" as an unlocked PDF.`);
  }
}

async function extractPdfTextPages(file: File): Promise<string[]> {
  GlobalWorkerOptions.workerSrc = workerUrl;
  const assets = new URL(`${import.meta.env.BASE_URL.replace(/\/?$/, '/')}pdf-assets/`, window.location.origin);
  const task = getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    cMapUrl: new URL('cmaps/', assets).href,
    iccUrl: new URL('iccs/', assets).href,
    standardFontDataUrl: new URL('standard_fonts/', assets).href,
    wasmUrl: new URL('wasm/', assets).href,
    disableWorkerRendering: true,
    stopAtErrors: true,
  });
  const doc = await task.promise.catch((error: unknown) => {
    if (error instanceof Error && error.name === 'PasswordException') {
      throw new Error('This PDF is password-protected. Unlock it first, then try again.');
    }
    throw error;
  });
  try {
    const pages: string[] = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const content = await (await doc.getPage(i)).getTextContent();
      const text = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      pages.push(text);
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

/** Today's calendar date in the user's timezone (ISO yyyy-mm-dd), not UTC. */
function localDateString(date = new Date()) {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

export const processPdfWorkbenchSuite: WorkbenchSuiteProcessor = async (slug, values, files): Promise<WorkbenchOutput> => {
  const extra = await processPdfExtras(slug, values, files);
  if (extra) return extra;
  if (slug === 'markdown-to-pdf') {
    const raw = String(values.input || '');
    if (!raw.trim()) throw new Error('Enter Markdown text to convert to PDF.');
    const doc = await PDFDocument.create();
    const regular = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    let page = doc.addPage([595, 842]);
    let y = 788;

    const addLine = (line: string, font: typeof regular, size: number, indent = 48) => {
      // Keep the bullet: Helvetica uses WinAnsi, which encodes U+2022.
      const safe = line.replace(/[^\x20-\x7e•]/g, ' ');
      const chunks = wrapText(safe, 595 - indent * 2, size,
        font === bold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica);
      for (const part of chunks) {
        if (y < 54) {
          page = doc.addPage([595, 842]);
          y = 788;
        }
        page.drawText(part, { x: indent, y, size, font, color: rgb(0.1, 0.12, 0.16) });
        y -= size * 1.45;
      }
    };

    let inFence = false;
    for (const rawLine of raw.replace(/\r\n/g, '\n').split('\n')) {
      // Fenced code stays literal: no heading or list formatting inside.
      if (/^\s*(```|~~~)/.test(rawLine)) {
        inFence = !inFence;
        addLine(rawLine, regular, 11);
        continue;
      }
      if (inFence) {
        addLine(rawLine, regular, 11);
        continue;
      }
      const h = /^(#{1,3})\s+(.+)$/.exec(rawLine);
      if (h) {
        y -= 6;
        addLine(h[2], bold, h[1].length === 1 ? 20 : h[1].length === 2 ? 16 : 13);
        y -= 2;
      } else if (/^\s*[-*+]\s+(.+)$/.test(rawLine)) {
        addLine(`• ${rawLine.replace(/^\s*[-*+]\s+/, '')}`, regular, 11, 62);
      } else if (!rawLine.trim()) {
        y -= 8;
      } else {
        addLine(rawLine.replace(/\*\*([^*]+)\*\*/g, '$1'), regular, 11);
      }
    }
    const pdfBytes = await doc.save();
    return {
      meta: `Rendered ${resultCount(doc.getPageCount(), 'page')} (${(pdfBytes.byteLength / 1024).toFixed(1)} KB).`,
      downloads: [{ filename: 'markdown.pdf', blob: new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' }) }],
    };
  }

  const file = files[0];
  if (!file) throw new Error('Choose an unlocked PDF file first.');

  if (slug === 'pdf-to-text' || slug === 'pdf-word-counter') {
    const pages = await extractPdfTextPages(file);
    const full = pages.map((t, i) => `--- Page ${i + 1} ---\n${t}`).join('\n\n');
    const allWords = pages.join(' ').trim().split(/\s+/).filter(Boolean).length;
    if (slug === 'pdf-word-counter') {
      const chars = pages.join('').length;
      return {
        meta: `${resultCount(pages.length, 'page')} · ${resultCount(allWords, 'word')}`,
        rows: [
          ['Page', 'Words', 'Characters'],
          ...pages.map((t, i) => [String(i + 1), String(t ? t.split(/\s+/).length : 0), String(t.length)]),
          ['Total', String(allWords), String(chars)],
        ],
      };
    }
    return {
      meta: `Extracted ${resultCount(allWords, 'word')} from ${resultCount(pages.length, 'page')}.`,
      text: full,
      downloads: [{ filename: `${file.name.replace(/\.pdf$/i, '')}.txt`, blob: new Blob([full], { type: 'text/plain' }) }],
    };
  }

  const doc = await loadPdfDoc(file);
  const stem = file.name.replace(/\.pdf$/i, '') || 'document';
  const count = doc.getPageCount();

  if (slug === 'pdf-inspector') {
    const catalogKeys = doc.catalog.entries().map(([k]) => k.toString().replace(/^\//, ''));
    const sizes = doc.getPages().slice(0, 8).map((p, i) => {
      const { width, height } = p.getSize();
      return `P${i + 1}: ${Math.round(width)}×${Math.round(height)} pt`;
    });
    // Encrypted metadata is ciphertext; show the lock instead of mojibake.
    const locked = doc.isEncrypted;
    const metaValue = (value: string | undefined) => locked ? '(encrypted)' : value || '(unset)';
    const dateValue = (date: Date | undefined) => locked ? '(encrypted)' : date ? date.toISOString().slice(0, 10) : '(unset)';
    return {
      meta: `${resultCount(count, 'page')} analyzed${locked ? ' · encrypted' : ''}`,
      rows: [
        ['Property', 'Value'],
        ['Pages', String(count)],
        ['Title', metaValue(doc.getTitle())],
        ['Author', metaValue(doc.getAuthor())],
        ['Subject', metaValue(doc.getSubject())],
        ['Creator / Producer', locked ? '(encrypted)' : `${doc.getCreator() || '—'} / ${doc.getProducer() || '—'}`],
        ['Created / Modified', `${dateValue(doc.getCreationDate())} / ${dateValue(doc.getModificationDate())}`],
        ['Encrypted flag', locked ? 'Yes' : 'No'],
        ['Catalog keys', catalogKeys.join(', ')],
        ['Page sizes (sample)', sizes.join(' · ')],
      ],
    };
  }

  if (slug === 'pdf-remove-metadata') {
    if (doc.isEncrypted) throw new Error('This PDF is password-protected. Unlock it first, then try again.');
    doc.setTitle('');
    doc.setAuthor('');
    doc.setSubject('');
    doc.setKeywords([]);
    doc.setCreator('');
    doc.setProducer('');
    // Clear the XMP packet too: viewers often prefer it over the Info dictionary.
    const metadataRef = doc.catalog.get(PDFName.of('Metadata'));
    if (metadataRef instanceof PDFRef) {
      // Overwrite the stream so its bytes cannot survive as an orphaned object.
      doc.context.assign(metadataRef, doc.context.stream(new Uint8Array(0)));
    }
    doc.catalog.delete(PDFName.of('Metadata'));
    const out = await doc.save({ useObjectStreams: true, updateMetadata: false });
    return {
      meta: `Metadata removed (${resultCount(count, 'page')}, ${(out.byteLength / 1024).toFixed(1)} KB).`,
      downloads: [{ filename: `${stem}-clean.pdf`, blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }) }],
    };
  }

  if (slug === 'pdf-reverse' || slug === 'pdf-duplicate' || slug === 'pdf-extract-odd-even') {
    if (doc.isEncrypted) throw new Error(`Could not read "${file.name}" as an unlocked PDF.`);
    const outDoc = await PDFDocument.create();
    const indices = doc.getPageIndices();
    const picked = slug === 'pdf-reverse'
      ? [...indices].reverse()
      : slug === 'pdf-duplicate'
        ? indices.flatMap((i) => [i, i])
        : values.parity === 'even'
          ? indices.filter((i) => (i + 1) % 2 === 0)
          : indices.filter((i) => (i + 1) % 2 === 1);
    if (!picked.length) throw new Error('No pages matched that selection.');
    for (const page of await outDoc.copyPages(doc, picked)) outDoc.addPage(page);
    const out = await outDoc.save();
    return {
      meta: `Exported ${resultCount(outDoc.getPageCount(), 'page')}.`,
      downloads: [{ filename: `${stem}-${slug.replace('pdf-', '')}.pdf`, blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }) }],
    };
  }

  if (slug === 'pdf-n-up' || slug === 'pdf-booklet') {
    if (doc.isEncrypted) throw new Error(`Could not read "${file.name}" as an unlocked PDF.`);
    const outDoc = await PDFDocument.create();
    const perPage = slug === 'pdf-booklet' ? 2 : Number(values.perPage) === 4 ? 4 : 2;
    const embedded = [];
    for (const p of doc.getPages()) {
      embedded.push(p.node.Contents() ? await outDoc.embedPage(p) : null);
    }
    let order = embedded.map((_, i) => i);
    if (slug === 'pdf-booklet') {
      const padded = Math.ceil(order.length / 4) * 4;
      const booklet: number[] = [];
      for (let i = 0; i < padded / 2; i += 1) {
        const left = i % 2 === 0 ? padded - 1 - i : i;
        const right = i % 2 === 0 ? i : padded - 1 - i;
        booklet.push(left < embedded.length ? left : -1, right < embedded.length ? right : -1);
      }
      order = booklet;
    }
    const rowsCount = perPage === 4 ? 2 : 1;
    const sheetW = perPage === 2 ? 842 : 595;
    const sheetH = perPage === 2 ? 595 : 842;
    const cellW = sheetW / 2;
    const cellH = sheetH / rowsCount;

    for (let i = 0; i < order.length; i += perPage) {
      const sheet = outDoc.addPage([sheetW, sheetH]);
      for (let slot = 0; slot < perPage && i + slot < order.length; slot += 1) {
        const idx = order[i + slot];
        if (idx < 0) continue;
        const pageEmb = embedded[idx];
        if (!pageEmb) continue;
        const source = doc.getPage(idx);
        // /Rotate is a clockwise display rotation; drawPage rotates counter-clockwise.
        const rotation = (360 - (((source.getRotation().angle % 360) + 360) % 360)) % 360;
        const sideways = rotation === 90 || rotation === 270;
        const effectiveW = sideways ? pageEmb.height : pageEmb.width;
        const effectiveH = sideways ? pageEmb.width : pageEmb.height;
        const scale = Math.min((cellW - 24) / effectiveW, (cellH - 24) / effectiveH);
        const w = pageEmb.width * scale;
        const h = pageEmb.height * scale;
        const boxW = sideways ? h : w;
        const boxH = sideways ? w : h;
        const boxX = slot % 2 * cellW + (cellW - boxW) / 2;
        const boxY = sheetH - (Math.floor(slot / 2) + 1) * cellH + (cellH - boxH) / 2;
        // drawPage rotates around the origin, so shift the anchor per quarter turn.
        const x = rotation === 90 || rotation === 180 ? boxX + boxW : boxX;
        const y = rotation === 180 || rotation === 270 ? boxY + boxH : boxY;
        sheet.drawPage(pageEmb, { x, y, width: w, height: h, rotate: degrees(rotation) });
      }
    }
    const out = await outDoc.save();
    return {
      meta: `Imposed ${resultCount(count, 'source page')} onto ${resultCount(outDoc.getPageCount(), 'sheet')}.`,
      downloads: [{ filename: `${stem}-${slug.replace('pdf-', '')}.pdf`, blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }) }],
    };
  }

  if (slug === 'pdf-bates' || slug === 'pdf-header-footer' || slug === 'pdf-add-date') {
    if (doc.isEncrypted) throw new Error(`Could not read "${file.name}" as an unlocked PDF.`);
    const bates = slug === 'pdf-bates';
    const settings = slug === 'pdf-header-footer' ? headerFooterSettings(values, count) : undefined;
    if (settings?.pageError) throw new Error(settings.pageError);
    const stamps = settings && headerFooterPositions.map(position => {
      const stamp = settings[position];
      const color = Number.parseInt(stamp.color.slice(1), 16);
      return { ...stamp, color: rgb((color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255) };
    }).filter(stamp => stamp.text);
    const boldFont = !stamps || stamps.some(stamp => stamp.bold) ? await doc.embedFont(StandardFonts.HelveticaBold) : undefined;
    const regularFont = stamps?.some(stamp => !stamp.bold) ? await doc.embedFont(StandardFonts.Helvetica) : undefined;
    let stamped = 0;
    const prefix = stampLabelText(values.text || (slug === 'pdf-add-date' ? localDateString() : 'DOC'));
    doc.getPages().forEach((page, idx) => {
      if (settings && !settings.includesPage(idx + 1)) return;
      stamped++;
      const { width, height } = beginVisiblePage(page);
      if (stamps) {
        for (const { text, placement, margin, stampSize, color, bold } of stamps) {
          const { x, y, size } = headerFooterStampLayout(
            { width, height }, text, placement, margin, stampSize, bold,
          );
          page.drawText(text, { x, y, size, font: bold ? boldFont : regularFont, color });
        }
      } else {
        const text = bates ? `${prefix}-${String(idx + 1).padStart(5, '0')}` : prefix;
        const inset = Math.min(20, width * 0.1);
        const units = textUnits(text, StandardFonts.HelveticaBold);
        const size = Math.min(10, (width - 2 * inset) / units, height * 0.15);
        const x = Math.max(inset, Math.min(width - (bates ? 160 : 120), width - inset - units * size));
        const y = bates ? Math.min(20, height * 0.2) : height - Math.min(28, height * 0.3);
        const grey = bates ? 0.15 : 0.2;
        page.drawText(text, { x, y, size, font: boldFont, color: rgb(grey, grey, grey) });
      }
      page.pushOperators(popGraphicsState());
    });
    if (!stamped) throw new Error('This PDF has no even pages. Choose a different option under Apply to.');
    const out = await doc.save();
    return {
      meta: `${resultCount(stamped, 'page')} updated`,
      downloads: [{ filename: `${stem}-${slug.replace('pdf-', '')}.pdf`, blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }) }],
    };
  }

  throw new Error(`Unknown PDF workbench tool: ${slug}`);
};
