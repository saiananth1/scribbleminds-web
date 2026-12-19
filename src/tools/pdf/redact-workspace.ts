import { redactionLimits } from '../definitions/redact-pdf/definition';
import { ToolError } from '../types';
import type { LocalPdf } from './local-pdf';
import { attachEditorExportActions } from './editor-export-actions';
import { attachPagePreview } from './page-preview';
import type { RedactionRegion } from './raster-pdf';

interface Mark extends RedactionRegion { page: number }
interface Point { x: number; y: number }

function pct(value: number) {
  return `${parseFloat((value * 100).toFixed(1))}%`;
}

function markSummary(mark: Mark) {
  return `left ${pct(mark.left)}, top ${pct(mark.top)}, ${pct(mark.width)} wide, ${pct(mark.height)} tall`;
}

function positionMark(mark: HTMLElement, region: RedactionRegion) {
  mark.style.left = `${region.left * 100}%`;
  mark.style.top = `${region.top * 100}%`;
  mark.style.width = `${region.width * 100}%`;
  mark.style.height = `${region.height * 100}%`;
}

function markElement(region: RedactionRegion) {
  const mark = document.createElement('span');
  mark.className = 'redact-mark';
  positionMark(mark, region);
  return mark;
}

export function attachRedactPdf(root: HTMLElement) {
  const picker = root.querySelector<HTMLInputElement>('[data-picker]')!;
  const choose = root.querySelector<HTMLButtonElement>('[data-choose]')!;
  const drop = root.querySelector<HTMLElement>('[data-drop]')!;
  const workspace = root.querySelector<HTMLElement>('[data-workspace]')!;
  const stage = root.querySelector<HTMLElement>('[data-stage]')!;
  let sheet = root.querySelector<HTMLElement>('[data-sheet]')!;
  let overlay = root.querySelector<HTMLElement>('[data-overlay]')!;
  const draw = root.querySelector<HTMLButtonElement>('[data-draw]')!;
  const pan = root.querySelector<HTMLButtonElement>('[data-pan]');
  const coords = root.querySelector<HTMLFormElement>('[data-coordinate-form]')!;
  const list = root.querySelector<HTMLUListElement>('[data-marks]')!;
  const review = root.querySelector<HTMLElement>('[data-review]')!;
  const reviewSummary = root.querySelector<HTMLElement>('[data-review-summary]')!;
  const reviewList = root.querySelector<HTMLOListElement>('[data-review-list]')!;
  const count = root.querySelector<HTMLElement>('[data-mark-count]')!;
  const add = root.querySelector<HTMLButtonElement>('[data-add]')!;
  const save = root.querySelector<HTMLButtonElement>('[data-save]')!;
  const replace = root.querySelector<HTMLButtonElement>('[data-replace]')!;
  const result = root.querySelector<HTMLElement>('[data-result]')!;
  const download = root.querySelector<HTMLAnchorElement>('[data-download]')!;
  const startOver = root.querySelector<HTMLButtonElement>('[data-start-over]')!;
  const status = root.querySelector<HTMLElement>('[data-status]')!;
  const error = root.querySelector<HTMLElement>('[data-error]')!;
  const pickError = root.querySelector<HTMLElement>('[data-pick-error]')!;
  const isApp = document.body.classList.contains('app-shell');
  let current: { file: File; pdf: LocalPdf } | undefined;
  let session = new AbortController();
  let marks: Mark[] = [];
  let pageTotal = 0;
  let url: string | undefined;
  let busy = false;
  let gesture: { pointer: number; origin: Point; draft: HTMLSpanElement } | undefined;

  const exportActions = attachEditorExportActions({
    container: result,
    anchor: download,
    status,
    error,
    isBusy: () => busy,
    onDelete: () => {
      reset(true);
      choose.focus();
    },
  });

  function paintSheetMarks(targetSheet: HTMLElement, pageIndex: number) {
    const layer = targetSheet.querySelector<HTMLElement>('.redact-overlay');
    if (!layer) return;
    layer.replaceChildren(...marks.filter(({ page }) => page === pageIndex).map(markElement));
  }

  const preview = attachPagePreview(root, {
    isLocked: () => Boolean(gesture || busy),
    onPage: (index, nextSheet) => {
      cancelDraw();
      sheet = nextSheet;
      overlay = nextSheet.querySelector<HTMLElement>('[data-overlay]')!;
      paintSheetMarks(nextSheet, index);
    },
    onPaintSheet: (targetSheet, index) => {
      paintSheetMarks(targetSheet, index);
    },
  });

  function setBusy(value: boolean) {
    busy = value;
    save.disabled = value || !marks.length;
    draw.disabled = replace.disabled = add.disabled = value;
    if (pan) pan.disabled = value;
    for (const button of list.querySelectorAll('button')) button.disabled = value;
    for (const button of reviewList.querySelectorAll('button')) button.disabled = value;
  }

  function clearDownload() {
    if (url) URL.revokeObjectURL(url);
    url = undefined;
    exportActions.clear();
    download.hidden = true;
    startOver.hidden = true;
    download.removeAttribute('href');
  }

  function cancelDraw() {
    if (!gesture) return;
    if (overlay.hasPointerCapture(gesture.pointer)) overlay.releasePointerCapture(gesture.pointer);
    gesture.draft.remove();
    gesture = undefined;
  }

  function updateMarks() {
    for (const s of preview.sheets) {
      paintSheetMarks(s, Number(s.dataset.pageIndex));
    }
    list.replaceChildren(...marks.map((mark, index) => {
      const item = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = `Area ${index + 1} · Page ${mark.page + 1} — ${pct(mark.left)}, ${pct(mark.top)} · ${pct(mark.width)} × ${pct(mark.height)}`;
      const copy = document.createElement('button');
      copy.className = 'button secondary';
      copy.type = 'button';
      copy.textContent = 'Same box on every page';
      copy.setAttribute('aria-label', `Copy area ${index + 1} to every page`);
      copy.addEventListener('click', () => {
        const additions: Mark[] = [];
        for (let target = 0; target < pageTotal; target += 1) {
          if (target !== mark.page) additions.push({ page: target, left: mark.left, top: mark.top, width: mark.width, height: mark.height });
        }
        if (marks.length + additions.length > redactionLimits.regions) {
          error.textContent = `Copying this box to every page would pass the ${redactionLimits.regions}-area limit. No boxes were added.`;
          return;
        }
        marks.push(...additions);
        updateMarks();
        (list.querySelectorAll('button')[index * 2] as HTMLButtonElement | undefined)?.focus();
      });
      const remove = document.createElement('button');
      remove.className = 'button secondary redact-remove-btn';
      remove.type = 'button';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', `Remove area ${index + 1} on page ${mark.page + 1}`);
      remove.addEventListener('click', () => {
        marks.splice(index, 1);
        updateMarks();
        (list.querySelectorAll('button')[index * 2 + 1] as HTMLButtonElement | undefined ?? draw).focus();
      });
      item.append(label, copy, remove);
      return item;
    }));
    count.textContent = `${marks.length} ${marks.length === 1 ? 'area' : 'areas'} marked`;
    reviewList.replaceChildren(...marks.map((mark, index) => {
      const item = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = `Page ${mark.page + 1} — ${markSummary(mark)}`;
      const go = document.createElement('button');
      go.className = 'button secondary';
      go.type = 'button';
      go.textContent = 'Go to';
      go.setAttribute('aria-label', `Go to area ${index + 1} on page ${mark.page + 1}`);
      go.addEventListener('click', () => {
        preview.go(mark.page);
        (reviewList.querySelectorAll('button')[index] as HTMLButtonElement | undefined)?.focus();
      });
      item.append(label, go);
      return item;
    }));
    reviewSummary.textContent = `Review all marks (${marks.length})`;
    review.hidden = marks.length === 0;
    status.textContent = error.textContent = '';
    clearDownload();
    setBusy(busy);
  }

  function addMark(region: RedactionRegion) {
    if (marks.length >= redactionLimits.regions) {
      error.textContent = `Choose up to ${redactionLimits.regions} redaction areas.`;
      return;
    }
    if (!Object.values(region).every(Number.isFinite) ||
      region.left < 0 || region.top < 0 || region.width < 0.001 || region.height < 0.001 ||
      region.left + region.width > 1.000000001 || region.top + region.height > 1.000000001) {
      error.textContent = 'Choose an area inside the page with a width and height of at least 0.1%.';
      return;
    }
    marks.push({ page: preview.index, ...region });
    updateMarks();
  }

  function drawing(enabled: boolean) {
    cancelDraw();
    stage.toggleAttribute('data-drawing', enabled);
    draw.setAttribute('aria-pressed', String(enabled));
    pan?.setAttribute('aria-pressed', String(!enabled));
  }

  function reset(keepWorkspace = isApp) {
    session.abort();
    session = new AbortController();
    drawing(false);
    preview.set();
    if (current) void current.pdf.close().catch(() => {});
    current = undefined;
    marks = [];
    pageTotal = 0;
    updateMarks();
    setBusy(false);
    coords.reset();
    pickError.textContent = '';
    workspace.hidden = true;
    if (keepWorkspace) document.body.classList.add('tool-workspace-active', 'app-empty');
    else document.body.classList.remove('tool-workspace-active');
  }

  async function select(file: File) {
    if (busy) return;
    const message = workspace.hidden ? pickError : error;
    message.textContent = '';
    if (file.size > redactionLimits.bytes) {
      message.textContent = 'Choose a PDF no larger than 10 MB.';
      return;
    }
    session.abort();
    session = new AbortController();
    const { signal } = session;
    const before = current;
    setBusy(true);
    drawing(false);
    try {
      const { openLocalPdf } = await import('./local-pdf');
      const pdf = await openLocalPdf(file, { maxPages: redactionLimits.pages });
      if (signal.aborted) { await pdf.close(); return; }
      if (before) void before.pdf.close().catch(() => {});
      current = { file, pdf };
      marks = [];
      pageTotal = pdf.pageCount;
      coords.reset();
      const filename = workspace.querySelector<HTMLElement>('[data-editor-meta]')!;
      filename.textContent = file.name;
      filename.title = file.name;
      workspace.hidden = false;
      document.body.classList.add('tool-workspace-active');
      document.body.classList.remove('app-empty');
      preview.set({
        length: pdf.pageCount,
        label: (index) => `Page ${index + 1}`,
        size: (index) => pdf.pageSize(index + 1, true),
        render: (index, scale, request) => pdf.renderPage(index + 1, { scale, maxSide: 4_000, maxPixels: 16_000_000, signal: request }),
      });
      updateMarks();
      drawing(true);
      root.querySelector<HTMLElement>('[data-title]')?.focus({ preventScroll: true });
    } catch (cause) {
      if (!signal.aborted) message.textContent = cause instanceof ToolError ? cause.message : 'This PDF could not be opened.';
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }

  function point(event: PointerEvent): Point {
    const bounds = overlay.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width)),
      y: Math.min(1, Math.max(0, (event.clientY - bounds.top) / bounds.height)),
    };
  }

  function regionBetween(start: Point, end: Point): RedactionRegion {
    return { left: Math.min(start.x, end.x), top: Math.min(start.y, end.y),
      width: Math.abs(start.x - end.x), height: Math.abs(start.y - end.y) };
  }

  stage.addEventListener('pointerdown', (event) => {
    if (busy || !event.isPrimary || event.button !== 0 || gesture) return;
    if (!(event.target instanceof Element) || !event.target.closest('.redact-overlay')) return;
    const origin = point(event);
    event.preventDefault();
    overlay.setPointerCapture(event.pointerId);
    const draft = markElement({ left: origin.x, top: origin.y, width: 0, height: 0 });
    draft.classList.add('redact-draft');
    overlay.append(draft);
    gesture = { pointer: event.pointerId, origin, draft };
  });
  stage.addEventListener('pointermove', (event) => {
    if (gesture?.pointer !== event.pointerId) return;
    positionMark(gesture.draft, regionBetween(gesture.origin, point(event)));
  });
  stage.addEventListener('pointerup', (event) => {
    if (gesture?.pointer !== event.pointerId) return;
    const region = regionBetween(gesture.origin, point(event));
    cancelDraw();
    addMark(region);
  });
  stage.addEventListener('pointercancel', cancelDraw);
  stage.addEventListener('lostpointercapture', cancelDraw);
  draw.addEventListener('click', () => drawing(true));
  pan?.addEventListener('click', () => drawing(false));
  coords.addEventListener('submit', (event) => {
    event.preventDefault();
    if (busy || !sheet.querySelector('canvas')) return;
    const values = new FormData(coords);
    const value = (name: string) => Number(values.get(name)) / 100;
    addMark({ left: value('left'), top: value('top'), width: value('width'), height: value('height') });
  });

  save.addEventListener('click', async () => {
    if (!current || !marks.length || busy) return;
    const { signal } = session;
    const { file } = current;
    clearDownload();
    cancelDraw();
    setBusy(true);
    error.textContent = '';
    status.textContent = 'Preparing redacted PDF…';
    let source: LocalPdf | undefined;
    try {
      const [{ PDFDocument }, { openLocalPdf }, { addRasterPage }, { savePdf }, { pdfStem }] = await Promise.all([
        import('pdf-lib'), import('./local-pdf'), import('./raster-pdf'), import('./edit-pdf'), import('./pdf-files'),
      ]);
      source = await openLocalPdf(file, { signal, maxPages: redactionLimits.pages });
      const output = await PDFDocument.create();
      for (let page = 0; page < source.pageCount; page += 1) {
        status.textContent = `Exporting page ${page + 1} of ${source.pageCount}…`;
        await addRasterPage(output, source, page + 1, signal, marks.filter((mark) => mark.page === page));
      }
      const exported = await savePdf(output, `${pdfStem(file.name)}-redacted.pdf`, signal);
      url = URL.createObjectURL(exported.blob);
      download.href = url;
      download.download = exported.filename;
      download.hidden = false;
      startOver.hidden = false;
      const exportedPages = source.pageCount;
      const total = marks.length;
      download.title = exported.filename;
      exportActions.setResult(exported.blob, exported.filename);
      root.querySelector('[data-summary]')!.textContent = `${exportedPages} ${exportedPages === 1 ? 'page' : 'pages'}, ${total} ${total === 1 ? 'area' : 'areas'} blacked out`;
      status.textContent = 'Text can no longer be selected. Check every page before sharing.';
      result.scrollIntoView({ block: 'nearest' });
      download.focus();
    } catch (cause) {
      if (!signal.aborted) {
        error.textContent = cause instanceof ToolError ? cause.message : 'This PDF could not be exported.';
        status.textContent = '';
      }
    } finally {
      if (source) void source.close().catch(() => {});
      if (!signal.aborted) setBusy(false);
    }
  });

  choose.disabled = false;
  choose.addEventListener('click', () => picker.click());
  replace.addEventListener('click', () => picker.click());
  picker.addEventListener('change', () => {
    if (picker.files?.length) void select(picker.files[0]);
    picker.value = '';
  });
  drop.addEventListener('dragover', (event) => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    drop.setAttribute('data-over', '');
  });
  drop.addEventListener('dragleave', () => drop.removeAttribute('data-over'));
  drop.addEventListener('drop', (event) => {
    event.preventDefault();
    drop.removeAttribute('data-over');
    if (event.dataTransfer?.files.length) void select(event.dataTransfer.files[0]);
  });
  startOver.addEventListener('click', () => { reset(true); choose.focus(); });
  document.querySelector('[data-app-reset]')?.addEventListener('click', () => { reset(true); choose.focus(); });
  window.addEventListener('pagehide', () => reset());
}
