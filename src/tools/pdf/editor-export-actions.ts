import { ToolError } from '../types';
import { fileStem } from '../result-summary';
import { createZipArchive, zipFilename } from '../zip';
import { pdfLimits } from './limits';

export interface EditorExportActionsDeps {
  container: HTMLElement;
  anchor: HTMLElement;
  status: HTMLElement;
  error: HTMLElement;
  isBusy: () => boolean;
  onDelete: () => void;
}

export interface EditorExportActions {
  setResult(blob: Blob, filename: string): void;
  clear(): void;
}

function createIcon(kind: 'print' | 'delete'): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', '20');
  svg.setAttribute('height', '20');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.75');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  if (kind === 'print') {
    for (const d of [
      'M6 9V3h12v6',
      'M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2',
    ]) {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', d);
      svg.append(path);
    }
    const rect = document.createElementNS(ns, 'rect');
    rect.setAttribute('x', '6');
    rect.setAttribute('y', '14');
    rect.setAttribute('width', '12');
    rect.setAttribute('height', '7');
    rect.setAttribute('rx', '1');
    svg.append(rect);
  } else {
    for (const d of [
      'M3 6h18',
      'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6',
      'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
      'M10 11v6M14 11v6',
    ]) {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', d);
      svg.append(path);
    }
  }
  return svg;
}

/**
 * Mounts the shared post-export row (`Export As` menu + inline Print & Delete
 * icon buttons) inside a custom PDF editor's `.pdf-export` container.
 */
