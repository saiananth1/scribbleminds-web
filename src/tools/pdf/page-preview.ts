import type { RenderedPdfPage } from './local-pdf';

interface PreviewSource {
  length: number;
  label(index: number): string;
  render(index: number, scale: number, signal: AbortSignal): Promise<{ canvas: HTMLCanvasElement; release(): void }>;
}

export function attachPagePreview(root: HTMLElement, onPage: (index: number) => void) {
  const stage = root.querySelector<HTMLElement>('[data-stage]')!;
  const sheet = root.querySelector<HTMLElement>('[data-sheet]')!;
  const status = root.querySelector<HTMLElement>('[data-preview-status]')!;
  const prev = root.querySelector<HTMLButtonElement>('[data-prev]')!;
  const next = root.querySelector<HTMLButtonElement>('[data-next]')!;
  const page = root.querySelector<HTMLInputElement>('[data-page]')!;
  const count = root.querySelector<HTMLElement>('[data-page-count]')!;
  const zoomIn = root.querySelector<HTMLButtonElement>('[data-zoom-in]')!;
  const zoomOut = root.querySelector<HTMLButtonElement>('[data-zoom-out]')!;
  const zoomFit = root.querySelector<HTMLButtonElement>('[data-zoom-fit]');
  const zoomText = root.querySelector<HTMLElement>('[data-zoom]')!;
  const fitViewport = stage.closest('[data-studio-layout="studio"]') !== null;
  let source: PreviewSource | undefined;
  let index = 0;
  let zoom = 100;
  let lastRatio: number | undefined;
  let pending: AbortController | undefined;
  let released: Pick<RenderedPdfPage, 'release'> | undefined;

  // The stage grows with the sheet, so its height cannot determine the zoom base.
  function baseWidth(maxWidth: number, ratio?: number) {
    const height = Math.max(240, window.innerHeight - 220);
    return Math.min(720, maxWidth, fitViewport && ratio ? Math.max(1, Math.floor(height * ratio)) : 720);
  }

  function sheetWidth(ratio?: number) {
    return Math.round(baseWidth(Math.max(180, stage.clientWidth - 40), ratio) * zoom / 100);
  }

  function clear() {
    pending?.abort();
    pending = undefined;
    released?.release();
    released = undefined;
    lastRatio = undefined;
    sheet.style.removeProperty('width');
    status.textContent = '';
  }

  async function draw() {
    clear();
    if (!source) return;
    const position = index;
    onPage(position);
    const label = source.label(position);
    prev.disabled = position === 0;
    next.disabled = position === source.length - 1;
    page.max = String(source.length);
    page.value = String(position + 1);
    count.textContent = `of ${source.length}`;
    zoomIn.disabled = zoom >= 500;
    zoomOut.disabled = zoom <= 50;
    zoomText.textContent = `${zoom}%`;
    const current = new AbortController();
    pending = current;
    status.textContent = `Rendering ${label.startsWith('Page ') ? label.toLowerCase() : label}…`;
    try {
      const rendered = await source.render(position, 3 * zoom / 100, current.signal);
      if (current.signal.aborted) {
        rendered.release();
        return;
      }
      released = rendered;
      lastRatio = rendered.canvas.height ? rendered.canvas.width / rendered.canvas.height : undefined;
      sheet.style.width = `${sheetWidth(lastRatio)}px`;
      rendered.canvas.setAttribute('role', 'img');
      rendered.canvas.setAttribute('aria-label', `Preview of ${label.startsWith('Page ') ? label.toLowerCase() : label}`);
      sheet.append(rendered.canvas);
      status.textContent = `${label} ready.`;
    } catch (error) {
      if (!current.signal.aborted) status.textContent = error instanceof Error ? error.message : 'Could not render this page.';
    }
  }

  function go(position: number) {
    if (!source || !Number.isInteger(position) || position < 0 || position >= source.length) {
      page.value = String(index + 1);
      return;
    }
    index = position;
    void draw();
  }

  prev.addEventListener('click', () => go(index - 1));
  next.addEventListener('click', () => go(index + 1));
  page.addEventListener('change', () => go(page.valueAsNumber - 1));
  page.addEventListener('keydown', (event) => { if (event.key === 'Enter') go(page.valueAsNumber - 1); });
  zoomIn.addEventListener('click', () => { zoom += 25; void draw(); });
  zoomOut.addEventListener('click', () => { zoom -= 25; void draw(); });
  zoomFit?.addEventListener('click', () => {
    if (!source) return;
    const maxW = Math.max(180, stage.clientWidth - 40);
    const fit = baseWidth(maxW, lastRatio);
    // Fit the sheet to the stage width so long documents read without
    // horizontal scrolling. Clamped to the same 50–500% range as the
    // step zoom so studio and classic previews behave identically.
    zoom = Math.max(50, Math.min(500, Math.round(maxW / fit * 100)));
    void draw();
  });
  let resizeFrame = 0;
  const resize = new ResizeObserver(() => {
    // Changing sheet width can change the stage height in the same layout pass.
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      if (source && released) sheet.style.width = `${sheetWidth(lastRatio)}px`;
    });
  });
  resize.observe(stage);
  window.addEventListener('pagehide', () => {
    clear();
    pending = undefined;
  });
  return {
    set(value?: PreviewSource, position = 0) {
      source = value;
      index = position;
      zoom = 100;
      void draw();
    },
    go,
    get index() { return index; },
  };
}
