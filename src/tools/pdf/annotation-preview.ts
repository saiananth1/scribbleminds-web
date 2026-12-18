// Keep the page boxes in document flow. Only nearby pages need a bitmap.
interface Source {
  length: number;
  size(index: number): Promise<{ width: number; height: number }>;
  render(index: number, scale: number, signal: AbortSignal): Promise<{canvas: HTMLCanvasElement; release(): void}>;
}

export function attachAnnotationPreview(root: HTMLElement, activate: (sheet: HTMLElement) => void,
  paint: (sheet: HTMLElement, index: number) => void, locked: () => boolean) {
  const field = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-${name}]`)!;
  const stage = field('stage');
  const template = field('sheet').cloneNode(true) as HTMLElement;
  template.querySelector('[data-resize]')!.remove();
  const status = field('preview-status');
  const plus = field<HTMLButtonElement>('zoom-in');
  const minus = field<HTMLButtonElement>('zoom-out');
  let index = 0;
  let zoom = 100;
  let source: Source | undefined;
  let sheets: HTMLElement[] = [];
  const jobs = new Map<HTMLElement, AbortController>();

  function unload(sheet: HTMLElement) {
    jobs.get(sheet)?.abort();
    jobs.delete(sheet);
  }

  async function load(sheet: HTMLElement) {
    if (!source || jobs.has(sheet)) return;
    const i = Number(sheet.dataset.pageIndex);
    const job = new AbortController();
    jobs.set(sheet, job);
    try {
      const result = await source.render(i, Math.min(3, zoom / 50), job.signal);
      if (job.signal.aborted) return result.release();
      const { canvas } = result;
      job.signal.addEventListener('abort', () => {
        canvas.remove();
        result.release();
      }, { once: true });
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', 'Preview of page ' + (i + 1));
      sheet.prepend(canvas);
      if (i === index) status.textContent = 'Page ' + (i + 1) + ' ready.';
    } catch (error) {
      if (!job.signal.aborted) {
        jobs.delete(sheet);
        if (i === index) status.textContent = error instanceof Error ? error.message : 'Could not render page.';
      }
    }
  }

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const sheet = entry.target as HTMLElement;
      if (sheets[Number(sheet.dataset.pageIndex)] !== sheet) continue;
      if (entry.isIntersecting) void load(sheet);
      else if (sheet !== sheets[index]) unload(sheet);
    }
  }, { rootMargin: '500px 0px' });

  function select(i: number) {
    const sheet = sheets[i];
    if (!sheet) return;
    const old = sheets[index];
    if (old !== sheet) old?.querySelector<HTMLTextAreaElement>('[data-inline-editor]')?.blur();
    index = i;
    old?.removeAttribute('data-sheet');
    old?.querySelector('[data-overlay]')?.removeAttribute('data-overlay');
    sheet.dataset.sheet = '';
    sheet.querySelector<HTMLElement>('.edit-overlay')!.dataset.overlay = '';
    activate(sheet);
    if (old && old !== sheet) {
      paint(old, Number(old.dataset.pageIndex));
      const rect = old.getBoundingClientRect();
      if (rect.bottom < -500 || rect.top > innerHeight + 500) unload(old);
    }
    status.textContent = sheet.querySelector('canvas') ? 'Page ' + (i + 1) + ' ready.' : 'Rendering page ' + (i + 1) + '…';
    void load(sheet);
  }

  function go(i: number) {
    if (!sheets[i]) return;
    select(i);
    sheets[i].scrollIntoView({ block: 'start', inline: 'nearest' });
  }

  function targetPage(event: Event) {
    const sheet = (event.target as Element).closest<HTMLElement>('[data-page-index]');
    if (sheet && sheet !== sheets[index] && !locked()) select(Number(sheet.dataset.pageIndex));
  }
  stage.addEventListener('pointerdown', targetPage, true);
  stage.addEventListener('focusin', targetPage, true);
  let frame = 0;
  window.addEventListener('scroll', () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!source || locked()) return;
      const line = innerHeight * 0.45;
      for (const sheet of sheets) {
        const rect = sheet.getBoundingClientRect();
        if (rect.top <= line && rect.bottom >= line) {
          if (sheet !== sheets[index]) select(Number(sheet.dataset.pageIndex));
          break;
        }
      }
    });
  }, { passive: true });

  function layout() {
    const width = Math.round(Math.min(720, Math.max(180, stage.clientWidth - 40)) * zoom / 100);
    stage.style.setProperty('--sheet-width', width + 'px');
    field('zoom').textContent = zoom + '%';
    plus.disabled = zoom >= 500;
    minus.disabled = zoom <= 50;
  }
  function scale(value: number) {
    zoom = Math.min(500, Math.max(50, value));
    layout();
    for (const sheet of [...jobs.keys()]) {
      unload(sheet);
      void load(sheet);
    }
    sheets[index]?.scrollIntoView({ block: 'start', inline: 'nearest' });
  }
  plus.onclick = () => scale(zoom + 25);
  minus.onclick = () => scale(zoom - 25);
  field('zoom-fit').onclick = () => scale(Math.max(100, Math.round((stage.clientWidth - 40) / 7.2)));
  new ResizeObserver(() => requestAnimationFrame(layout)).observe(stage);

  function clear() {
    observer.disconnect();
    for (const sheet of jobs.keys()) unload(sheet);
    stage.replaceChildren();
    sheets = [];
    status.textContent = '';
  }
  window.addEventListener('pagehide', event => { if (!event.persisted) clear(); });
  return {
    get index() { return index; },
    go,
    set(value?: Source, position = 0) {
      clear();
      source = value;
      index = position;
      if (!value) return;
      zoom = 100;
      layout();
      sheets = Array.from({ length: value.length }, (_, i) => {
        const sheet = template.cloneNode(true) as HTMLElement;
        sheet.dataset.pageIndex = String(i);
        sheet.removeAttribute('data-sheet');
        sheet.querySelector('[data-overlay]')!.removeAttribute('data-overlay');
        sheet.setAttribute('aria-label', 'Page ' + (i + 1));
        observer.observe(sheet);
        return sheet;
      });
      stage.append(...sheets);
      select(position);
      const current = sheets;
      void Promise.all(current.map(async (sheet, i) => {
        try {
          const size = await value.size(i);
          if (current !== sheets) return;
          sheet.style.aspectRatio = size.width + ' / ' + size.height;
          paint(sheet, i);
        } catch {
          // The renderer reports page errors when the page comes into view.
        }
      })).then(() => {
        if (current === sheets && index === position && (position || stage.getBoundingClientRect().top < 0)) go(position);
      });
    },
  };
}
