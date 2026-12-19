import { resultCount } from '../result-summary';
import { degrees as pdfDegrees, PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFRawStream, PDFString } from 'pdf-lib';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { openLocalPdf } from '../pdf/local-pdf';
import { runQpdf } from '../pdf/qpdf-client';
import { createZipArchive } from '../zip';
import type { WorkbenchOutput } from '../types';
import type { QpdfRequest } from '../pdf/qpdf-worker';

async function runQpdfStandalone(request: QpdfRequest): Promise<ArrayBuffer> {
  let cleanup: (() => void) | undefined;
  const job = {
    signal: new AbortController().signal,
    onDispose: (cb: () => void) => { cleanup = cb; },
  } as Parameters<typeof runQpdf>[1];
  try {
    return await runQpdf(request, job);
  } finally {
    cleanup?.();
  }
}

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
  const doc = await task.promise;
  try {
    const pages: string[] = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      const content = await (await doc.getPage(i)).getTextContent();
      pages.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' ').replace(/\s+/g, ' ').trim());
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

function parsePageRanges(text: string, total: number): number[] {
  const out = new Set<number>();
  for (const part of String(text || '').split(/[,，]/)) {
    const t = part.trim();
    if (!t) continue;
    const range = /^(\d+)\s*-\s*(\d+)$/.exec(t);
    if (range) {
      // Clamp to the document so huge ranges stay instant.
      const lo = Math.max(1, Math.min(Number(range[1]), Number(range[2])));
      const hi = Math.min(total, Math.max(Number(range[1]), Number(range[2])));
      for (let i = lo; i <= hi; i += 1) out.add(i - 1);
    } else if (/^\d+$/.test(t)) {
      const n = Number(t);
      if (n >= 1 && n <= total) out.add(n - 1);
    }
  }
  return [...out].sort((a, b) => a - b);
}

/** BaseFont names from page resources (object streams included), plus a raw scan. */
function fontNamesOf(doc: PDFDocument, raw: string): Set<string> {
  const names = new Set<string>();
  for (const page of doc.getPages()) {
    const resources = page.node.lookup(PDFName.of('Resources'));
    const fontDict = resources instanceof PDFDict ? resources.lookup(PDFName.of('Font')) : undefined;
    if (!(fontDict instanceof PDFDict)) continue;
    for (const [, ref] of fontDict.entries()) {
      const descriptor = doc.context.lookup(ref);
      const baseFont = descriptor instanceof PDFDict ? descriptor.lookup(PDFName.of('BaseFont')) : undefined;
      if (baseFont instanceof PDFName) names.add(baseFont.decodeText().replace(/^[A-Z]{6}\+/, ''));
    }
  }
  for (const match of raw.matchAll(/\/BaseFont\s*\/([^\s/<>\[\]()]+)/g)) names.add(match[1].replace(/^[A-Z]{6}\+/, ''));
  return names;
}

function paperName(w: number, h: number): string {
  const key = `${Math.round(w)}x${Math.round(h)}`;
  const table: Record<string, string> = {
    '595x842': 'A4', '420x595': 'A5', '842x1191': 'A3', '612x792': 'Letter', '612x1008': 'Legal',
    '842x595': 'A4 landscape', '1191x842': 'A3 landscape', '792x612': 'Letter landscape',
  };
  return table[key] ?? `${Math.round(w)} × ${Math.round(h)} pt`;
}

async function copyPagesToNew(source: PDFDocument, indices: number[]): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  for (const page of await out.copyPages(source, indices)) out.addPage(page);
  return out.save();
}

