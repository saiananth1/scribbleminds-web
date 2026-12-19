import { fileSize, messages, type Locale } from '../../i18n';
import { ToolError, type ToolResult } from '../types';
import { createZipArchive, zipFilename } from '../zip';
import { continueHref, continueTargetsFor, imagesContinueTargets, scanContinueTargets, type ContinueTarget } from '../continue-links';
import { fileStem } from '../result-summary';
import { pdfLimits } from './limits';
import type { LocalPdf } from './local-pdf';
import type { FitMargin, PageOrientation, Paper } from './image-pdf';
import { attachPagePreview } from './page-preview';
import { cropSides, normalizeRotation, type CropMargins, type PageEdit } from './page-state';
import type { WorkspaceMode } from './tool-definitions';
import { attachCropHandles } from './crop-handles';
import { attachEditorExportActions } from './editor-export-actions';

const SVG_NS = 'http://www.w3.org/2000/svg';

const CONTINUE_ICON_PATHS: Record<string, readonly string[]> = {
  'compress-pdf': ['M4 14h6v6', 'M20 10h-6V4', 'M14 10l7-7', 'M3 21l7-7'],
  'merge-pdf': ['M12 3l9 5-9 5-9-5 9-5z', 'M3 13l9 5 9-5', 'M3 17l9 5 9-5'],
  'split-pdf': ['M16 3h5v5', 'M8 3H3v5', 'M12 22V8.3a4 4 0 0 0-1.17-2.83L3 3', 'M21 3l-7.83 2.47A4 4 0 0 0 12 8.3'],
  'organize-pdf': ['M4 4h6v6H4z', 'M14 4h6v6h-6z', 'M4 14h6v6H4z', 'M14 14h6v6h-6z'],
  'delete-pdf-pages': ['M3 6h18', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6', 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2'],
  'rotate-pdf-pages': ['M21 12a9 9 0 1 1-3-6.7L21 8', 'M21 3v5h-5'],
  'extract-pdf-pages': ['M14 3h7v7', 'M10 14L21 3', 'M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5'],
  'crop-pdf-pages': ['M6 2v14a2 2 0 0 0 2 2h14', 'M18 22V8a2 2 0 0 0-2-2H2'],
  'pdf-ocr': ['M3 7V5a2 2 0 0 1 2-2h2', 'M17 3h2a2 2 0 0 1 2 2v2', 'M21 17v2a2 2 0 0 1-2 2h-2', 'M7 21H5a2 2 0 0 1-2-2v-2', 'M7 12h10', 'M7 9h6', 'M7 15h8'],
  'protect-pdf': ['M7 11V7a5 5 0 0 1 10 0v4', 'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z'],
  'sign-pdf': ['M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z'],
};

function createContinueIcon(slug: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', '18');
  svg.setAttribute('height', '18');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.75');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const paths = CONTINUE_ICON_PATHS[slug] ?? [
    'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z',
    'M14 2v6h6',
  ];
  for (const d of paths) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

function button(text: string, label: string, action: () => void) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'button secondary';
  element.textContent = text;
  element.setAttribute('aria-label', label);
  element.addEventListener('click', action);
  return element;
}

function swapInto<T>(items: T[], from: number, to: number) {
  const [item] = items.splice(from, 1);
  items.splice(to, 0, item);
}