export function attachEditorExportActions(deps: EditorExportActionsDeps): EditorExportActions {
  let current: { blob: Blob; filename: string } | undefined;
  let exporting = false;
  const urls = new Set<string>();

  const row = document.createElement('div');
  row.className = 'compress-secondary-row editor-secondary-row';
  row.hidden = true;

  const exportWrap = document.createElement('div');
  exportWrap.className = 'compress-export';
  const exportTrigger = document.createElement('button');
  exportTrigger.type = 'button';
  exportTrigger.className = 'button secondary';
  exportTrigger.textContent = 'Export As';
  exportTrigger.setAttribute('aria-haspopup', 'menu');
  exportTrigger.setAttribute('aria-expanded', 'false');

  const exportMenu = document.createElement('div');
  exportMenu.className = 'compress-menu';
  exportMenu.setAttribute('data-compress-export-menu', '');
  exportMenu.setAttribute('role', 'menu');
  exportMenu.hidden = true;

  const closeMenu = (refocus = false) => {
    exportMenu.hidden = true;
    exportTrigger.setAttribute('aria-expanded', 'false');
    if (refocus) exportTrigger.focus();
  };

  const makeMenuItem = (label: string, format: 'jpg' | 'png') => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'compress-menu-item';
    item.setAttribute('role', 'menuitem');
    item.textContent = label;
    item.addEventListener('click', () => {
      closeMenu();
      void runExport(format);
    });
    return item;
  };

  exportMenu.append(makeMenuItem('Image (.jpg)', 'jpg'), makeMenuItem('Image (.png)', 'png'));
  exportWrap.append(exportTrigger, exportMenu);

  exportTrigger.addEventListener('click', () => {
    if (exportMenu.hidden) {
      exportMenu.hidden = false;
      exportTrigger.setAttribute('aria-expanded', 'true');
      exportMenu.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    } else {
      closeMenu();
    }
  });
  exportMenu.addEventListener('keydown', (event) => {
    const items = [...exportMenu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      closeMenu(true);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      items[(index + 1 + items.length) % items.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      items[(index - 1 + items.length) % items.length]?.focus();
    } else if (event.key === 'Tab') {
      closeMenu();
    }
  });
  document.addEventListener('pointerdown', (event) => {
    if (!exportMenu.hidden && !exportWrap.contains(event.target as Node)) closeMenu();
  });

  const icons = document.createElement('div');
  icons.className = 'compress-icons';
  icons.setAttribute('data-compress-icons', '');

  const print = document.createElement('button');
  print.type = 'button';
  print.className = 'button secondary compress-icon-btn';
  print.title = 'Print';
  print.setAttribute('aria-label', 'Print result');
  print.append(createIcon('print'));
  print.addEventListener('click', () => void runPrint());

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'button secondary compress-icon-btn';
  remove.title = 'Delete';
  remove.setAttribute('aria-label', 'Delete result');
  remove.append(createIcon('delete'));
  remove.addEventListener('click', () => deps.onDelete());

  icons.append(print, remove);
  row.append(exportWrap, icons);
  deps.anchor.after(row);

  async function runPrint() {
    if (!current || deps.isBusy()) return;
    const { blob, filename } = current;
    deps.error.textContent = '';
    deps.status.textContent = 'Preparing print preview…';
    try {
      const { openLocalPdf } = await import('./local-pdf');
      const doc = await openLocalPdf(new File([blob], filename, { type: 'application/pdf' }), { maxPages: pdfLimits.printPages });
      try {
        const { printPdf } = await import('./print-pdf');
        const controller = new AbortController();
        await printPdf(doc, controller.signal, (text) => { deps.status.textContent = text; });
      } finally {
        await doc.close().catch(() => {});
      }
      deps.status.textContent = `Print dialog requested (up to ${pdfLimits.printPages} pages). Use your browser’s print options to continue.`;
    } catch (cause) {
      deps.error.textContent = cause instanceof ToolError && /30 pages/.test(cause.message)
        ? 'Browser printing supports up to 30 pages. Download the original or split it into smaller PDFs to print.'
        : cause instanceof ToolError ? cause.message : 'The file could not be printed. Try downloading it instead.';
      deps.status.textContent = '';
    }
  }

  async function runExport(format: 'jpg' | 'png') {
    if (!current || deps.isBusy() || exporting) return;
    const { blob, filename } = current;
    exporting = true;
    exportTrigger.disabled = true;
    const label = format.toUpperCase();
    deps.error.textContent = '';
    deps.status.textContent = `Preparing ${label} export…`;
    const release: Array<() => void> = [];
    try {
      const { exportPages } = await import('./export-pages');
      const source = new File([blob], filename, { type: 'application/pdf' });
      const artifacts = await exportPages(
        { files: { pdf: [source] }, fields: {}, messages: {}, signal: new AbortController().signal, onDispose: (fn) => release.push(fn) },
        format,
      );
      if (artifacts.length === 1) {
        const [single] = artifacts;
        const url = URL.createObjectURL(single.blob);
        urls.add(url);
        const link = document.createElement('a');
        link.href = url;
        link.download = single.filename;
        document.body.append(link);
        link.click();
        link.remove();
        deps.status.textContent = `Exported 1 ${label} image.`;
        return;
      }
      const entries = [];
      for (const { blob: pageBlob, filename: pageName } of artifacts) {
        entries.push({ filename: pageName, data: new Uint8Array(await pageBlob.arrayBuffer()) });
      }
      const archive = createZipArchive(entries);
      const url = URL.createObjectURL(archive);
      urls.add(url);
      const link = document.createElement('a');
      link.href = url;
      link.download = zipFilename(fileStem(filename), `${format}-pages`);
      document.body.append(link);
      link.click();
      link.remove();
      deps.status.textContent = `Exported ${artifacts.length} ${label} images as a ZIP file.`;
    } catch (cause) {
      deps.error.textContent = cause instanceof ToolError && /(30|100) pages/.test(cause.message)
        ? 'This PDF has more than 30 pages. Export As supports up to 30 pages.'
        : cause instanceof ToolError
          ? cause.message
          : 'The pages could not be exported. Try downloading the PDF instead.';
      deps.status.textContent = '';
    } finally {
      for (const dispose of release) {
        try { dispose(); } catch { /* ignore cleanup failures */ }
      }
      exporting = false;
      exportTrigger.disabled = false;
    }
  }

  return {
    setResult(blob: Blob, filename: string) {
      current = { blob, filename };
      exportMenu.setAttribute('aria-label', `Export ${filename} as another format`);
      print.setAttribute('aria-label', `Print result ${filename}`);
      closeMenu();
      row.hidden = false;
    },
    clear() {
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
      current = undefined;
      closeMenu();
      row.hidden = true;
    },
  };
}
