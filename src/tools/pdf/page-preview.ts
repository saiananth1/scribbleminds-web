// Continuous multi-page vertical document flow. Only nearby pages keep a bitmap.

export interface PreviewSource {
  length: number;
  label(index: number): string;
  size?: (index: number) => Promise<{ width: number; height: number } | undefined>;
  render(index: number, scale: number, signal: AbortSignal): Promise<{ canvas: HTMLCanvasElement; release(): void }>;
}

export interface PagePreviewOptions {
  /** `reason` is 'scroll' when the reader scrolled the document and 'explicit' for clicks, buttons and zoom. */
  onPage?: (index: number, sheet: HTMLElement, reason: 'explicit' | 'scroll') => void;
  onPaintSheet?: (sheet: HTMLElement, index: number) => void;
  isLocked?: () => boolean;
  scrollSpy?: boolean;
}

export function attachPagePreview(
  root: HTMLElement,
  onPageOrOptions: ((index: number, sheet: HTMLElement) => void) | PagePreviewOptions,
) {
  const options: PagePreviewOptions = typeof onPageOrOptions === 'function'
    ? { onPage: onPageOrOptions }
    : onPageOrOptions;
  const scrollSpy = options.scrollSpy !== false;

  const stage = root.querySelector<HTMLElement>('[data-stage]')!;
  const initialSheet = root.querySelector<HTMLElement>('[data-sheet]')!;
  const template = initialSheet.cloneNode(true) as HTMLElement;
  // Singleton interactive overlays are moved onto the active sheet by callers.
  template.querySelector('[data-resize]')?.remove();
  template.querySelector('.pdf-crop-shade-clip')?.remove();
  template.querySelector('[data-crop-mask]')?.remove();
  const overlayClass = template.querySelector<HTMLElement>('[data-overlay]')?.className.split(/\s+/).find(Boolean);

  const status = root.querySelector<HTMLElement>('[data-preview-status]')!;
  const zoomIn = root.querySelector<HTMLButtonElement>('[data-zoom-in]')!;
  const zoomOut = root.querySelector<HTMLButtonElement>('[data-zoom-out]')!;
  const zoomFit = root.querySelector<HTMLButtonElement>('[data-zoom-fit]');
  const zoomText = root.querySelector<HTMLElement>('[data-zoom]')!;
  const fitViewport = stage.closest('[data-studio-layout="studio"]') !== null;

  let source: PreviewSource | undefined;
  let index = 0;
  let zoom = 100;
  let firstRatio: number | undefined;
  let sheets: HTMLElement[] = [];
  const jobs = new Map<HTMLElement, AbortController>();

  function baseWidth(maxWidth: number) {
    const height = Math.max(240, window.innerHeight - 220);
    return Math.min(720, maxWidth, fitViewport && firstRatio ? Math.max(1, Math.floor(height * firstRatio)) : 720);
  }

  function layout() {
    const maxW = Math.max(180, stage.clientWidth - 40);
    const width = Math.round(baseWidth(maxW) * zoom / 100);
    stage.style.setProperty('--sheet-width', `${width}px`);
    for (const sheet of sheets) sheet.style.width = `${width}px`;
    zoomIn.disabled = zoom >= 500;
    zoomOut.disabled = zoom <= 50;
    zoomText.textContent = `${zoom}%`;
  }

  function unload(sheet: HTMLElement) {
    jobs.get(sheet)?.abort();
    jobs.delete(sheet);
  }

  async function load(sheet: HTMLElement) {
    if (!source || jobs.has(sheet)) return;
    const i = Number(sheet.dataset.pageIndex);
    if (sheets[i] !== sheet) return;
    const currentSource = source;
    const label = currentSource.label(i);
    const job = new AbortController();
    jobs.set(sheet, job);
    if (i === index) {
      status.textContent = `Rendering ${label.startsWith('Page ') ? label.toLowerCase() : label}…`;
    }
    try {
      const rendered = await currentSource.render(i, 3 * zoom / 100, job.signal);
      if (job.signal.aborted || source !== currentSource || sheets[i] !== sheet) {
        rendered.release();
        return;
      }
      const { canvas } = rendered;
      job.signal.addEventListener('abort', () => {
        canvas.remove();
        rendered.release();
      }, { once: true });
      if (canvas.width && canvas.height) {
        if (i === 0 && !firstRatio) {
          firstRatio = canvas.width / canvas.height;
          layout();
        }
        sheet.style.aspectRatio = `${canvas.width} / ${canvas.height}`;
      }
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `Preview of ${label.startsWith('Page ') ? label.toLowerCase() : label}`);
      sheet.prepend(canvas);
      if (i === index) status.textContent = `${label} ready.`;
    } catch (error) {
      if (!job.signal.aborted) {
        jobs.delete(sheet);
        if (i === index) {
          status.textContent = error instanceof Error ? error.message : 'Could not render this page.';
        }
      }
    }
  }

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const sheet = entry.target as HTMLElement;
      if (sheets[Number(sheet.dataset.pageIndex)] !== sheet) continue;
      if (entry.isIntersecting) void load(sheet);
      else if (sheet !== sheets[index]) unload(sheet);
    }
  }, { rootMargin: '500px 0px' });

  function select(i: number, reason: 'explicit' | 'scroll' = 'explicit') {
    const sheet = sheets[i];
    if (!sheet || !source) return;
    const old = sheets[index];
    index = i;
    if (old && old !== sheet) {
      old.removeAttribute('data-sheet');
      old.querySelector('[data-overlay]')?.removeAttribute('data-overlay');
    }
    sheet.dataset.sheet = '';
    if (overlayClass) {
      const layer = sheet.querySelector<HTMLElement>(`.${overlayClass}`);
      if (layer) layer.dataset.overlay = '';
    }
    options.onPage?.(i, sheet, reason);
    if (old && old !== sheet) {
      options.onPaintSheet?.(old, Number(old.dataset.pageIndex));
      const rect = old.getBoundingClientRect();
      if (rect.bottom < -500 || rect.top > window.innerHeight + 500) unload(old);
    }
    const label = source.label(i);
    status.textContent = sheet.querySelector('canvas')
      ? `${label} ready.`
      : `Rendering ${label.startsWith('Page ') ? label.toLowerCase() : label}…`;
    void load(sheet);
  }

  function go(position: number) {
    if (!source || !Number.isInteger(position) || position < 0 || position >= source.length) return;
    select(position);
    sheets[position]?.scrollIntoView({ block: 'start', inline: 'nearest' });
  }

  function reload() {
    if (!source) return;
    for (const sheet of [...jobs.keys()]) {
      unload(sheet);
      void load(sheet);
    }
    if (sheets[index] && !jobs.has(sheets[index])) void load(sheets[index]);
  }

  function scale(value: number) {
    zoom = Math.min(500, Math.max(50, value));
    layout();
    reload();
    sheets[index]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function targetPage(event: Event) {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const sheet = target.closest<HTMLElement>('[data-page-index]');
    if (sheet && sheet !== sheets[index] && !options.isLocked?.()) {
      select(Number(sheet.dataset.pageIndex));
    }
  }
  stage.addEventListener('pointerdown', targetPage, true);
  stage.addEventListener('focusin', targetPage, true);

  let scrollFrame = 0;
  function handleScroll() {
    if (!scrollSpy || !source || !sheets.length || options.isLocked?.()) return;
    cancelAnimationFrame(scrollFrame);
    scrollFrame = requestAnimationFrame(() => {
      if (!source || !sheets.length || options.isLocked?.()) return;
      const line = window.innerHeight * 0.45;
      for (const sheet of sheets) {
        const rect = sheet.getBoundingClientRect();
        if (rect.top <= line && rect.bottom >= line) {
          if (sheet !== sheets[index]) select(Number(sheet.dataset.pageIndex), 'scroll');
          break;
        }
      }
    });
  }
  window.addEventListener('scroll', handleScroll, { passive: true });
  stage.addEventListener('scroll', handleScroll, { passive: true });

  zoomIn.addEventListener('click', () => scale(zoom + 25));
  zoomOut.addEventListener('click', () => scale(zoom - 25));
  zoomFit?.addEventListener('click', () => {
    if (!source) return;
    const maxW = Math.max(180, stage.clientWidth - 40);
    const fit = baseWidth(maxW);
    scale(Math.max(50, Math.min(500, Math.round(maxW / fit * 100))));
  });

  let resizeFrame = 0;
  const resize = new ResizeObserver(() => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      if (source && sheets.length) layout();
    });
  });
  resize.observe(stage);

  function clear() {
    observer.disconnect();
    for (const sheet of [...jobs.keys()]) unload(sheet);
    jobs.clear();
    stage.replaceChildren();
    sheets = [];
    firstRatio = undefined;
    status.textContent = '';
  }

  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) clear();
  });

  return {
    set(value?: PreviewSource, position = 0) {
      clear();
      source = value;
      index = Math.max(0, position);
      if (!value || !value.length) return;
      zoom = 100;
      sheets = Array.from({ length: value.length }, (_, i) => {
        const sheet = template.cloneNode(true) as HTMLElement;
        sheet.dataset.pageIndex = String(i);
        sheet.removeAttribute('data-sheet');
        sheet.querySelector('[data-overlay]')?.removeAttribute('data-overlay');
        sheet.setAttribute('aria-label', value.label(i));
        sheet.style.aspectRatio = '595 / 842';
        observer.observe(sheet);
        return sheet;
      });
      stage.append(...sheets);
      layout();
      const clamped = Math.min(value.length - 1, Math.max(0, position));
      select(clamped);
      const currentSheets = sheets;
      void Promise.all(currentSheets.map(async (sheet, i) => {
        try {
          const size = await value.size?.(i);
          if (currentSheets !== sheets) return;
          if (size && size.width && size.height) {
            if (i === 0) firstRatio = size.width / size.height;
            sheet.style.aspectRatio = `${size.width} / ${size.height}`;
          }
          options.onPaintSheet?.(sheet, i);
        } catch {
          // Render errors are reported when the page comes into view.
        }
      })).then(() => {
        if (currentSheets !== sheets) return;
        layout();
        if (index === clamped && (clamped > 0 || stage.getBoundingClientRect().top < 0)) {
          sheets[clamped]?.scrollIntoView({ block: 'start', inline: 'nearest' });
        }
      });
    },
    go,
    reload,
    sheetAt(position: number) { return sheets[position]; },
    get sheets(): readonly HTMLElement[] { return sheets; },
    get index() { return index; },
  };
}