export function attachPdfWorkspace(root: HTMLElement) {
  const mode = root.dataset.pdfWorkspace as WorkspaceMode;
  const locale = root.dataset.locale as Locale;
  const viewer = mode === 'view';
  const merge = mode === 'merge';
  const images = mode === 'images' || mode === 'scan';
  const reorder = merge || images || mode === 'organize';
  const selectable = !viewer && !reorder;
  const picker = root.querySelector<HTMLInputElement>('[data-picker]')!;
  const camera = root.querySelector<HTMLInputElement>('[data-camera]');
  const useCameras = root.querySelectorAll<HTMLButtonElement>('[data-use-camera]');
  const paper = root.querySelector<HTMLSelectElement>('[data-paper]');
  const orientation = root.querySelector<HTMLSelectElement>('[data-orientation]');
  const fitMargin = root.querySelector<HTMLSelectElement>('[data-fit-margin]');
  const choose = root.querySelector<HTMLButtonElement>('[data-choose]')!;
  const clear = root.querySelector<HTMLButtonElement>('[data-clear]')!;
  const drop = root.querySelector<HTMLElement>('[data-drop]')!;
  const controls = root.querySelector<HTMLFieldSetElement>('[data-controls]')!;
  const list = root.querySelector<HTMLOListElement>('[data-list]');
  const run = root.querySelector<HTMLButtonElement>('[data-run]')!;
  const status = root.querySelector<HTMLElement>('[data-status]')!;
  const error = root.querySelector<HTMLElement>('[data-error]')!;
  // The controls are hidden while picking or opening a file. Keep the same
  // live regions accessible for validation and for the subsequent editor.
  const feedback = root.querySelector<HTMLElement>('[data-pick-feedback]')!;
  const feedbackHome = error.parentElement!;
  feedback.append(status, error);
  const results = root.querySelector<HTMLElement>('[data-results]')!;
  const downloads = root.querySelector<HTMLUListElement>('[data-downloads]')!;
  const toolText = messages(locale).tool;
  const summary = results.querySelector<HTMLElement>('[data-result-summary]')!;
  const zipRow = document.createElement('div');
  zipRow.className = 'pdf-result-zip';
  zipRow.hidden = true;
  const zipButton = document.createElement('button');
  zipButton.type = 'button';
  zipButton.className = 'button';
  zipButton.textContent = toolText.downloadAll;
  zipButton.setAttribute('aria-label', toolText.downloadAll);
  zipRow.append(zipButton);
  results.insertBefore(zipRow, downloads);
  const resetRow = document.createElement('div');
  resetRow.className = 'pdf-result-reset';
  resetRow.hidden = true;
  const startOver = document.createElement('button');
  startOver.type = 'button';
  startOver.className = 'button secondary';
  startOver.textContent = toolText.startOver;
  resetRow.append(startOver);
  const exportActions = attachEditorExportActions({
    container: results,
    anchor: downloads,
    status,
    error,
    isBusy: () => job !== undefined,
    onDelete: () => startOver.click(),
  });
  const continueNav = document.createElement('nav');
  continueNav.className = 'pdf-result-continue';
  continueNav.setAttribute('data-result-continue', '');
  continueNav.setAttribute('aria-label', toolText.continueHeading);
  continueNav.hidden = true;
  results.append(continueNav);
  results.append(resetRow);
  let resultsReady = false;
  let lastArtifacts: ToolResult[] = [];
  let separateOutput = false;
  const original = root.querySelector<HTMLAnchorElement>('[data-original]');
  const viewerInfo = root.querySelector<HTMLElement>('[data-viewer-info]');
  const viewerFileEl = root.querySelector<HTMLElement>('[data-viewer-file]');
  const viewerPagesEl = root.querySelector<HTMLElement>('[data-viewer-pages]');
  const viewerSizeEl = root.querySelector<HTMLElement>('[data-viewer-size]');
  const viewerDimsEl = root.querySelector<HTMLElement>('[data-viewer-dims]');
  const cropMask = root.querySelector<HTMLElement>('[data-crop-mask]');
  const cropShade = root.querySelector<HTMLElement>('[data-crop-shade]');
  const cropShadeClip = root.querySelector<HTMLElement>('.pdf-crop-shade-clip');
  const sheet = root.querySelector<HTMLElement>('[data-sheet]');
  const cropRadios = root.querySelectorAll<HTMLInputElement>('[data-crop-scope]');
  const cropReset = root.querySelector<HTMLButtonElement>('[data-crop-reset]');
  const cropWarning = root.querySelector<HTMLElement>('[data-crop-warning]');
  const cropKept = root.querySelector<HTMLElement>('[data-crop-kept]');
  const cropGuideHint = root.querySelector<HTMLElement>('[data-crop-guide-hint]');
  const cropSummary = root.querySelector<HTMLElement>('[data-crop-summary]');
  const previewDrawer = root.querySelector<HTMLElement>('[data-preview-drawer]');
  const closePreview = root.querySelector<HTMLButtonElement>('[data-close-preview]');
  const marginInputs = root.querySelectorAll<HTMLInputElement>('[data-margin]');
  const selectAll = root.querySelector<HTMLButtonElement>('[data-select-all]');
  const selectNone = root.querySelector<HTMLButtonElement>('[data-select-none]');
  if (mode === 'extract') {
    const outputFieldset = document.createElement('fieldset');
    outputFieldset.className = 'pdf-output-mode';
    outputFieldset.setAttribute('data-output-mode', '');
    const legend = document.createElement('legend');
    legend.textContent = 'Output files';
    const combinedLabel = document.createElement('label');
    combinedLabel.className = 'pdf-radio';
    const combined = document.createElement('input');
    combined.type = 'radio';
    combined.name = 'pdf-output-mode';
    combined.value = 'combined';
    combined.checked = true;
    combinedLabel.append(combined, 'One PDF with all chosen pages');
    const separateLabel = document.createElement('label');
    separateLabel.className = 'pdf-radio';
    const separate = document.createElement('input');
    separate.type = 'radio';
    separate.name = 'pdf-output-mode';
    separate.value = 'separate';
    separateLabel.append(separate, 'Separate PDF for each chosen page');
    outputFieldset.append(legend, combinedLabel, separateLabel);
    outputFieldset.addEventListener('change', () => {
      separateOutput = separate.checked;
      afterChange();
    });
    const anchor = run.closest('.pdf-studio-actions') ?? run.closest('.pdf-studio-toolbar') ?? run.closest('.pdf-actions');
    anchor?.before(outputFieldset);
  }
  const rotateButtons = root.querySelectorAll<HTMLButtonElement>('[data-rotate]');
  const reupload = root.querySelector<HTMLButtonElement>('[data-pdf-reupload]');
  const directApp = document.body.classList.contains('app-shell');
  const isStudio = mode === 'crop' || mode === 'view';
  const urls = new Set<string>();
  const thumbCleanups: (() => void)[] = [];
  const mergeThumbs = new WeakMap<File, { url: string; pageCount: number }>();
  // Per-file page counts for the merge totals line. `undefined` means the file
  // could not be opened here (for example an encrypted PDF); merge-time
  // validation still produces the authoritative error for those files.
  const mergePages = new Map<File, number | undefined>();
  const mergeCounting = new Set<File>();
  let lastTotals = '';
  let thumbGeneration = 0;
  let files: File[] = [];
  let pages: PageEdit[] = [];
  let pdf: LocalPdf | undefined;
  let job: AbortController | undefined;
  let originalUrl: string | undefined;
  let releasePrint: (() => void) | undefined;
  let dragFrom: number | undefined;
  const preview = !merge ? attachPagePreview(root, {
    onPage: (index, activeSheet, reason) => {
      if (cropShadeClip) activeSheet.append(cropShadeClip);
      if (cropMask) activeSheet.append(cropMask);
      updateCurrentPage(index, reason !== 'scroll');
    },
    isLocked: () => job !== undefined,
  }) : undefined;

  function showPdfPreview(position = 0) {
    if (!preview || !pdf) return;
    const opened = pdf;
    preview.set({
      length: pages.length,
      label: (index) => `Page ${pages[index].source}`,
      size: async (index) => {
        const entry = pages[index];
        if (!entry) return undefined;
        const size = await opened.pageSize(entry.source);
        const sideways = entry.rotation === 90 || entry.rotation === 270;
        return sideways ? { width: size.height, height: size.width } : size;
      },
      render: (index, scale, signal) => opened.renderPage(pages[index].source, {
        scale, maxSide: 4000, maxPixels: 16_000_000, signal, rotationDelta: pages[index].rotation,
      }),
    }, position);
  }
  const resetOrder = root.querySelector<HTMLButtonElement>('[data-reset-order]');

  function isOriginalOrder() {
    return pages.every((page, index) => page.source === index + 1);
  }

  function resetToOriginalOrder() {
    if (job || mode !== 'organize' || isOriginalOrder()) return;
    const current = pages[preview?.index ?? 0];
    pages.sort((first, second) => first.source - second.source);
    afterChange();
    draw();
    if (current) showPdfPreview(pages.indexOf(current));
    // Focus stays on Reset so keyboard users keep their place.
    resetOrder?.focus();
    status.textContent = 'Page order reset to the original sequence.';
  }

  function message(cause: unknown) {
    return cause instanceof ToolError ? cause.message : 'The file could not be processed. Try a smaller file or save a fresh copy.';
  }

  function clearThumbnails() {
    thumbGeneration += 1;
    while (thumbCleanups.length) thumbCleanups.pop()?.();
  }

  function clearDocument() {
    clearThumbnails();
    if (previewDrawer) previewDrawer.hidden = true;
    preview?.set();
    releasePrint?.();
    releasePrint = undefined;
    if (originalUrl) URL.revokeObjectURL(originalUrl);
    originalUrl = undefined;
    original?.removeAttribute('href');
    void pdf?.close().catch(() => {});
    pdf = undefined;
    pages = [];
    if (viewerInfo) viewerInfo.hidden = true;
  }

  function clearResults() {
    exportActions.clear();
    for (const url of urls) URL.revokeObjectURL(url);
    urls.clear();
    downloads.replaceChildren();
    root.querySelector('[data-crop-applied]')?.remove();
    continueNav.replaceChildren();
    continueNav.hidden = true;
    results.hidden = true;
    summary.hidden = true;
    zipRow.hidden = true;
    resetRow.hidden = true;
    resultsReady = false;
    lastArtifacts = [];
    run.removeAttribute('data-converted');
  }

  /**
   * Renders the shared follow-up tool tiles inside `.pdf-result-continue`.
   * Inline SVG glyphs avoid extra network requests during local-only tests.
   * Plain navigation, no file-byte carry-over.
   */
  function renderContinueLinks(headingText: string, targets: readonly ContinueTarget[]) {
    continueNav.replaceChildren();
    const isApp = window.location.pathname.startsWith('/app/') || document.body.classList.contains('app-shell');
    const heading = document.createElement('p');
    heading.className = 'pdf-result-continue-heading';
    heading.textContent = headingText;
    const links = document.createElement('ul');
    links.className = 'pdf-result-continue-list';
    for (const target of targets) {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.className = 'pdf-continue-tile';
      link.href = continueHref(target, isApp);
      link.setAttribute('aria-label', toolText.continueIn(target.label));
      const glyph = document.createElement('span');
      glyph.className = 'pdf-continue-glyph';
      glyph.setAttribute('aria-hidden', 'true');
      glyph.append(createContinueIcon(target.slug));
      const name = document.createElement('span');
      name.className = 'pdf-continue-name';
      name.textContent = target.label;
      const chevron = document.createElement('span');
      chevron.className = 'pdf-continue-chevron';
      chevron.setAttribute('aria-hidden', 'true');
      chevron.textContent = '›';
      link.append(glyph, name, chevron);
      item.append(link);
      links.append(item);
    }
    continueNav.append(heading, links);
    continueNav.hidden = false;
  }

  function showResults(artifacts: readonly ToolResult[]) {
    lastArtifacts = artifacts.map((artifact) => ({ ...artifact }));
    const multi = artifacts.length > 1;
    for (const { blob, filename, note, notice } of artifacts) {
      const url = URL.createObjectURL(blob);
      urls.add(url);
      const link = document.createElement('a');
      link.className = multi ? 'button secondary' : 'button';
      link.href = url;
      link.download = filename;
      link.textContent = 'Download PDF';
      link.setAttribute('aria-label', `Download PDF ${filename}`);
      const label = document.createElement('span');
      label.textContent = `${filename} · ${fileSize(blob.size, locale)}`;
      const row = document.createElement('li');
      const actions = document.createElement('div');
      actions.className = 'pdf-actions';
      actions.append(link);
      link.title = filename;
      if (multi) row.append(label);
      if (note) {
        const noteLine = document.createElement('span');
        noteLine.className = 'pdf-result-note';
        noteLine.textContent = note;
        row.append(noteLine);
      }
      row.append(actions);
      if (notice) {
        const callout = document.createElement('p');
        callout.className = 'pdf-result-notice';
        callout.textContent = notice;
        row.append(callout);
      }
      downloads.append(row);
    }
    const single = artifacts.length === 1 ? artifacts[0] : undefined;
    if (single && (/\.pdf$/i.test(single.filename) || single.blob.type === 'application/pdf')) {
      exportActions.setResult(single.blob, single.filename);
    } else {
      exportActions.clear();
    }
    const total = artifacts.reduce((bytes, item) => bytes + item.blob.size, 0);
    summary.textContent = multi
      ? `${artifacts.length} files · ${fileSize(total, locale)}`
      : fileSize(total, locale);
    summary.hidden = false;
    if (mode === 'scan') {
      renderContinueLinks(
        'Need searchable text or tighter borders? Continue with the finished scan next:',
        scanContinueTargets,
      );
    } else if (mode === 'images') {
      renderContinueLinks(
        'Need to combine or shrink this PDF? Merge, compress, or reorder it next:',
        imagesContinueTargets,
      );
    } else if (mode === 'merge') {
      renderContinueLinks('Need page-level changes? ', [
        { slug: 'organize-pdf', label: 'Reorder pages', category: 'pdf' },
        { slug: 'split-pdf', label: 'Split PDF', category: 'pdf' },
        { slug: 'compress-pdf', label: 'Compress PDF', category: 'pdf' },
      ]);
    } else if (mode === 'organize') {
      renderContinueLinks('Need changes? ', [
        { slug: 'delete-pdf-pages', label: 'Delete pages', category: 'pdf' },
        { slug: 'rotate-pdf-pages', label: 'Rotate pages', category: 'pdf' },
        { slug: 'extract-pdf-pages', label: 'Extract pages', category: 'pdf' },
      ]);
    } else {
      renderContinueLinks(toolText.continueHeading, continueTargetsFor(lastArtifacts));
    }
    if (lastArtifacts.length > 1) {
      zipButton.onclick = () => void (async () => {
        zipButton.disabled = true;
        status.textContent = toolText.preparingZip;
        try {
          const entries = [];
          for (const { blob, filename } of lastArtifacts) {
            entries.push({ filename, data: new Uint8Array(await blob.arrayBuffer()) });
          }
          const archive = createZipArchive(entries);
          const url = URL.createObjectURL(archive);
          urls.add(url);
          const link = document.createElement('a');
          link.href = url;
          link.download = zipFilename(fileStem(files[0]?.name ?? lastArtifacts[0].filename), 'pages');
          document.body.append(link);
          link.click();
          link.remove();
          status.textContent = toolText.zipReady(lastArtifacts.length);
        } catch {
          error.textContent = toolText.zipFailed;
          status.textContent = '';
        } finally {
          zipButton.disabled = false;
        }
      })();
      zipRow.hidden = false;
    } else {
      zipRow.hidden = true;
    }
    resetRow.hidden = false;
    results.hidden = false;
    resultsReady = true;
    run.setAttribute('data-converted', 'true');
    if (isStudio) {
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      results.scrollIntoView?.({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'nearest' });
    }
  }

  function readMargins(): CropMargins {
    const crop: CropMargins = { top: 0, right: 0, bottom: 0, left: 0 };
    for (const input of marginInputs) crop[input.dataset.margin as keyof CropMargins] = input.valueAsNumber;
    return crop;
  }

  function sanitizedMargins(): { margins: CropMargins; ranged: boolean } {
    const raw = readMargins();
    let ranged = true;
    const margins = { ...raw };
    for (const side of cropSides) {
      if (!Number.isFinite(margins[side])) {
        ranged = false;
        margins[side] = 0;
      }
    }
    return { margins, ranged };
  }

  function updateCrop() {
    const { margins, ranged } = sanitizedMargins();
    const overConstrained = margins.top + margins.bottom > 95 || margins.left + margins.right > 95;
    const isCrop = mode === 'crop';
    if (isCrop && cropWarning) {
      if (overConstrained) {
        cropWarning.textContent = 'Keeps less than 5% — reduce a margin.';
        cropWarning.hidden = false;
      } else {
        cropWarning.textContent = '';
        cropWarning.hidden = true;
      }
    }
    const valid = ranged && cropSides.every((side) => margins[side] >= 0 && margins[side] <= 95) && !overConstrained;
    const any = cropSides.some((side) => margins[side] > 0);
    const activeChecked = Boolean(pdf && pages.length && pages[preview?.index ?? 0]?.checked);
    // Unified guide rule on both routes: show only when the viewed page is
    // checked, the margins are valid, and at least one margin is set.
    const showGuide = Boolean(pdf && valid && any && activeChecked);
    if (cropMask) {
      cropMask.hidden = !showGuide;
      if (showGuide) {
        const inset = cropSides.map((side) => `${margins[side]}%`).join(' ');
        cropMask.style.inset = inset;
      }
    }
    if (cropShade) {
      cropShade.hidden = !showGuide;
      if (showGuide) cropShade.style.inset = cropSides.map((side) => `${margins[side]}%`).join(' ');
    }
    if (isCrop && cropGuideHint) {
      if (!pdf || !pages.length) cropGuideHint.textContent = '';
      else if (!activeChecked) cropGuideHint.textContent = 'Check this page to preview its crop guide.';
      else if (!valid) cropGuideHint.textContent = 'Enter margins from 0 to 95%. Leave at least 5% of the width and height.';
      else if (!any) cropGuideHint.textContent = 'Enter a margin above 0% to preview.';
      else cropGuideHint.textContent = '';
    }
    if (isCrop && cropKept) {
      cropKept.textContent = valid && any
        ? `Kept area: ${Math.round((100 - margins.left - margins.right) * 10) / 10}% wide × ${Math.round((100 - margins.top - margins.bottom) * 10) / 10}% high.`
        : '';
    }
    if (isCrop && cropSummary) {
      if (!pdf || !pages.length) cropSummary.textContent = '';
      else {
        const count = pages.filter((page) => page.checked).length;
        cropSummary.textContent = `Will crop ${count} of ${pages.length} page${pages.length === 1 ? '' : 's'} by ${margins.top}% top, ${margins.right}% right, ${margins.bottom}% bottom, ${margins.left}% left.`;
      }
    }
  }

  function updateCurrentPage(index: number, revealRow = true) {
    const rows = Array.from(list?.children ?? []);
    for (const [position, row] of rows.entries()) {
      row.toggleAttribute('data-current', position === index);
      const previewButton = row.querySelector('[data-preview-page]');
      if (previewButton) {
        if (position === index) previewButton.setAttribute('aria-current', 'true');
        else previewButton.removeAttribute('aria-current');
      }
    }
    // Keep the list tracking the canvas without moving focus. Only explicit
    // navigation (clicking a page, Preview page N, zoom) reveals the row:
    // doing it while the reader scrolls the document would scroll the window
    // back and fight them.
    const activeRow = rows[index] as HTMLElement | undefined;
    if (revealRow) activeRow?.scrollIntoView?.({ block: 'nearest' });
    if (viewer && viewerInfo && pdf && files[0]) {
      viewerInfo.hidden = false;
      if (viewerFileEl) viewerFileEl.textContent = files[0].name;
      if (viewerPagesEl) viewerPagesEl.textContent = `${index + 1} / ${pdf.pageCount}`;
      if (viewerSizeEl) viewerSizeEl.textContent = fileSize(files[0].size, locale);
      const activePdf = pdf;
      const pageNum = pages[index]?.source ?? index + 1;
      void activePdf.pageSize(pageNum).then((size) => {
        if (pdf !== activePdf || !viewerDimsEl) return;
        viewerDimsEl.textContent = `${Math.round(size.width)} × ${Math.round(size.height)} pt`;
      }).catch(() => {});
    }
    updateCrop();
  }

  function updateSettings(announce = false) {
    if (!selectable) return;
    const count = pages.filter((page) => page.checked).length;
    selectAll!.disabled = count === pages.length;
    selectNone!.disabled = !count;
    for (const rotate of rotateButtons) rotate.disabled = !count;
    // Scope radios are user-controlled only: never rewrite the choice when the
    // selection changes. Single-page PDFs disable the scope choice entirely.
    if (cropRadios.length) {
      const single = pages.length <= 1;
      for (const radio of cropRadios) radio.disabled = single || !pages.length;
    }
    if (announce) status.textContent = `${count} of ${pages.length} pages selected.`;
    updateCrop();
  }

  function afterChange() {
    clearResults();
    error.textContent = '';
  }

  function setChecked(checked: boolean) {
    for (const page of pages) page.checked = checked;
    list!.querySelectorAll<HTMLInputElement>('input[type=checkbox]').forEach((input) => { input.checked = checked; });
    afterChange();
    updateSettings(true);
    if (checked && selectAll?.disabled) selectNone?.focus();
    else if (!checked && selectNone?.disabled) selectAll?.focus();
  }

  function move(from: number, target: number, step?: number) {
    if (job || from === target || target < 0 || target >= (merge ? files.length : pages.length)) return;
    const current = pages[preview?.index ?? 0];
    const label = merge ? files[from].name : images ? files[pages[from].source - 1].name : `Page ${pages[from].source}`;
    if (merge) swapInto(files, from, target);
    else swapInto(pages, from, target);
    afterChange();
    draw();
    if (current) {
      if (images) showImagePreview(pages.indexOf(current));
      else showPdfPreview(pages.indexOf(current));
    }
    if (step && list) {
      const row = list.children[target];
      const preferred = row.querySelector<HTMLButtonElement>(step < 0 ? '[data-move-up]' : '[data-move-down]')!;
      const other = row.querySelector<HTMLButtonElement>(step < 0 ? '[data-move-down]' : '[data-move-up]')!;
      (preferred.disabled ? other : preferred).focus();
    }
    status.textContent = `${label} moved to position ${target + 1}.`;
  }

  function appendMoveActions(actions: HTMLElement, row: HTMLElement, label: string, index: number, count: number) {
    for (const [step, direction] of [[-1, 'up'], [1, 'down']] as const) {
      const target = index + step;
      const control = button(`Move ${direction}`, `Move ${label} ${direction}`, () => move(index, target, step));
      control.toggleAttribute(`data-move-${direction}`, true);
      control.disabled = target < 0 || target >= count;
      actions.append(control);
    }

    row.draggable = true;
    row.addEventListener('dragstart', (event) => {
      if (job || !event.dataTransfer) return;
      dragFrom = index;
      event.dataTransfer.setData('text/plain', String(index));
      event.dataTransfer.effectAllowed = 'move';
    });
    row.addEventListener('dragover', (event) => {
      if (dragFrom === undefined || dragFrom === index) return;
      event.preventDefault();
      row.dataset.dragTarget = '';
    });
    row.addEventListener('dragleave', () => delete row.dataset.dragTarget);
    row.addEventListener('dragend', () => {
      dragFrom = undefined;
      list?.querySelectorAll('[data-drag-target]').forEach(item => item.removeAttribute('data-drag-target'));
    });
    row.addEventListener('drop', (event) => {
      if (dragFrom === undefined) return;
      event.preventDefault();
      const from = dragFrom;
      dragFrom = undefined;
      delete row.dataset.dragTarget;
      move(from, index);
    });
  }

  function removeMergeFile(index: number) {
    const [file] = files.splice(index, 1);
    mergePages.delete(file);
    afterChange();
    draw();
    if (files.length) list?.children[Math.min(index, files.length - 1)].querySelector<HTMLButtonElement>('[data-remove-file]')?.focus();
    else choose.focus();
    status.textContent = `${file.name} removed. ${mergeStatus()}`;
  }

  function mergeStatus() {
    if (files.length < 2) return 'Choose at least two PDFs to merge.';
    const bytes = files.reduce((size, file) => size + file.size, 0);
    const known = files.map((file) => mergePages.get(file));
    const filesLabel = `${files.length} ${files.length === 1 ? 'file' : 'files'}`;
    const sizeLabel = `${fileSize(bytes, locale)} of 50 MB`;
    if (known.some((count) => count === undefined)) return `${filesLabel} · Counting pages… · ${sizeLabel}`;
    const total = (known as number[]).reduce((sum, count) => sum + count, 0);
    const pagesLabel = `${total} of ${pdfLimits.pages} pages`;
    return `${filesLabel} · ${pagesLabel} · ${sizeLabel}`;
  }

  function renderMergeStatus() {
    lastTotals = mergeStatus();
    status.textContent = lastTotals;
  }

  // Open one new merge file to learn its page count for the pre-merge totals.
  // Failures resolve to `undefined` ("? pages") and keep merge-time errors
  // authoritative. Refreshes row captions in place so focus never moves.
  async function countMergePages(file: File) {
    if (!merge || mergePages.has(file) || mergeCounting.has(file)) return;
    mergeCounting.add(file);
    try {
      const { openLocalPdf } = await import('./local-pdf');
      const doc = await openLocalPdf(file, { maxPages: pdfLimits.pages });
      const count = doc.pageCount;
      await doc.close().catch(() => {});
      if (!files.includes(file)) return;
      mergePages.set(file, count);
      const cached = mergeThumbs.get(file);
      if (cached && cached.pageCount !== count) mergeThumbs.set(file, { ...cached, pageCount: count });
    } catch {
      if (!files.includes(file)) return;
      mergePages.set(file, undefined);
    } finally {
      mergeCounting.delete(file);
    }
    if (!merge || !list) return;
    refreshMergeRows();
  }

  function refreshMergeRows() {
    if (!merge || !list) return;
    for (const [index, current] of files.entries()) {
      const caption = list.children[index]?.querySelector('[data-merge-caption]');
      if (caption) caption.textContent = mergeCaption(index, current);
    }
    // Do not clobber a fresher announcement (for example a move or removal);
    // only refresh the totals line itself or the counting placeholder.
    if (!status.textContent || status.textContent === lastTotals || /Counting pages/.test(status.textContent)) {
      renderMergeStatus();
    }
  }

  function mergeCaption(index: number, file: File) {
    const count = mergePages.get(file);
    const pagesLabel = count === undefined ? '? pages' : `${count} ${count === 1 ? 'page' : 'pages'}`;
    return `${index + 1}. ${file.name} · ${fileSize(file.size, locale)} · ${pagesLabel}`;
  }

  function appendThumb(row: HTMLElement, entry: File | PageEdit, index: number, generation: number) {
    const label = entry instanceof File ? entry.name : `page ${entry.source}`;
    const slot = isStudio ? document.createElement('button') : document.createElement('div');
    if (slot instanceof HTMLButtonElement) {
      slot.type = 'button';
      slot.className = 'pdf-thumb-button';
      slot.dataset.previewPage = '';
      slot.setAttribute('aria-label', `Preview ${label}`);
      slot.addEventListener('click', () => preview?.go(index));
    } else {
      slot.className = 'pdf-card-thumb';
      slot.setAttribute('aria-hidden', 'true');
    }
    if (entry instanceof File) {
      slot.textContent = 'PDF';
      row.prepend(slot);
      const cached = mergeThumbs.get(entry);
      if (cached) {
        const img = document.createElement('img');
        img.src = cached.url;
        img.alt = '';
        slot.replaceChildren(img);
        return;
      }
      void (async () => {
        try {
          const { openLocalPdf } = await import('./local-pdf');
          const doc = await openLocalPdf(entry, { maxPages: pdfLimits.pages });
          try {
            if (generation !== thumbGeneration) return;
            const rendered = await doc.renderPage(1, { scale: 0.4, maxSide: 220, maxPixels: 250_000 });
            try {
              if (generation !== thumbGeneration) return;
              const url = rendered.canvas.toDataURL('image/png');
              mergeThumbs.set(entry, { url, pageCount: doc.pageCount });
              // Feed the pre-merge totals from whichever opener finishes first.
              if (!mergePages.has(entry)) {
                mergePages.set(entry, doc.pageCount);
                refreshMergeRows();
              }
              const img = document.createElement('img');
              img.src = url;
              img.alt = '';
              slot.replaceChildren(img);
            } finally {
              rendered.release();
            }
          } finally {
            await doc.close().catch(() => {});
          }
        } catch {
          // Leave text fallback if thumbnail render fails.
        }
      })();
      return;
    }

    if (images) {
      const file = files[entry.source - 1];
      if (/\.hei[cf]$/i.test(file.name) || /^image\/hei[cf]$/i.test(file.type) || /\.ti?ff?$/i.test(file.name) || file.type === 'image/tiff') {
        slot.textContent = file.name;
        slot.setAttribute('aria-label', `${file.name}, preview not available in this browser`);
        row.prepend(slot);
        return;
      }
      const img = document.createElement('img');
      const url = URL.createObjectURL(files[entry.source - 1]);
      thumbCleanups.push(() => URL.revokeObjectURL(url));
      img.src = url;
      img.alt = '';
      if (entry.rotation) img.style.transform = `rotate(${entry.rotation}deg)`;
      slot.append(img);
      row.prepend(slot);
      return;
    }

    slot.textContent = `P.${entry.source}`;
    row.prepend(slot);
    if (!pdf) return;
    const currentPdf = pdf;
    const renderThumb = () => {
      void (async () => {
        try {
          const rendered = await currentPdf.renderPage(entry.source, {
            scale: isStudio ? 0.35 : 0.45,
            maxSide: isStudio ? 160 : 220,
            maxPixels: 250_000,
            rotationDelta: entry.rotation,
          });
          if (generation !== thumbGeneration) {
            rendered.release();
            return;
          }
          thumbCleanups.push(rendered.release);
          slot.replaceChildren(rendered.canvas);
        } catch {
          // Leave page badge fallback if thumbnail render fails.
        }
      })();
    };
    // Long documents render offscreen thumbnails only when scrolled into view.
    if (pages.length > 20 && typeof IntersectionObserver !== 'undefined') {
      const observer = new IntersectionObserver((seen, watched) => {
        if (seen.some((candidate) => candidate.isIntersecting)) {
          watched.disconnect();
          renderThumb();
        }
      });
      observer.observe(row);
      thumbCleanups.push(() => observer.disconnect());
      return;
    }
    renderThumb();
  }

  function draw() {
    clearThumbnails();
    const generation = thumbGeneration;
    // Drop page-count entries for files that are no longer queued.
    for (const file of mergePages.keys()) if (!files.includes(file)) mergePages.delete(file);
    const hasFiles = merge || images ? files.length > 0 : Boolean(pdf || files.length);
    controls.hidden = merge || images ? !files.length : !pdf;
    clear.hidden = !files.length;
    run.disabled = merge ? files.length < 2 : images ? !files.length : !pdf;
    if (resetOrder) resetOrder.disabled = job !== undefined || mode !== 'organize' || !pages.length || isOriginalOrder();
    if (controls.hidden && error.parentElement !== feedback) feedback.append(status, error);
    if (!controls.hidden && error.parentElement !== feedbackHome) results.before(status, error);
    if (hasFiles || document.body.classList.contains('tool-workspace-active')) {
      document.body.classList.add('tool-workspace-active');
      document.body.classList.toggle('app-empty', !hasFiles);
    }
    if (!list) return;
    const entries = merge ? files : pages;
    const rows = entries.map((entry, index) => {
      const row = document.createElement('li');
      const actions = document.createElement('div');
      actions.className = 'pdf-actions';
      if (entry instanceof File) {
        const caption = document.createElement('span');
        caption.dataset.mergeCaption = '';
        caption.textContent = mergeCaption(index, entry);
        const grip = document.createElement('span');
        grip.dataset.grip = '';
        grip.setAttribute('aria-hidden', 'true');
        grip.textContent = '⠿';
        row.prepend(grip);
        row.append(caption);
        appendMoveActions(actions, row, entry.name, index, entries.length);
        const remove = button('Remove', `Remove ${entry.name}`, () => removeMergeFile(index));
        remove.dataset.removeFile = '';
        actions.append(remove);
      } else {
        const name = images ? files[entry.source - 1].name : `page ${entry.source}`;
        const caption = document.createElement(selectable ? 'label' : 'span');
        const order = entry.source === index + 1 ? '' : `Position ${index + 1} · `;
        const rotation = entry.rotation ? ` · +${entry.rotation}°` : '';
        if (caption instanceof HTMLLabelElement) {
          const input = document.createElement('input');
          input.type = 'checkbox';
          input.checked = entry.checked;
          input.setAttribute('aria-label', `Select ${name}`);
          input.addEventListener('change', () => {
            entry.checked = input.checked;
            afterChange();
            updateSettings(true);
          });
          caption.className = 'pdf-checkbox';
          caption.append(input);
        }
        caption.append(images ? `${index + 1}. ${name}${rotation}` : `${order}Page ${entry.source}${rotation}`);
        row.append(caption);
        if (reorder) {
          const grip = document.createElement('span');
          grip.dataset.grip = '';
          grip.setAttribute('aria-hidden', 'true');
          grip.textContent = '⠿';
          row.prepend(grip);
        }
        if (images) {
          const file = files[entry.source - 1];
          if (scaleBadges.get(file)) {
            const badge = document.createElement('span');
            badge.className = 'pdf-scale-badge';
            badge.textContent = 'Scaled for PDF';
            badge.title = 'Large photos are reduced to 2,400 px / 5 MP per page at high quality.';
            row.append(badge);
          } else {
            void probeDimensions(file).then((size) => {
              if (!size || generation !== thumbGeneration) return;
              if (Math.max(size.width, size.height) > 2400 || size.width * size.height > 5_000_000) {
                scaleBadges.set(file, true);
                const badge = document.createElement('span');
                badge.className = 'pdf-scale-badge';
                badge.textContent = 'Scaled for PDF';
                badge.title = 'Large photos are reduced to 2,400 px / 5 MP per page at high quality.';
                row.append(badge);
              }
            });
          }
          const still = !isDirectImage(file) && (extendedName.test(file.name) || extendedType.has(file.type));
          if (still) {
            const note = document.createElement('span');
            note.className = 'pdf-hint';
            note.textContent = stillNote;
            row.append(note);
          }
        }
        if (!isStudio) {
          const open = button('Preview', `Preview ${name}`, () => {
            if (previewDrawer) previewDrawer.hidden = false;
            preview?.go(index);
          });
          open.dataset.previewPage = '';
          actions.append(open);
        }
        if (reorder) appendMoveActions(actions, row, name, index, entries.length);
        if (images) {
          const rotateImage = button('Rotate right', `Rotate ${name} right`, () => {
            entry.rotation = normalizeRotation(entry.rotation + 90);
            afterChange();
            draw();
            showImagePreview(index);
            list?.children[index].querySelector<HTMLButtonElement>('[data-image-rotate]')?.focus();
          });
          rotateImage.dataset.imageRotate = '';
          actions.append(rotateImage, button('Remove', `Remove ${name}`, () => removeImage(entry)));
        }
      }
      if (actions.childElementCount > 0) row.append(actions);
      appendThumb(row, entry, index, generation);
      return row;
    });
    if ((merge || images) && hasFiles) {
      const addItem = document.createElement('li');
      addItem.className = 'pdf-add-card-item';
      const addButton = document.createElement('button');
      addButton.type = 'button';
      addButton.className = 'pdf-add-card';
      addButton.textContent = merge ? '+ Add PDFs' : '+ Add images';
      addButton.addEventListener('click', () => { if (!job) picker.click(); });
      addItem.append(addButton);
      rows.push(addItem);
    }
    list.replaceChildren(...rows);
    if (preview) updateCurrentPage(preview.index);
    updateSettings();
  }

  function setBusy(busy: boolean) {
    controls.disabled = choose.disabled = clear.disabled = busy;
    if (reupload) reupload.disabled = busy;
    for (const button of useCameras) button.disabled = busy;
    controls.setAttribute('aria-busy', String(busy));
  }

  function showImagePreview(index: number) {
    preview!.set(pages.length ? {
      length: pages.length,
      label: (position) => files[pages[position].source - 1].name,
      size: async (position) => {
        const entry = pages[position];
        if (!entry) return undefined;
        const dims = await probeDimensions(files[entry.source - 1]);
        if (!dims) return undefined;
        const sideways = entry.rotation === 90 || entry.rotation === 270;
        return sideways ? { width: dims.height, height: dims.width } : dims;
      },
      render: async (position, scale, signal) => {
        const { renderImage } = await import('./image-pdf');
        signal.throwIfAborted();
        const { source, rotation } = pages[position];
        const file = files[source - 1];
        if (isDirectImage(file)) {
          return renderImage(file, rotation, Math.min(4000, 480 * scale), 16_000_000, signal);
        }
        const bitmap = await createImageBitmap(file).catch(() => {
          throw new ToolError('This preview is not available in your browser. The exported PDF will still include this photo.');
        });
        signal.throwIfAborted();
        const canvas = document.createElement('canvas');
        try {
          const cap = Math.min(4000, 480 * scale);
          const pixels = 16_000_000;
          const fit = Math.min(1, cap / Math.max(bitmap.width, bitmap.height), Math.sqrt(pixels / (bitmap.width * bitmap.height)));
          const w = Math.max(1, Math.round(bitmap.width * fit));
          const h = Math.max(1, Math.round(bitmap.height * fit));
          const sideways = rotation === 90 || rotation === 270;
          canvas.width = sideways ? h : w;
          canvas.height = sideways ? w : h;
          const context = canvas.getContext('2d', { alpha: false });
          if (!context) throw new ToolError('Your browser could not open a canvas. Try a smaller image.');
          context.fillStyle = '#fff';
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.translate(canvas.width / 2, canvas.height / 2);
          context.rotate(rotation * Math.PI / 180);
          context.drawImage(bitmap, -w / 2, -h / 2, w, h);
          return { canvas, release: () => { canvas.width = canvas.height = 0; canvas.remove(); } };
        } finally {
          bitmap.close();
        }
      },
    } : undefined, index);
  }

  function removeImage(entry: PageEdit) {
    const name = files[entry.source - 1].name;
    const index = pages.indexOf(entry);
    const displayed = pages[preview!.index];
    pages.splice(index, 1);
    files.splice(entry.source - 1, 1);
    for (const page of pages) if (page.source > entry.source) page.source -= 1;
    const retained = pages.indexOf(displayed);
    afterChange();
    draw();
    showImagePreview(retained < 0 ? Math.max(0, Math.min(index, pages.length - 1)) : retained);
    if (pages.length) list?.children[Math.min(index, pages.length - 1)].querySelector<HTMLButtonElement>('[data-preview-page]')?.focus();
    else choose.focus();
    status.textContent = `${name} removed. ${imageTotals()}`;
  }

  const extendedName = /\.(png|jpe?g|bmp|gif|webp|hei[cf]|ti?ff?)$/i;
  const extendedType = new Set(['image/png', 'image/jpeg', 'image/bmp', 'image/x-bmp', 'image/gif', 'image/webp', 'image/heic', 'image/heif', 'image/tiff']);
  const stillNote = 'Use still photos; animated images export their opening frame.';

  function isDirectImage(file: File) {
    return /\.(png|jpe?g)$/i.test(file.name) || ['image/png', 'image/jpeg'].includes(file.type);
  }

  function isAcceptedImage(file: File) {
    if (isDirectImage(file)) return true;
    if (mode !== 'images') return false;
    return extendedName.test(file.name) || extendedType.has(file.type);
  }

  const scaleBadges = new WeakMap<File, boolean>();
  const probeCache = new WeakMap<File, Promise<{ width: number; height: number } | undefined>>();
  const jpegCache = new WeakMap<File, Promise<{ file: File; note?: string }>>();

  /** Convert a still image to JPEG once, shared by the size probe and the export. */
  function stillToJpeg(file: File, signal: AbortSignal) {
    const cached = jpegCache.get(file);
    if (cached) return cached;
    const task = (async () => {
      const { imageProcessor } = await import('../image/process-image');
      const { imageMessages } = await import('../image/image-tool');
      const from = formatFor(file);
      if (!from) throw new ToolError(`${file.name} must be a nonempty still image (JPEG, PNG, BMP, GIF, WebP, HEIC, or TIFF) no larger than 10 MB.`);
      const convert = imageProcessor({ from, to: 'jpg' });
      const release: Array<() => void> = [];
      try {
        const [converted] = await convert({
          files: { image: [file] }, fields: {}, messages: imageMessages, signal,
          onDispose: (releaseFn) => { release.push(releaseFn); },
        });
        return {
          file: new File([converted.blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' }),
          note: converted.note ? `${file.name}: ${converted.note}` : undefined,
        };
      } finally {
        for (const dispose of release) {
          try { dispose(); } catch { /* ignore cleanup failures */ }
        }
      }
    })();
    jpegCache.set(file, task);
    task.catch(() => jpegCache.delete(file));
    return task;
  }

  function probeDimensions(file: File) {
    const cached = probeCache.get(file);
    if (cached) return cached;
    const task = (async () => {
      const probe = async (blob: Blob) => {
        const bitmap = await createImageBitmap(blob);
        const size = { width: bitmap.width, height: bitmap.height };
        bitmap.close();
        return size;
      };
      try {
        return await probe(file);
      } catch {
        // HEIC and TIFF do not decode in every browser; measure the JPEG the export uses.
        if (isDirectImage(file) || !(extendedName.test(file.name) || extendedType.has(file.type))) return undefined;
        try {
          const { file: jpeg } = await stillToJpeg(file, new AbortController().signal);
          return await probe(jpeg);
        } catch {
          return undefined;
        }
      }
    })();
    probeCache.set(file, task);
    return task;
  }

  function imageTotals() {
    const total = files.reduce((sum, file) => sum + file.size, 0);
    return `${files.length} ${files.length === 1 ? 'image' : 'images'} selected · ${fileSize(total, locale)} of 50 MB.`;
  }

  function addImages(selected: File[]) {
    const combined = [...files, ...selected];
    if (combined.length > pdfLimits.imageFiles || combined.reduce((size, file) => size + file.size, 0) > pdfLimits.totalBytes) {
      error.textContent = 'Choose up to 30 images and keep their combined size within 50 MB.';
      return;
    }
    const invalid = selected.find((file) => !file.size || file.size > pdfLimits.imageBytes || !isAcceptedImage(file));
    if (invalid) {
      error.textContent = mode === 'images'
        ? `${invalid.name} must be a nonempty still image (JPEG, PNG, BMP, GIF, WebP, HEIC, or TIFF) no larger than 10 MB.`
        : `${invalid.name} must be a nonempty JPEG or PNG no larger than 10 MB. Export HEIC photos as JPEG first.`;
      return;
    }
    const offset = files.length;
    files = combined;
    pages.push(...selected.map((_, index) => ({ source: offset + index + 1, checked: false, rotation: 0 })));
    afterChange();
    draw();
    if (!directApp && previewDrawer) previewDrawer.hidden = false;
    showImagePreview(preview!.index);
    status.textContent = imageTotals();
  }

  async function chooseFiles(selected: File[]) {
    if (job || !selected.length) return;
    error.textContent = '';
    if (images) {
      addImages(selected);
      return;
    }
    if (!merge && selected.length > 1) {
      error.textContent = 'Choose one PDF.';
      return;
    }
    const combined = merge ? [...files, ...selected] : selected;
    if (combined.length > pdfLimits.mergeFiles || combined.reduce((size, file) => size + file.size, 0) > pdfLimits.totalBytes) {
      error.textContent = 'Choose up to 12 PDFs and keep their combined size within 50 MB.';
      return;
    }
    const invalid = selected.find((file) => !file.size || file.size > pdfLimits.fileBytes || (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf'));
    if (invalid) {
      error.textContent = `${invalid.name} must be a nonempty PDF no larger than 20 MB.`;
      return;
    }
    files = combined;
    clearResults();
    if (merge) {
      draw();
      renderMergeStatus();
      for (const file of files) void countMergePages(file);
      return;
    }
    clearDocument();
    const current = new AbortController();
    job = current;
    setBusy(true);
    status.textContent = 'Opening PDF…';
    draw();
    try {
      const { openLocalPdf } = await import('./local-pdf');
      const opened = await openLocalPdf(files[0], { signal: current.signal });
      pdf = opened;
      pages = Array.from({ length: opened.pageCount }, (_, index) => ({
        source: index + 1,
        checked: directApp && mode === 'crop',
        rotation: 0,
      }));
      // One-time display sync on open only: reflect the initial selection in
      // the scope radios without ever rewriting the selection afterwards.
      if (cropRadios.length) {
        const allChecked = pages.length > 0 && pages.every((page) => page.checked);
        for (const radio of cropRadios) radio.checked = radio.value === 'all' ? allChecked : !allChecked;
      }
      draw();
      if (original) {
        originalUrl = URL.createObjectURL(files[0]);
        original.href = originalUrl;
        original.download = files[0].name;
      }
      showPdfPreview(0);
      status.textContent = `${files[0].name} · ${opened.pageCount} ${opened.pageCount === 1 ? 'page' : 'pages'}`;
      // Small documents reveal their pages immediately; larger ones stay
      // collapsed behind Preview so the list remains the entry point.
      if (previewDrawer && opened.pageCount <= 10 && (!directApp || mode === 'organize')) previewDrawer.hidden = false;
    } catch (cause) {
      if (!current.signal.aborted) {
        const text = message(cause);
        // Organize names the locked-file case directly: PDF.js reports it as a
        // password rejection while opening, before any page list exists.
        files = [];
        draw();
        error.textContent = mode === 'organize' && /encrypted/i.test(text)
          ? 'This PDF is password-protected. Unlock it first, then try again.'
          : text;
      }
      status.textContent = '';
    } finally {
      job = undefined;
      setBusy(false);
    }
  }

  reupload?.addEventListener('click', () => {
    if (!job) picker.click();
  });
  resetOrder?.addEventListener('click', resetToOriginalOrder);
  function resetOutputMode() {
    const combined = root.querySelector<HTMLInputElement>('[data-output-mode] input[value="combined"]');
    if (!combined) return;
    combined.checked = true;
    separateOutput = false;
  }
  document.querySelector<HTMLButtonElement>('[data-app-reset]')?.addEventListener('click', () => {
    if (job) {
      job.abort();
      job = undefined;
      setBusy(false);
    }
    if (paper) paper.value = mode === 'scan' ? 'a4' : 'fit';
    if (orientation) orientation.value = 'portrait';
    if (fitMargin) fitMargin.value = 'none';
    for (const input of marginInputs) input.value = '0';
    resetOutputMode();
    clear.click();
    status.textContent = '';
  });
  choose.addEventListener('click', () => picker.click());
  picker.addEventListener('change', () => {
    void chooseFiles(Array.from(picker.files ?? []));
    picker.value = '';
  });
  for (const button of useCameras) button.addEventListener('click', () => {
    root.dataset.cameraArmed = 'true';
    camera?.click();
  });
  camera?.addEventListener('cancel', () => {
    if (root.dataset.cameraArmed && mode === 'scan' && !files.length) {
      error.textContent = 'No photo was added. If the camera did not open, take a JPEG photo in your camera app and add it with Choose images.';
    }
    delete root.dataset.cameraArmed;
  });
  camera?.addEventListener('change', () => {
    const staged = Array.from(camera.files ?? []);
    camera.value = '';
    if (!staged.length && root.dataset.cameraArmed) {
      delete root.dataset.cameraArmed;
      if (mode === 'scan') {
        error.textContent = 'No photo was added. If the camera did not open, take a JPEG photo in your camera app and add it with Choose images.';
      }
      return;
    }
    delete root.dataset.cameraArmed;
    void chooseFiles(staged);
  });
  paper?.addEventListener('change', afterChange);
  orientation?.addEventListener('change', afterChange);
  fitMargin?.addEventListener('change', afterChange);
  startOver.addEventListener('click', () => {
    if (job) return;
    if (paper) paper.value = mode === 'scan' ? 'a4' : 'fit';
    if (orientation) orientation.value = 'portrait';
    if (fitMargin) fitMargin.value = 'none';
    for (const input of marginInputs) input.value = '0';
    resetOutputMode();
    files = [];
    clearDocument();
    clearResults();
    draw();
    error.textContent = '';
    status.textContent = toolText.startOverDone;
    choose.focus();
  });
  clear.addEventListener('click', () => {
    files = [];
    clearDocument();
    clearResults();
    draw();
    error.textContent = '';
    status.textContent = 'Selection cleared.';
    choose.focus();
  });
  root.querySelector<HTMLButtonElement>('[data-clear-all]')?.addEventListener('click', () => {
    if (job) return;
    clear.click();
  });
  drop.addEventListener('dragover', (event) => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    if (!job) drop.dataset.over = '';
  });
  drop.addEventListener('dragleave', () => delete drop.dataset.over);
  drop.addEventListener('drop', (event) => {
    event.preventDefault();
    delete drop.dataset.over;
    void chooseFiles(Array.from(event.dataTransfer?.files ?? []));
  });
  selectAll?.addEventListener('click', () => setChecked(true));
  selectNone?.addEventListener('click', () => setChecked(false));
  for (const rotate of rotateButtons) rotate.addEventListener('click', () => {
    for (const page of pages) if (page.checked) page.rotation = normalizeRotation(page.rotation + Number(rotate.dataset.rotate));
    afterChange();
    draw();
    showPdfPreview(preview?.index ?? 0);
    status.textContent = 'Rotation updated. Save rotations to download the PDF.';
  });
  for (const input of marginInputs) input.addEventListener('input', () => {
    afterChange();
    updateCrop();
  });
  if (cropMask && sheet) {
    attachCropHandles({
      sheet,
      mask: cropMask,
      marginInputs,
      onChange: () => {
        afterChange();
        updateCrop();
      },
      onBeforeDrag: () => {
        if (pages.length && pages.every((page) => !page.checked) && preview) {
          pages[preview.index].checked = true;
          draw();
        }
      },
    });
  }
  for (const radio of cropRadios) {
    radio.addEventListener('change', () => {
      if (!radio.checked || !pages.length) return;
      if (radio.value === 'all') {
        setChecked(true);
      } else {
        // Never narrow the selection silently: choosing "Selected page(s)"
        // keeps every checked page and moves focus to the page list so the
        // user can narrow explicitly by unchecking.
        afterChange();
        if (pages.every((page) => page.checked)) {
          status.textContent = `All ${pages.length} pages still selected — uncheck pages to narrow.`;
        } else {
          const count = pages.filter((page) => page.checked).length;
          status.textContent = `${count} of ${pages.length} pages selected.`;
        }
        updateCrop();
        list?.querySelector<HTMLInputElement>('input[type=checkbox]')?.focus();
      }
    });
  }
  cropReset?.addEventListener('click', () => {
    for (const input of marginInputs) input.value = '0';
    afterChange();
    updateCrop();
  });
  closePreview?.addEventListener('click', () => {
    if (previewDrawer) previewDrawer.hidden = true;
  });

  function formatFor(file: File) {
    const name = file.name.toLowerCase();
    const type = file.type.toLowerCase();
    if (/\.(bmp)$/i.test(name) || type === 'image/bmp' || type === 'image/x-bmp') return 'bmp' as const;
    if (/\.gif$/i.test(name) || type === 'image/gif') return 'gif' as const;
    if (/\.webp$/i.test(name) || type === 'image/webp') return 'webp' as const;
    if (/\.hei[cf]$/i.test(name) || type === 'image/heic' || type === 'image/heif') return 'heic' as const;
    if (/\.ti?ff?$/i.test(name) || type === 'image/tiff') return 'tiff' as const;
    return undefined;
  }

  async function prepareImages(staged: readonly File[], signal: AbortSignal, progress: (page: number) => void) {
    const prepared: File[] = [];
    const notes: string[] = [];
    for (const [index, file] of staged.entries()) {
      signal.throwIfAborted();
      if (isDirectImage(file)) {
        prepared.push(file);
        continue;
      }
      progress(index + 1);
      try {
        const converted = await stillToJpeg(file, signal);
        if (converted.note) notes.push(converted.note);
        prepared.push(converted.file);
      } catch (cause) {
        if (signal.aborted) throw signal.reason;
        throw cause instanceof ToolError ? cause : new ToolError(`${file.name} could not be read as a still image. Convert it to JPEG first.`);
      }
    }
    return { prepared, notes };
  }

  run.addEventListener('click', async () => {
    if (job) return;
    if (resultsReady && downloads.childElementCount > 0) {
      status.textContent = toolText.resultsCurrent;
      return;
    }
    const current = new AbortController();
    job = current;
    setBusy(true);
    afterChange();
    status.textContent = 'Processing…';
    try {
      if (viewer && pdf) {
        releasePrint?.();
        const { printPdf } = await import('./print-pdf');
        releasePrint = await printPdf(pdf, current.signal, (text) => { status.textContent = text; });
        status.textContent = 'Print dialog requested. Use your browser’s print options to continue.';
        return;
      }
      let artifacts: readonly ToolResult[];
      if (mode === 'images' || mode === 'scan') {
        const { imagesToPdf } = await import('./image-pdf');
        const { prepared, notes } = await prepareImages(
          pages.map(({ source }) => files[source - 1]),
          current.signal,
          (page) => { status.textContent = `Preparing image ${page} of ${pages.length}…`; },
        );
        current.signal.throwIfAborted();
        artifacts = await imagesToPdf(
          prepared, pages.map(({ rotation }) => rotation),
          paper!.value as Paper, mode === 'scan', current.signal,
          (page) => { status.textContent = `Adding image ${page} of ${pages.length}…`; },
          {
            fitMargin: (fitMargin?.value as FitMargin | undefined) ?? 'none',
            orientation: (orientation?.value as PageOrientation | undefined) ?? 'portrait',
          },
        );
        if (notes.length) {
          artifacts = artifacts.map((artifact, index) => index === 0
            ? { ...artifact, note: [artifact.note, ...notes].filter(Boolean).join(' ') }
            : artifact);
        }
      } else if (mode === 'merge') {
        const { mergePdfs } = await import('./edit-pdf');
        artifacts = await mergePdfs(files, current.signal);
      } else {
        if (mode === 'view') return;
        const { editPdf } = await import('./edit-pdf');
        const cropSnapshot = mode === 'crop'
          ? { count: pages.filter((entry) => entry.checked).length, margins: readMargins() }
          : undefined;
        artifacts = await editPdf(files[0], mode, pages, readMargins(), current.signal, separateOutput ? 'separate' : 'combined');
        if (cropSnapshot) {
          const applied = document.createElement('p');
          applied.className = 'pdf-hint';
          applied.dataset.cropApplied = '';
          applied.setAttribute('aria-live', 'polite');
          const { count, margins } = cropSnapshot;
          applied.textContent = `Cropped ${count} page${count === 1 ? '' : 's'} by ${margins.top}% top, ${margins.right}% right, ${margins.bottom}% bottom, ${margins.left}% left.`;
          results.append(applied);
        }
      }
      current.signal.throwIfAborted();
      showResults(artifacts);
      status.textContent = '';
    } catch (cause) {
      if (!current.signal.aborted) error.textContent = message(cause);
      status.textContent = '';
    } finally {
      job = undefined;
      setBusy(false);
    }
  });
  window.addEventListener('pagehide', () => {
    job?.abort();
    clearDocument();
    clearResults();
    files = [];
    draw();
  });
  choose.disabled = false;
  for (const button of useCameras) button.disabled = false;
}