export async function processPdfExtras(
  slug: string,
  values: Record<string, unknown>,
  files: readonly File[],
): Promise<WorkbenchOutput | null> {
  const num = (k: string, fallback = 0) => {
    const v = Number(values[k]);
    return Number.isFinite(v) ? v : fallback;
  };
  const file = files[0];
  if (!file && slug !== 'pdf-to-html') { /* fallthrough throws below where relevant */ }

  const requireFile = () => {
    if (!file) throw new Error('Choose an unlocked PDF file first.');
    return file;
  };

  if (slug === 'pdf-change-password') {
    requireFile();
    const oldPassword = String(values.oldPassword || '');
    const newPassword = String(values.newPassword || '');
    if (!oldPassword) throw new Error('Enter the current password.');
    if (!newPassword) throw new Error('Enter the new password.');
    if (oldPassword === newPassword) throw new Error('New password must differ from the current password.');
    const bytes = (await file!.arrayBuffer()) as ArrayBuffer;
    const out = await runQpdfStandalone({ operation: 'change-password', bytes, oldPassword, newPassword });
    return {
      meta: 'Password changed. The old password no longer opens this file.',
      downloads: [{ filename: `${file!.name.replace(/\.pdf$/i, '')}-new-password.pdf`, blob: new Blob([out], { type: 'application/pdf' }) }],
    };
  }

  if (slug === 'pdf-restrict') {
    requireFile();
    const input = await loadPdfDoc(file!);
    if (input.isEncrypted) throw new Error('This PDF is password-protected. Unlock it first, then try again.');
    const password = String(values.password || '');
    const bytes = (await file!.arrayBuffer()) as ArrayBuffer;
    const permissions = {
      print: values.allowPrint === false ? 'none' as const : values.allowPrint ? 'full' as const : 'none' as const,
      modify: values.allowModify ? 'all' as const : 'none' as const,
      extract: values.allowCopy === true,
      annotate: values.allowModify === true,
      form: values.allowModify === true,
      assemble: values.allowModify === true,
      modifyOther: values.allowModify === true,
    };
    const out = await runQpdfStandalone({ operation: 'restrict', bytes, password, permissions });
    return {
      meta: `Permissions restricted (print ${permissions.print}, modify ${permissions.modify}, copy ${permissions.extract ? 'allowed' : 'blocked'}).${password ? ' Open password protects the file.' : ' The file opens without a password.'}`,
      downloads: [{ filename: `${file!.name.replace(/\.pdf$/i, '')}-restricted.pdf`, blob: new Blob([out], { type: 'application/pdf' }) }],
    };
  }

  if (slug === 'pdf-to-html') {
    // Accepts a PDF file; converts its text layer into simple semantic HTML.
    if (!file) throw new Error('Choose an unlocked PDF file first.');
    const pages = await extractPdfTextPages(file);
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const body = pages.map((text, i) => `<section>\n<h2>Page ${i + 1}</h2>\n<p>${esc(text) || '<em>(no extractable text)</em>'}</p>\n</section>`).join('\n');
    const html = `<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8"><title>${esc(file.name.replace(/\.pdf$/i, ''))}</title></head>\n<body>\n${body}\n</body>\n</html>`;
    return {
      meta: `Converted ${resultCount(pages.length, 'page')} of PDF text to HTML. Layout, images, and styling are not carried over.`,
      text: html,
      format: 'code',
      downloads: [{ filename: `${file.name.replace(/\.pdf$/i, '')}.html`, blob: new Blob([html], { type: 'text/html' }) }],
    };
  }

  if (!file) return null;
  const stem = file.name.replace(/\.pdf$/i, '') || 'document';

  if (slug === 'pdf-version') {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const head = new TextDecoder().decode(bytes.subarray(0, 1024));
    const version = /%PDF-(\d+\.\d+)/.exec(head)?.[1] ?? '(unknown header)';
    const doc = await loadPdfDoc(file);
    const tail = new TextDecoder('latin1').decode(bytes.subarray(Math.max(0, bytes.length - 2048)));
    const linearized = /Linearized/.test(head);
    // Tagged PDFs mark the catalog or carry a structure tree.
    const markInfo = doc.catalog.lookup(PDFName.of('MarkInfo'));
    const marked = (markInfo instanceof PDFDict && String(markInfo.lookup(PDFName.of('Marked'))) === 'true')
      || Boolean(doc.catalog.lookup(PDFName.of('StructTreeRoot')));
    const metaValue = (value: string | undefined) => doc.isEncrypted ? '(encrypted)' : value || '(unset)';
    return {
      meta: `PDF ${version}${doc.isEncrypted ? ' · encrypted' : ''}${linearized ? ' · linearized (fast web view)' : ''}`,
      rows: [
        ['Property', 'Value'],
        ['PDF version (header)', version],
        ['Pages', String(doc.getPageCount())],
        ['Encrypted', doc.isEncrypted ? 'yes' : 'no'],
        ['Linearized / fast web view', linearized ? 'yes' : 'not detected in header'],
        ['Tagged (accessibility)', marked ? 'yes' : 'no'],
        ['Has EOF marker', tail.includes('%%EOF') ? 'yes' : 'missing — file may be truncated'],
        ['Title', metaValue(doc.getTitle())],
        ['Producer', metaValue(doc.getProducer())],
        ['File size', `${(file.size / 1024).toFixed(1)} KB`],
      ],
    };
  }

  if (slug === 'pdf-page-counter' || slug === 'pdf-page-dimensions') {
    const doc = await loadPdfDoc(file);
    const pages = doc.getPages();
    if (!pages.length) throw new Error('This PDF has no pages.');
    // Visible size: the CropBox, swapped for quarter-turn display rotations.
    const visible = (p: (typeof pages)[number]) => {
      const box = p.getCropBox();
      const angle = ((p.getRotation().angle % 360) + 360) % 360;
      const sideways = angle === 90 || angle === 270;
      return { width: sideways ? box.height : box.width, height: sideways ? box.width : box.height };
    };
    if (slug === 'pdf-page-counter') {
      const sizes = pages.map(visible);
      return {
        meta: `${resultCount(pages.length, 'page')}.`,
        rows: [
          ['Metric', 'Count'],
          ['Pages', String(pages.length)],
          ['Portrait', String(sizes.filter((s) => s.height >= s.width).length)],
          ['Landscape', String(sizes.filter((s) => s.width > s.height).length)],
          ['First page size', `${paperName(...Object.values(pages[0].getSize()) as [number, number])}`],
          ...sizes.map((s, i) => [`Page ${i + 1}`, `${paperName(s.width, s.height)} · ${s.width > s.height ? 'landscape' : 'portrait'}`]),
        ],
      };
    }
    const rows: string[][] = [['Page', 'Width (pt)', 'Height (pt)', 'Width (mm)', 'Height (mm)', 'Paper', 'Orientation', 'Rotation']];
    pages.forEach((p, i) => {
      // Visible size: the CropBox, swapped for quarter-turn display rotations.
      const box = p.getCropBox();
      const angle = ((p.getRotation().angle % 360) + 360) % 360;
      const sideways = angle === 90 || angle === 270;
      const width = sideways ? box.height : box.width;
      const height = sideways ? box.width : box.height;
      rows.push([String(i + 1), width.toFixed(1), height.toFixed(1), ((width * 25.4) / 72).toFixed(1), ((height * 25.4) / 72).toFixed(1), paperName(width, height), width > height ? 'landscape' : 'portrait', `${angle}°`]);
    });
    return { meta: `Dimensions for ${resultCount(pages.length, 'page')}`, rows };
  }

  if (slug === 'pdf-structure') {
    const doc = await loadPdfDoc(file);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const raw = new TextDecoder('latin1').decode(bytes);
    const catalogKeys = doc.catalog.entries().map(([k]) => k.toString().replace(/^\//, ''));
    // Font dictionaries often live in object streams, so read them from page
    // resources first and only fall back to a raw scan.
    const fonts = [...fontNamesOf(doc, raw)];
    const annotTypes = [...new Set(raw.match(/\/Subtype\s*\/([A-Za-z]+)/g) ?? [])].map((s) => s.replace('/Subtype', '').trim());
    let attachmentCount = 0;
    try {
      const names = doc.catalog.lookup(PDFName.of('Names')) as PDFDict | undefined;
      const embedded = names?.lookup(PDFName.of('EmbeddedFiles')) as PDFDict | undefined;
      const namesArr = embedded?.lookup(PDFName.of('Names')) as PDFArray | undefined;
      if (namesArr) attachmentCount = Math.floor(namesArr.size() / 2);
    } catch { /* structural scan only */ }
    return {
      meta: `${resultCount(doc.getPageCount(), 'page')} analyzed`,
      rows: [
        ['Property', 'Value'],
        ['Pages', String(doc.getPageCount())],
        ['Encrypted', doc.isEncrypted ? 'yes' : 'no'],
        ['Catalog keys', catalogKeys.join(', ') || '—'],
        ['Fonts found', fonts.length ? fonts.join(', ') : '(none scanned)'],
        ['Object subtypes seen', annotTypes.slice(0, 12).join(', ') || '—'],
        ['Attachments', String(attachmentCount)],
        ['Metadata title', doc.getTitle() || '(unset)'],
        ['Creator / Producer', `${doc.getCreator() || '—'} / ${doc.getProducer() || '—'}`],
      ],
    };
  }

  if (slug === 'pdf-size-analyzer') {
    const doc = await loadPdfDoc(file);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const raw = new TextDecoder('latin1').decode(bytes);
    const streamCount = (raw.match(/\bstream\r?\n/g) ?? []).length;
    const imageCount = (raw.match(/\/Subtype\s*\/Image\b/g) ?? []).length;
    const fontCount = fontNamesOf(doc, raw).size;
    const pages = doc.getPageCount();
    return {
      meta: `${(file.size / 1024).toFixed(1)} KB across ${resultCount(pages, 'page')} (~${(file.size / Math.max(1, pages) / 1024).toFixed(1)} KB/page).`,
      rows: [
        ['What drives this file', 'Value'],
        ['Total size', `${file.size.toLocaleString()} bytes`],
        ['Pages', String(pages)],
        ['Average per page', `${(file.size / Math.max(1, pages) / 1024).toFixed(1)} KB`],
        ['Content streams (approx.)', String(streamCount)],
        ['Embedded image XObjects', String(imageCount)],
        ['Distinct fonts', String(fontCount)],
        ['Tip', imageCount > 0 ? 'Large image XObjects usually dominate size — Compress PDF re-samples them.' : 'No large images detected; size is mostly text/vector structure.'],
      ],
    };
  }

  if (slug === 'pdf-fonts') {
    const found = new Map<string, { subset: boolean; embedded: boolean; subtype: string; count: number }>();
    try {
      const doc = await loadPdfDoc(file);
      if (doc.isEncrypted) throw new Error(`Could not read "${file.name}" as an unlocked PDF.`);
      const recordFont = (dict: PDFDict) => {
        const baseObj = dict.lookup(PDFName.of('BaseFont'));
        const rawName = baseObj instanceof PDFName ? baseObj.decodeText() : '';
        if (!rawName) return;
        const subset = /^[A-Z]{6}\+/.test(rawName);
        const name = rawName.replace(/^[A-Z]{6}\+/, '');
        const subObj = dict.lookup(PDFName.of('Subtype'));
        const subtype = subObj instanceof PDFName ? subObj.decodeText() : '';
        let embedded = false;
        const desc = dict.lookup(PDFName.of('FontDescriptor'));
        if (desc instanceof PDFDict) {
          embedded = Boolean(
            desc.lookup(PDFName.of('FontFile'))
            || desc.lookup(PDFName.of('FontFile2'))
            || desc.lookup(PDFName.of('FontFile3')),
          );
        }
        const descendants = dict.lookup(PDFName.of('DescendantFonts'));
        if (!embedded && descendants instanceof PDFArray) {
          for (let i = 0; i < descendants.size(); i += 1) {
            const child = descendants.lookup(i);
            const childDesc = child instanceof PDFDict ? child.lookup(PDFName.of('FontDescriptor')) : undefined;
            if (childDesc instanceof PDFDict && (
              childDesc.lookup(PDFName.of('FontFile'))
              || childDesc.lookup(PDFName.of('FontFile2'))
              || childDesc.lookup(PDFName.of('FontFile3'))
            )) {
              embedded = true;
            }
          }
        }
        const cur = found.get(name) ?? { subset: false, embedded: false, subtype, count: 0 };
        cur.count += 1;
        cur.subset = cur.subset || subset;
        cur.embedded = cur.embedded || embedded;
        if (!cur.subtype && subtype) cur.subtype = subtype;
        found.set(name, cur);
      };
      for (const page of doc.getPages()) {
        const resources = page.node.lookup(PDFName.of('Resources'));
        const fonts = resources instanceof PDFDict ? resources.lookup(PDFName.of('Font')) : undefined;
        if (fonts instanceof PDFDict) {
          for (const [, ref] of fonts.entries()) {
            const fontDict = doc.context.lookup(ref);
            if (fontDict instanceof PDFDict) recordFont(fontDict);
          }
        }
      }
    } catch (cause) {
      // Encrypted files hide their fonts; report the lock instead of "no fonts".
      if (cause instanceof Error && cause.message.includes('as an unlocked PDF')) throw cause;
      /* fall through to raw scan */
    }
    if (!found.size) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const raw = new TextDecoder('latin1').decode(bytes);
      for (const m of raw.matchAll(/\/BaseFont\s*\/([^\s/<>\[\]()]+)/g)) {
        const subset = /^[A-Z]{6}\+/.test(m[1]);
        const name = m[1].replace(/^[A-Z]{6}\+/, '');
        const around = raw.slice(Math.max(0, (m.index ?? 0) - 400), (m.index ?? 0) + 800);
        const embedded = /FontFile|FontFile2|FontFile3/.test(around);
        const cur = found.get(name) ?? { subset: false, embedded: false, subtype: '', count: 0 };
        cur.count += 1;
        cur.subset = cur.subset || subset;
        cur.embedded = cur.embedded || embedded;
        found.set(name, cur);
      }
    }
    const rows: string[][] = [['Font', 'Type', 'Subset', 'Embedded', 'Pages / refs']];
    for (const [name, info] of found) {
      rows.push([
        name,
        info.subtype || '—',
        info.subset ? 'Yes' : 'No',
        info.embedded ? 'Yes' : 'Standard / external',
        String(info.count),
      ]);
    }
    return {
      meta: found.size ? `${resultCount(found.size, 'distinct font')}.` : 'No fonts detected in page resources.',
      rows: rows.length > 1 ? rows : [['Result', 'No fonts detected']],
    };
  }

  if (slug === 'pdf-color-space') {
    const counts = new Map<string, number>();
    let annots = 0;
    const bump = (key: string) => {
      const clean = key.trim().replace(/^\//, '');
      if (clean) counts.set(clean, (counts.get(clean) ?? 0) + 1);
    };
    const recordColorSpaceObj = (obj: unknown) => {
      if (obj instanceof PDFName) bump(obj.decodeText());
      else if (obj instanceof PDFArray && obj.size() > 0) {
        const first = obj.lookup(0);
        if (first instanceof PDFName) bump(first.decodeText());
      }
    };
    let loaded: PDFDocument | undefined;
    try {
      const doc = await loadPdfDoc(file);
      loaded = doc;
      for (const page of doc.getPages()) {
        const pageAnnots = page.node.lookup(PDFName.of('Annots'));
        if (pageAnnots instanceof PDFArray) annots += pageAnnots.size();
        const resources = page.node.lookup(PDFName.of('Resources'));
        if (!(resources instanceof PDFDict)) continue;
        const csDict = resources.lookup(PDFName.of('ColorSpace'));
        if (csDict instanceof PDFDict) {
          for (const [, ref] of csDict.entries()) recordColorSpaceObj(doc.context.lookup(ref));
        }
        const xobjs = resources.lookup(PDFName.of('XObject'));
        if (xobjs instanceof PDFDict) {
          for (const [, ref] of xobjs.entries()) {
            const stream = doc.context.lookup(ref);
            if (stream instanceof PDFRawStream) {
              recordColorSpaceObj(stream.dict.lookup(PDFName.of('ColorSpace')));
            }
          }
        }
      }
    } catch { /* fall through to raw scan */ }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const raw = new TextDecoder('latin1').decode(bytes);
    // A file that will not load and carries no color markers is not a readable PDF.
    if (!loaded && (!raw.startsWith('%PDF') || !counts.size)) {
      throw new Error(`Could not read "${file.name}" as an unlocked PDF.`);
    }
    for (const m of raw.matchAll(/\/ColorSpace\s*(?:\/([A-Za-z]+)|\[([^\]]+)\])/g)) {
      const key = (m[1] ?? m[2] ?? '').trim().split(/\s+/)[0].replace(/^\//, '');
      if (key && !counts.has(key)) counts.set(key, 1);
    }
    for (const name of ['DeviceRGB', 'DeviceCMYK', 'DeviceGray', 'ICCBased', 'CalRGB', 'Lab', 'Indexed', 'Pattern', 'Separation']) {
      const n = (raw.match(new RegExp(`/${name}\\b`, 'g')) ?? []).length;
      if (n && !counts.has(name)) counts.set(name, n);
    }
    const rawAnnots = (raw.match(/\/Subtype\s*\/(\w+)/g) ?? []).length;
    const totalMarkers = Math.max(annots, rawAnnots);
    const rows: string[][] = [['Color space', 'Occurrences'], ...[...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, String(v)])];
    if (loaded?.isEncrypted) rows.push(['Note', 'This PDF is encrypted; color spaces inside encrypted streams may be missed.']);
    return {
      meta: counts.size
        ? `${resultCount(counts.size, 'color space')} detected · ${resultCount(totalMarkers, 'annotation / subtype marker')}.`
        : 'No explicit image or resource color spaces (page uses default device colors).',
      rows: rows.length > 1 ? rows : [['Color space', 'Default device color (no explicit image/ICCBased profiles)']],
    };
  }

  if (slug === 'pdf-attachments') {
    const doc = await loadPdfDoc(file);
    const downloads: { filename: string; blob: Blob }[] = [];
    const rows: string[][] = [['Attachment', 'Size']];
    /** Embedded files are usually Flate-compressed; decode them for the saved copy. */
    const embeddedBytes = async (stream: PDFRawStream) => {
      const data = stream.getContents();
      const filter = stream.dict.lookup(PDFName.of('Filter'));
      const codec = filter instanceof PDFArray && filter.size() === 1 ? filter.lookup(0) : filter;
      if (codec !== PDFName.of('FlateDecode')) return data;
      try {
        const inflated = await new Response(
          new Blob([new Uint8Array(data)]).stream().pipeThrough(new DecompressionStream('deflate')),
        ).arrayBuffer();
        return new Uint8Array(inflated);
      } catch {
        return data;
      }
    };
    try {
      const names = doc.catalog.lookup(PDFName.of('Names')) as PDFDict | undefined;
      const embedded = names?.lookup(PDFName.of('EmbeddedFiles')) as PDFDict | undefined;
      const namesArr = embedded?.lookup(PDFName.of('Names')) as PDFArray | undefined;
      if (namesArr) {
        for (let i = 0; i + 1 < namesArr.size(); i += 2) {
          const nameObj = namesArr.lookup(i);
          const displayName = nameObj instanceof PDFString || nameObj instanceof PDFHexString
            ? nameObj.decodeText() : `attachment-${downloads.length + 1}`;
          const spec = doc.context.lookup(namesArr.get(i + 1)) as PDFDict | undefined;
          const ef = spec?.lookup(PDFName.of('EF')) as PDFDict | undefined;
          const streamRef = ef?.lookup(PDFName.of('F')) ?? ef?.lookup(PDFName.of('UF'));
          const stream = streamRef ? doc.context.lookup(streamRef) : undefined;
          if (stream instanceof PDFRawStream) {
            const data = await embeddedBytes(stream);
            downloads.push({ filename: displayName.replace(/[\\/:*?"<>|]/g, '_'), blob: new Blob([new Uint8Array(data)]) });
            rows.push([displayName, `${data.length.toLocaleString()} bytes`]);
          } else {
            rows.push([displayName, '(stream not readable)']);
          }
        }
      }
    } catch { /* fall through to scan summary */ }
    if (!downloads.length) {
      const raw = new TextDecoder('latin1').decode(new Uint8Array(await file.arrayBuffer()));
      const namesFound = [...new Set(raw.match(/\/Filespec[\s\S]{0,200}?\/F\s*\(([^)]+)\)/g) ?? [])];
      return {
        meta: 'No extractable embedded files found via the name tree. Scanned /Filespec hints below.',
        rows: [['Scan hint', namesFound.length ? namesFound.join(' · ').slice(0, 300) : 'No /Filespec entries detected']],
      };
    }
    return { meta: `Extracted ${resultCount(downloads.length, 'embedded attachment')}.`, rows, downloads };
  }

  if (slug === 'pdf-delete-blank') {
    const doc = await loadPdfDoc(file);
    if (doc.isEncrypted) throw new Error('This PDF is password-protected. Unlock it first, then try again.');
    const mode = String(values.mode || 'blank');
    let indices: number[];
    if (mode === 'ranges') {
      const drop = new Set(parsePageRanges(String(values.pages || ''), doc.getPageCount()));
      indices = doc.getPageIndices().filter((i) => !drop.has(i));
    } else {
      const pages = await extractPdfTextPages(file);
      indices = doc.getPageIndices().filter((i) => (pages[i] ?? '').trim().length > 0);
      if (!indices.length) indices = doc.getPageIndices();
    }
    if (!indices.length) throw new Error('That would delete every page — refusing to produce an empty PDF.');
    const out = await copyPagesToNew(doc, indices);
    return {
      meta: `Kept ${indices.length} of ${resultCount(doc.getPageCount(), 'page')}.`,
      downloads: [{ filename: `${stem}-cleaned.pdf`, blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }) }],
    };
  }

  if (slug === 'pdf-studio') {
    const doc = await loadPdfDoc(file);
    if (doc.isEncrypted) throw new Error('This PDF is password-protected. Unlock it first, then try again.');
    const mode = String(values.mode || 'rotate');
    const total = doc.getPageCount();
    let indices = doc.getPageIndices();
    if (mode === 'delete') {
      const drop = new Set(parsePageRanges(String(values.pages || ''), total));
      indices = indices.filter((i) => !drop.has(i));
    } else if (mode === 'extract') {
      const picked = parsePageRanges(String(values.pages || ''), total);
      if (String(values.pages || '').trim() && !picked.length) throw new Error('No pages matched that selection.');
      indices = picked.length ? picked : indices;
    } else if (mode === 'reverse') {
      indices = [...indices].reverse();
    }
    if (!indices.length) throw new Error('No pages left after applying that operation.');
    const degrees = Math.round(num('degrees', 90));
    if (mode === 'rotate' && degrees % 90 !== 0) throw new Error('Use a rotation that is a multiple of 90 degrees.');
    const outDoc = await PDFDocument.create();
    const copied = await outDoc.copyPages(doc, indices);
    if (mode === 'rotate') {
      for (const page of copied) {
        const current = page.getRotation().angle;
        page.setRotation(pdfDegrees(((current + degrees) % 360 + 360) % 360));
      }
    }
    for (const page of copied) outDoc.addPage(page);
    const out = await outDoc.save();
    return {
      meta: `${resultCount(outDoc.getPageCount(), 'page')} exported`,
      downloads: [{ filename: `${stem}-studio.pdf`, blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }) }],
    };
  }

  if (slug === 'pdf-compare') {
    if (files.length !== 2) throw new Error('Choose two PDFs to compare.');
    const a = await extractPdfTextPages(files[0]);
    const b = await extractPdfTextPages(files[1]);
    const rows: string[][] = [['Page', `A words`, `B words`, 'Similarity', 'Status']];
    const max = Math.max(a.length, b.length);
    let changed = 0;
    for (let i = 0; i < max; i += 1) {
      const ta = a[i] ?? '';
      const tb = b[i] ?? '';
      const setA = new Set(ta.toLowerCase().split(/\s+/).filter(Boolean));
      const setB = new Set(tb.toLowerCase().split(/\s+/).filter(Boolean));
      const inter = [...setA].filter((w) => setB.has(w)).length;
      const union = new Set([...setA, ...setB]).size || 1;
      const sim = Math.round((inter / union) * 100);
      // Missing pages are reported as such even when blank, before text equality.
      const status = i >= a.length ? 'only in B' : i >= b.length ? 'only in A' : ta === tb ? 'same text' : 'different text';
      if (status !== 'same text') changed += 1;
      rows.push([String(i + 1), String(ta ? ta.split(/\s+/).length : 0), String(tb ? tb.split(/\s+/).length : 0), `${sim}%`, status]);
    }
    return {
      meta: `Text differs on ${changed} of ${resultCount(max, 'page')}.`,
      rows,
    };
  }

  if (slug === 'pdf-screenshot') {
    const session = await openLocalPdf(file, { maxPages: 100 });
    try {
      const pageNumber = Math.max(1, Math.min(session.pageCount, Math.round(num('page', 1))));
      const rendered = await session.renderPage(pageNumber, { scale: Math.max(0.5, Math.min(4, num('scale', 2))), maxSide: 3000, maxPixels: 24_000_000 });
      try {
        const src = rendered.canvas;
        const xPct = Math.max(0, Math.min(95, num('x', 0))) / 100;
        const yPct = Math.max(0, Math.min(95, num('y', 0))) / 100;
        const wPct = Math.max(1, Math.min(100 - xPct * 100, num('width', 100 - xPct * 100))) / 100;
        const hPct = Math.max(1, Math.min(100 - yPct * 100, num('height', 100 - yPct * 100))) / 100;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(src.width * wPct));
        canvas.height = Math.max(1, Math.round(src.height * hPct));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable.');
        ctx.drawImage(src, src.width * xPct, src.height * yPct, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed.'))), 'image/png'));
        return {
          meta: `Screenshot of page ${pageNumber} (${canvas.width} × ${canvas.height}).`,
          downloads: [{ filename: `${stem}-page-${pageNumber}.png`, blob, previewKind: 'img' }],
        };
      } finally { rendered.release(); }
    } finally { await session.close(); }
  }

  if (slug === 'pdf-to-webp') {
    const session = await openLocalPdf(file, { maxPages: 100 });
    try {
      const maxPages = Math.max(1, Math.min(30, session.pageCount, Math.round(num('maxPages', Math.min(10, session.pageCount)))));
      const scale = Math.max(0.5, Math.min(3, num('scale', 1.5)));
      const downloads: { filename: string; blob: Blob; previewKind: 'img' }[] = [];
      const zipEntries: { filename: string; data: Uint8Array<ArrayBuffer> }[] = [];
      for (let p = 1; p <= maxPages; p += 1) {
        const rendered = await session.renderPage(p, { scale, maxSide: 2600, maxPixels: 16_000_000 });
        try {
          const blob = await new Promise<Blob>((resolve, reject) => rendered.canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('WebP export failed in this browser — try PNG via PDF to PNG.'))), 'image/webp', 0.9));
          const filename = `${stem}-page-${String(p).padStart(2, '0')}.webp`;
          if (maxPages === 1) downloads.push({ filename, blob, previewKind: 'img' });
          else zipEntries.push({ filename, data: new Uint8Array(await blob.arrayBuffer()) });
        } finally { rendered.release(); }
      }
      if (zipEntries.length) return { meta: `Rendered ${resultCount(maxPages, 'page')} to WebP. Delivered as ZIP.`, downloads: [{ filename: `${stem}-webp.zip`, blob: createZipArchive(zipEntries) }] };
      return { meta: `Rendered page 1 to WebP.`, downloads };
    } finally { await session.close(); }
  }

  if (slug === 'pdf-resize' || slug === 'pdf-margins') {
    const doc = await loadPdfDoc(file);
    const outDoc = await PDFDocument.create();
    const papers: Record<string, [number, number]> = {
      a4: [595, 842], a5: [420, 595], a3: [842, 1191], letter: [612, 792], legal: [612, 1008],
    };
    if (slug === 'pdf-resize') {
      if (doc.isEncrypted) throw new Error('This PDF is password-protected. Unlock it first, then try again.');
      const name = String(values.paper || 'a4');
      const [pw, ph] = papers[name] ?? papers.a4;
      // Flatten fields first so their values stay visible after embedding.
      let fieldCount = 0;
      try { fieldCount = doc.getForm().getFields().length; if (fieldCount) doc.getForm().flatten(); } catch { /* no form */ }
      for (const page of doc.getPages()) {
        const embedded = page.node.Contents() ? await outDoc.embedPage(page) : undefined;
        if (!embedded) { outDoc.addPage([pw, ph]); continue; }
        // /Rotate is a clockwise display rotation; drawPage rotates counter-clockwise.
        const rotation = (360 - (((page.getRotation().angle % 360) + 360) % 360)) % 360;
        const sideways = rotation === 90 || rotation === 270;
        const dispW = sideways ? embedded.height : embedded.width;
        const dispH = sideways ? embedded.width : embedded.height;
        const landscape = dispW > dispH;
        const targetW = landscape ? ph : pw;
        const targetH = landscape ? pw : ph;
        const sheet = outDoc.addPage([targetW, targetH]);
        const scale = Math.min(targetW / dispW, targetH / dispH);
        const w = embedded.width * scale;
        const h = embedded.height * scale;
        const boxW = sideways ? h : w;
        const boxH = sideways ? w : h;
        const boxX = (targetW - boxW) / 2;
        const boxY = (targetH - boxH) / 2;
        const x = rotation === 90 || rotation === 180 ? boxX + boxW : boxX;
        const y = rotation === 180 || rotation === 270 ? boxY + boxH : boxY;
        sheet.drawPage(embedded, { x, y, width: w, height: h, rotate: pdfDegrees(rotation) });
      }
      const out = await outDoc.save();
      return {
        meta: `Resized ${resultCount(doc.getPageCount(), 'page')} to ${name.toUpperCase()} (content scaled to fit, centered).${fieldCount ? ' Form fields were flattened.' : ''}`,
        downloads: [{ filename: `${stem}-resized.pdf`, blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }) }],
      };
    }
    const marginPt = (Math.max(0, Math.min(50, num('margin', 10))) * 72) / 25.4;
    if (doc.isEncrypted) throw new Error('This PDF is password-protected. Unlock it first, then try again.');
    // Grow each page box by the margin instead of re-embedding the content:
    // that keeps rotation, form fields, annotations and blank pages intact.
    const copied = await outDoc.copyPages(doc, doc.getPageIndices());
    const name = PDFName.of;
    for (const page of copied) {
      outDoc.addPage(page);
      const box = page.getMediaBox();
      page.setMediaBox(box.x - marginPt, box.y - marginPt, box.width + marginPt * 2, box.height + marginPt * 2);
      if (page.node.has(name('CropBox'))) {
        const crop = page.getCropBox();
        page.setCropBox(crop.x - marginPt, crop.y - marginPt, crop.width + marginPt * 2, crop.height + marginPt * 2);
      }
    }
    const out = await outDoc.save();
    return {
      meta: `Added ${Math.round(marginPt)} pt margins around ${resultCount(doc.getPageCount(), 'page')}.`,
      downloads: [{ filename: `${stem}-margined.pdf`, blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }) }],
    };
  }

  if (slug === 'pdf-interleave') {
    if (files.length !== 2) throw new Error('Choose two PDFs: the front/back scans to interleave.');
    const firstDoc = await loadPdfDoc(files[0]);
    const secondDoc = await loadPdfDoc(files[1]);
    if (firstDoc.isEncrypted || secondDoc.isEncrypted) {
      throw new Error('This PDF is password-protected. Unlock it first, then try again.');
    }
    const startWithSecond = String(values.startWith || 'first') === 'second';
    const outDoc = await PDFDocument.create();
    const firstPages = firstDoc.getPages();
    const secondPages = secondDoc.getPages();
    const a = await outDoc.copyPages(firstDoc, firstDoc.getPageIndices());
    const b = await outDoc.copyPages(secondDoc, secondDoc.getPageIndices());
    const seqA = startWithSecond ? b : a;
    const seqB = startWithSecond ? a : b;
    const max = Math.max(seqA.length, seqB.length);
    for (let i = 0; i < max; i += 1) {
      if (seqA[i]) outDoc.addPage(seqA[i]);
      if (seqB[i]) outDoc.addPage(seqB[i]);
    }
    const out = await outDoc.save();
    return {
      meta: `Interleaved ${firstPages.length} + ${secondPages.length} pages into ${outDoc.getPageCount()} pages.`,
      downloads: [{ filename: `${stem}-interleaved.pdf`, blob: new Blob([new Uint8Array(out)], { type: 'application/pdf' }) }],
    };
  }

  return null;
}
