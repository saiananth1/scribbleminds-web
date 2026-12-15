import { fitRegion, noteLayout, textUnits } from './page-layout';
import { addLine, textLayer } from './preview-text';
import { annotateLimits, type AnnotationColor, type PageAnnotation } from './annotate-content';
import { canShareResult, openShareResult } from '../../sharing/share-client';
import { ToolError, type ToolResult } from '../types';
import type { LocalPdf } from './local-pdf';
import { attachPagePreview } from './page-preview';
import { summarizeResults } from '../result-summary';
import type { Locale } from '../../i18n';

type Kind = 'highlight' | 'ink' | 'note' | 'rect' | 'ellipse' | 'arrow';

interface Placed {
  id: string;
  kind: Kind;
  page: number;
  left: number;
  top: number;
  width: number;
  height: number;
  text: string;
  color: AnnotationColor;
  size: number;
  filled: boolean;
  points: { x: number; y: number }[];
}

const kindLabels: Record<Kind, string> = {
  highlight: 'Highlight',
  ink: 'Drawing',
  note: 'Note',
  rect: 'Rectangle',
  ellipse: 'Ellipse',
  arrow: 'Arrow',
};

const inkCss: Record<AnnotationColor, string> = {
  yellow: '#e6c200',
  black: '#000000',
  blue: '#2251ff',
  red: '#d51f31',
};

function clamp(value: number) {
  return Math.min(0.95, Math.max(0, value));
}

function pct(value: number) {
  return `${Math.round(value * 100)}`;
}

let nextId = 1;

export function attachPdfAnnotator(root: HTMLElement) {
  const locale = (root.dataset.locale ?? 'en') as Locale;
  const picker = root.querySelector<HTMLInputElement>('[data-picker]')!;
  const choose = root.querySelector<HTMLButtonElement>('[data-choose]')!;
  const drop = root.querySelector<HTMLElement>('[data-drop]')!;
  const workspace = root.querySelector<HTMLElement>('[data-workspace]')!;
  const overlay = root.querySelector<HTMLElement>('[data-overlay]')!;
  const svg = root.querySelector<SVGSVGElement>('[data-svg]')!;
  const position = root.querySelector<HTMLElement>('[data-annotation-position]')!;
  const objectsList = root.querySelector<HTMLUListElement>('[data-annotations]')!;
  const noteInput = root.querySelector<HTMLInputElement>('[data-note]')!;
  const strokeSelect = root.querySelector<HTMLSelectElement>('[data-stroke]')!;
  const filledInput = root.querySelector<HTMLInputElement>('[data-filled]')!;
  const flattenInput = root.querySelector<HTMLInputElement>('[data-flatten]')!;
  const resizeHandle = root.querySelector<HTMLButtonElement>('[data-resize]')!;
  const save = root.querySelector<HTMLButtonElement>('[data-save]')!;
  const replace = root.querySelector<HTMLButtonElement>('[data-replace]')!;
  const result = root.querySelector<HTMLElement>('[data-result]')!;
  const summary = root.querySelector<HTMLElement>('[data-summary]')!;
  const download = root.querySelector<HTMLAnchorElement>('[data-download]')!;
  const share = root.querySelector<HTMLButtonElement>('[data-share]')!;
  const adjust = root.querySelector<HTMLButtonElement>('[data-adjust]')!;
  const startOver = root.querySelector<HTMLButtonElement>('[data-start-over]')!;
  const status = root.querySelector<HTMLElement>('[data-status]')!;
  const error = root.querySelector<HTMLElement>('[data-error]')!;
  const pickError = root.querySelector<HTMLElement>('[data-pick-error]')!;
  const kindInputs = [...root.querySelectorAll<HTMLInputElement>('input[data-kind]')];
  const colorInputs = [...root.querySelectorAll<HTMLInputElement>('input[data-color]')];
  let current: { file: File; pdf: LocalPdf } | undefined;
  let session = new AbortController();
  let objects: Placed[] = [];
  let selectedId: string | undefined;
  let url: string | undefined;
  let artifact: ToolResult | undefined;
  let busy = false;
  let drag: { pointer: number; originX: number; originY: number; width: number; height: number; id: string } | undefined;
  let resizing: { pointer: number; originX: number; originY: number; width: number; height: number } | undefined;
  let stroke: { pointer: number; id: string; points: { x: number; y: number }[] } | undefined;
  const dimsCache = new Map<number, { width: number; height: number }>();

  const preview = attachPagePreview(root, () => {
    void ensureDims(preview.index).then(() => {
      renderOverlay();
      renderInk();
    });
    announce();
  });

  const selectedKind = () => kindInputs.find((input) => input.checked)?.value as Kind ?? 'highlight';
  const selectedColor = () => (colorInputs.find((input) => input.checked)?.value ?? 'yellow') as AnnotationColor;
  const selected = () => objects.find((object) => object.id === selectedId);

  async function ensureDims(index: number) {
    if (!current || dimsCache.has(index)) return;
    const source = current;
    try {
      const dims = await source.pdf.pageSize(index + 1, true);
      if (source === current) dimsCache.set(index, dims);
    } catch {
      // The page preview reports rendering failures.
    }
  }

  function inkPath(points: { x: number; y: number }[]) {
    return points.map((point, index) => `${index ? 'L' : 'M'}${(point.x * 100).toFixed(2)} ${(point.y * 100).toFixed(2)}`).join(' ');
  }

  function renderInk() {
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.replaceChildren(...objects
      .filter((object) => object.kind === 'ink' && object.page === preview.index)
      .map((object) => {
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', inkPath(object.points));
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', inkCss[object.color]);
        path.setAttribute('stroke-width', String(Math.max(0.4, object.size / 4)));
        path.setAttribute('stroke-linecap', 'round');
        path.setAttribute('stroke-linejoin', 'round');
        path.setAttribute('vector-effect', 'non-scaling-stroke');
        path.dataset.inkOf = object.id;
        if (object.id === selectedId) {
          path.setAttribute('stroke-opacity', '1');
        } else {
          path.setAttribute('stroke-opacity', '0.9');
        }
        return path;
      }));
  }

  function describe(object: Placed, index: number) {
    const total = current?.pdf.pageCount ?? 0;
    const extra = object.kind === 'note' && object.text.trim() ? ` — “${object.text.trim().slice(0, 40)}”` : '';
    const where = object.kind === 'ink'
      ? `page ${object.page + 1} of ${total}`
      : `at left ${pct(object.left)}%, top ${pct(object.top)}%, page ${object.page + 1} of ${total}`;
    return `${kindLabels[object.kind]} ${index + 1} ${where}${extra}.`;
  }

  function announce() {
    if (!current) {
      position.textContent = '';
      return;
    }
    const object = selected();
    if (object) position.textContent = describe(object, objects.indexOf(object));
    else if (objects.length) position.textContent = `${objects.length} ${objects.length === 1 ? 'annotation' : 'annotations'} placed. Select one to move it.`;
    else position.textContent = `No annotations yet on page ${preview.index + 1} of ${current.pdf.pageCount}.`;
  }

  function renderOverlay() {
    const dims = dimsCache.get(preview.index);
    if (!dims) {
      resizeHandle.hidden = true;
      return overlay.replaceChildren();
    }
    const hadFocus = overlay.contains(document.activeElement);
    overlay.replaceChildren(...objects
      .filter((object) => object.page === preview.index && object.kind !== 'ink')
      .map((object) => {
        if (object.kind === 'note') object.width = Math.max(0.08, object.width);
        const note = object.kind === 'note'
          ? noteLayout(dims, object.width, object.text.trim() || 'Empty note') : undefined;
        if (note) object.height = note.height;
        Object.assign(object, fitRegion(object));
        const node = document.createElement('div');
        node.className = 'annotation-object';
        node.dataset.annotation = object.id;
        node.dataset.kind = object.kind;
        node.dataset.size = object.kind === 'note'
          ? String(object.text.trim().length || 0)
          : String(Math.round((object.kind === 'highlight' ? object.height : object.width) * 1000));
        node.tabIndex = 0;
        node.setAttribute('role', 'button');
        node.setAttribute('aria-label', `${describe(object, objects.indexOf(object))} Press arrow keys to move, plus and minus to resize, Delete to remove.`);
        if (object.id === selectedId) node.toggleAttribute('data-selected', true);
        node.style.left = `${object.left * 100}%`;
        node.style.top = `${object.top * 100}%`;
        if (object.kind === 'highlight') {
          node.style.width = `${object.width * 100}%`;
          node.style.height = `${object.height * 100}%`;
          node.style.background = 'rgb(255 235 59 / 45%)';
          node.style.padding = '0';
        } else if (note) {
          node.style.width = `${object.width * 100}%`;
          node.style.height = `${object.height * 100}%`;
          node.style.background = '#fff9d6';
          node.style.boxShadow = `inset 0 0 0 1px ${inkCss[object.color === 'yellow' ? 'black' : object.color]}`;
          node.style.fontFamily = 'Helvetica, Arial, sans-serif';
          node.style.color = inkCss.black;
          const layer = textLayer({ width: object.width * dims.width, height: object.height * dims.height });
          note.lines.forEach((line, index) => {
            addLine(layer, line, note.pad, note.pad + note.size + index * note.lineHeight, note.size, textUnits(line) * note.size);
          });
          node.append(layer);
        } else if (object.kind === 'rect') {
          node.style.width = `${object.width * 100}%`;
          node.style.height = `${object.height * 100}%`;
          node.style.padding = '0';
          node.style.background = object.filled ? inkCss[object.color] : 'transparent';
          if (!object.filled) node.style.border = `2.5px solid ${inkCss[object.color]}`;
        } else if (object.kind === 'ellipse') {
          node.style.width = `${object.width * 100}%`;
          node.style.height = `${object.height * 100}%`;
          node.style.padding = '0';
          node.style.borderRadius = '50%';
          node.style.background = object.filled ? inkCss[object.color] : 'transparent';
          if (!object.filled) node.style.border = `2.5px solid ${inkCss[object.color]}`;
        } else {
          node.style.width = `${object.width * 100}%`;
          node.style.height = `${object.height * 100}%`;
          node.style.padding = '0';
          const bar = document.createElement('span');
          bar.style.position = 'absolute';
          bar.style.inset = '50% 0 auto 0';
          bar.style.blockSize = '3px';
          bar.style.transform = 'translateY(-50%)';
          bar.style.background = inkCss[object.color];
          const head = document.createElement('span');
          head.style.position = 'absolute';
          head.style.inset = '50% 0 auto auto';
          head.style.inlineSize = '0';
          head.style.blockSize = '0';
          head.style.transform = 'translateY(-50%)';
          head.style.borderBlock = '7px solid transparent';
          head.style.borderInlineStart = `11px solid ${inkCss[object.color]}`;
          node.append(bar, head);
        }
        node.addEventListener('pointerdown', (event) => onObjectDown(event, object.id));
        node.addEventListener('keydown', (event) => onObjectKey(event, object.id));
        node.addEventListener('focus', () => {
          if (selectedId !== object.id) {
            selectedId = object.id;
            renderOverlay();
            renderInk();
            renderList();
            announce();
          }
        });
        return node;
      }));
    // Ink strokes are SVG paths without pointer targets; expose each stroke
    // as a focusable chip so it stays keyboard-operable and deletable.
    for (const object of objects.filter((item) => item.kind === 'ink' && item.page === preview.index)) {
      const chip = document.createElement('div');
      chip.className = 'annotation-object';
      chip.dataset.annotation = object.id;
      chip.dataset.kind = 'ink';
      chip.dataset.size = String(object.size);
      chip.tabIndex = 0;
      chip.setAttribute('role', 'button');
      chip.setAttribute('aria-label', `${describe(object, objects.indexOf(object))} Press Delete to remove.`);
      if (object.id === selectedId) chip.toggleAttribute('data-selected', true);
      const stroke = strokeBounds(object.points);
      const bounds = fitRegion({ ...stroke, width: Math.max(0.04, stroke.width), height: Math.max(0.03, stroke.height) });
      chip.style.left = `${bounds.left * 100}%`;
      chip.style.top = `${bounds.top * 100}%`;
      chip.style.width = `${bounds.width * 100}%`;
      chip.style.height = `${bounds.height * 100}%`;
      chip.style.background = 'transparent';
      chip.addEventListener('keydown', (event) => onObjectKey(event, object.id));
      chip.addEventListener('focus', () => {
        if (selectedId !== object.id) {
          selectedId = object.id;
          renderOverlay();
          renderInk();
          renderList();
          announce();
        }
      });
      overlay.append(chip);
    }
    positionResizeHandle();
    if (hadFocus && selectedId) {
      overlay.querySelector<HTMLElement>(`[data-annotation="${selectedId}"]`)?.focus({ preventScroll: true });
    }
  }

  function strokeBounds(points: { x: number; y: number }[]) {
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    const left = Math.min(...xs);
    const top = Math.min(...ys);
    return { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
  }

  function positionResizeHandle() {
    const object = selected();
    if (!object || object.page !== preview.index || object.kind === 'ink') {
      resizeHandle.hidden = true;
      return;
    }
    resizeHandle.hidden = false;
    resizeHandle.style.left = `clamp(var(--touch) / 2, ${(object.left + object.width) * 100}%, 100% - var(--touch) / 2)`;
    resizeHandle.style.top = `clamp(var(--touch) / 2, ${(object.top + object.height) * 100}%, 100% - var(--touch) / 2)`;
  }

  function renderList() {
    objectsList.replaceChildren(...objects.map((object, index) => {
      const item = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = `${kindLabels[object.kind]} ${index + 1} · page ${object.page + 1}`;
      const actions = document.createElement('div');
      actions.className = 'edit-item-actions';
      const select = document.createElement('button');
      select.type = 'button';
      select.className = 'button secondary';
      select.textContent = 'Select';
      select.setAttribute('aria-label', `Select ${kindLabels[object.kind]} ${index + 1}`);
      select.addEventListener('click', () => {
        selectedId = object.id;
        if (object.page !== preview.index) preview.go(object.page);
        renderOverlay();
        renderInk();
        renderList();
        announce();
        overlay.querySelector<HTMLElement>(`[data-annotation="${object.id}"]`)?.focus();
      });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'button secondary';
      remove.textContent = 'Delete';
      remove.setAttribute('aria-label', `Delete ${kindLabels[object.kind]} ${index + 1}`);
      remove.disabled = busy;
      remove.addEventListener('click', () => removeObject(object.id));
      actions.append(select, remove);
      item.append(label, actions);
      return item;
    }));
  }

  function refresh() {
    renderOverlay();
    renderInk();
    renderList();
    announce();
    clearResult();
    error.textContent = '';
  }

  function clearResult() {
    if (url) URL.revokeObjectURL(url);
    url = undefined;
    artifact = undefined;
    result.hidden = true;
    share.hidden = true;
    download.removeAttribute('href');
    summary.textContent = '';
  }

  function fail(message: string) {
    error.textContent = message;
    status.textContent = '';
  }

  function setBusy(value: boolean) {
    busy = value;
    save.disabled = value;
    replace.disabled = value;
    save.textContent = value ? 'Saving…' : 'Save PDF';
  }

  function removeObject(id: string) {
    const index = objects.findIndex((object) => object.id === id);
    if (index < 0) return;
    const [removed] = objects.splice(index, 1);
    if (selectedId === id) selectedId = undefined;
    status.textContent = `${kindLabels[removed.kind]} removed. ${objects.length} ${objects.length === 1 ? 'annotation' : 'annotations'} left.`;
    refresh();
  }

  function defaultBox(kind: Kind): Pick<Placed, 'width' | 'height'> {
    if (kind === 'highlight') return { width: 0.4, height: 0.035 };
    if (kind === 'rect' || kind === 'ellipse') return { width: 0.35, height: 0.15 };
    if (kind === 'arrow') return { width: 0.3, height: 0.04 };
    return { width: 0.3, height: 0.06 };
  }

  function placeAt(left: number, top: number) {
    if (!current || busy) return;
    if (objects.length >= annotateLimits.objects) {
      fail(`Keep annotations to ${annotateLimits.objects} items or fewer. Delete one before adding another.`);
      return;
    }
    const kind = selectedKind();
    if (kind === 'ink') return;
    const centered = { left: clamp(left), top: clamp(top) };
    if (kind === 'note') {
      if (!noteInput.value.trim()) {
        fail('Type the note text you want to add first.');
        noteInput.focus();
        return;
      }
    }
    const box = defaultBox(kind);
    const object: Placed = {
      id: `annotation-${nextId++}`, kind, page: preview.index,
      left: centered.left, top: centered.top, width: box.width, height: box.height,
      text: kind === 'note' ? noteInput.value : '',
      color: selectedColor(),
      size: Math.min(12, Math.max(1, Number(strokeSelect.value) || 2)),
      filled: filledInput.checked,
      points: [],
    };
    objects.push(object);
    selectedId = object.id;
    status.textContent = '';
    refresh();
    overlay.querySelector<HTMLElement>(`[data-annotation="${object.id}"]`)?.focus();
  }

  function moveSelected(deltaX: number, deltaY: number) {
    const object = selected();
    if (!object || !current || object.kind === 'ink') return;
    object.left = clamp(object.left + deltaX);
    object.top = clamp(object.top + deltaY);
    renderOverlay();
    renderList();
    announce();
  }

  function resizeSelected(factor: number) {
    const object = selected();
    if (!object || object.kind === 'ink') return;
    object.width = Math.min(1, Math.max(0.02, object.width * factor));
    if (object.kind !== 'arrow') {
      object.height = Math.min(1, Math.max(0.01, object.height * factor));
    }
    renderOverlay();
    announce();
  }

  function onObjectDown(event: PointerEvent, id: string) {
    if (busy || !current || !event.isPrimary || event.button !== 0 || drag) return;
    event.preventDefault();
    event.stopPropagation();
    selectedId = id;
    renderOverlay();
    renderInk();
    renderList();
    announce();
    const node = overlay.querySelector<HTMLElement>(`[data-annotation="${id}"]`);
    const bounds = overlay.getBoundingClientRect();
    overlay.setPointerCapture(event.pointerId);
    drag = { pointer: event.pointerId, originX: event.clientX, originY: event.clientY, width: bounds.width, height: bounds.height, id };
    node?.focus();
  }

  function onObjectMove(event: PointerEvent) {
    if (drag?.pointer !== event.pointerId) return;
    const object = objects.find((candidate) => candidate.id === drag!.id);
    if (!object || object.kind === 'ink') return;
    object.left = clamp(object.left + (event.clientX - drag.originX) / Math.max(1, drag.width));
    object.top = clamp(object.top + (event.clientY - drag.originY) / Math.max(1, drag.height));
    drag.originX = event.clientX;
    drag.originY = event.clientY;
    renderOverlay();
  }

  function onObjectUp(event: PointerEvent) {
    if (drag?.pointer !== event.pointerId) return;
    drag = undefined;
    renderList();
    announce();
    overlay.querySelector<HTMLElement>(`[data-annotation="${selectedId}"]`)?.focus();
  }

  function onObjectKey(event: KeyboardEvent, id: string) {
    if (id !== selectedId) selectedId = id;
    const step = event.shiftKey ? 0.05 : 0.01;
    if (event.key === 'ArrowLeft') { event.preventDefault(); moveSelected(-step, 0); }
    else if (event.key === 'ArrowRight') { event.preventDefault(); moveSelected(step, 0); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); moveSelected(0, -step); }
    else if (event.key === 'ArrowDown') { event.preventDefault(); moveSelected(0, step); }
    else if (event.key === '+' || event.key === '=') { event.preventDefault(); resizeSelected(1.15); }
    else if (event.key === '-' || event.key === '_') { event.preventDefault(); resizeSelected(1 / 1.15); }
    else if (event.key === 'Delete' || event.key === 'Backspace') {
      if (event.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)) return;
      event.preventDefault();
      removeObject(id);
    }
  }

  function overlayPoint(event: PointerEvent) {
    const bounds = overlay.getBoundingClientRect();
    return {
      left: (event.clientX - bounds.left) / Math.max(1, bounds.width),
      top: (event.clientY - bounds.top) / Math.max(1, bounds.height),
    };
  }

  function beginStroke(event: PointerEvent) {
    if (!current || busy || stroke || objects.length >= annotateLimits.objects) return;
    event.preventDefault();
    const point = overlayPoint(event);
    const id = `annotation-${nextId++}`;
    stroke = { pointer: event.pointerId, id, points: [{ x: clamp(point.left), y: clamp(point.top) }] };
  }

  function extendStroke(event: PointerEvent) {
    if (stroke?.pointer !== event.pointerId) return;
    const point = overlayPoint(event);
    const last = stroke.points[stroke.points.length - 1];
    const next = { x: clamp(point.left), y: clamp(point.top) };
    if (Math.hypot(next.x - last.x, next.y - last.y) < 0.002) return;
    stroke.points.push(next);
    if (stroke.points.length > annotateLimits.maxPoints) {
      stroke.points = stroke.points.slice(-annotateLimits.maxPoints);
    }
    const previewPath = svg.querySelector<SVGPathElement>('[data-live-stroke]');
    if (previewPath) {
      previewPath.setAttribute('d', inkPath(stroke.points));
    } else {
      const live = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      live.setAttribute('d', inkPath(stroke.points));
      live.setAttribute('fill', 'none');
      live.setAttribute('stroke', inkCss[selectedColor()]);
      live.setAttribute('stroke-width', String(Math.max(0.4, (Number(strokeSelect.value) || 2) / 4)));
      live.setAttribute('stroke-linecap', 'round');
      live.setAttribute('stroke-linejoin', 'round');
      live.dataset.liveStroke = '';
      svg.append(live);
    }
  }

  function commitStroke(event: PointerEvent) {
    if (stroke?.pointer !== event.pointerId) return;
    const finished = stroke;
    stroke = undefined;
    svg.querySelector('[data-live-stroke]')?.remove();
    if (finished.points.length < 2) {
      status.textContent = 'Draw a longer stroke to place it.';
      return;
    }
    const object: Placed = {
      id: finished.id, kind: 'ink', page: preview.index,
      left: 0, top: 0, width: 0, height: 0, text: '',
      color: selectedColor(),
      size: Math.min(12, Math.max(1, Number(strokeSelect.value) || 2)),
      filled: false,
      points: finished.points,
    };
    objects.push(object);
    selectedId = object.id;
    status.textContent = '';
    refresh();
    overlay.querySelector<HTMLElement>(`[data-annotation="${object.id}"]`)?.focus();
  }

  overlay.addEventListener('pointerdown', (event) => {
    if (busy || !current || !event.isPrimary || event.button !== 0) return;
    if (event.target !== overlay) return;
    if (selectedKind() === 'ink') {
      try { overlay.setPointerCapture(event.pointerId); } catch { /* no-op */ }
      beginStroke(event);
    }
  });
  overlay.addEventListener('pointermove', (event) => {
    if (stroke) extendStroke(event);
    else onObjectMove(event);
  });
  overlay.addEventListener('pointerup', (event) => {
    if (stroke) commitStroke(event);
    else onObjectUp(event);
  });
  overlay.addEventListener('pointercancel', () => {
    stroke = undefined;
    drag = undefined;
    svg.querySelector('[data-live-stroke]')?.remove();
  });
  // A captured drag can end with a click on the overlay. Only a press on
  // the blank sheet should place a new object.
  let pressedPaper = false;
  overlay.addEventListener('pointerdown', event => { pressedPaper = event.target === overlay; }, true);
  overlay.addEventListener('click', (event) => {
    if (event.detail && !pressedPaper) return;
    if (busy || !current || event.target !== overlay || selectedKind() === 'ink') return;
    const point = overlayPoint(event);
    placeAt(point.left, point.top);
  });
  overlay.addEventListener('keydown', (event) => {
    if (busy || !current) return;
    if ((event.key === 'Enter' || event.key === ' ') && event.target === overlay) {
      event.preventDefault();
      if (selectedKind() === 'ink') {
        fail('Draw directly on the preview to place a stroke. Select the preview and drag across the page.');
        return;
      }
      const nudge = (objects.length % 5) * 0.04;
      placeAt(0.35 + nudge, 0.4 + nudge);
    }
  });

  resizeHandle.addEventListener('pointerdown', (event) => {
    const object = selected();
    if (busy || !object || !event.isPrimary || event.button !== 0 || resizing) return;
    event.preventDefault();
    event.stopPropagation();
    resizeHandle.setPointerCapture(event.pointerId);
    const bounds = overlay.getBoundingClientRect();
    resizing = { pointer: event.pointerId, originX: event.clientX, originY: event.clientY, width: bounds.width, height: bounds.height };
  });
  resizeHandle.addEventListener('pointermove', (event) => {
    if (resizing?.pointer !== event.pointerId) return;
    const object = selected();
    if (!object || object.kind === 'ink') return;
    const deltaX = (event.clientX - resizing.originX) / Math.max(1, resizing.width);
    const deltaY = (event.clientY - resizing.originY) / Math.max(1, resizing.height);
    resizing.originX = event.clientX;
    resizing.originY = event.clientY;
    object.width = Math.min(1, Math.max(0.02, object.width + deltaX));
    if (object.kind !== 'arrow') {
      object.height = Math.min(1, Math.max(0.01, object.height + deltaY));
    }
    renderOverlay();
  });
  const endResize = (event: PointerEvent) => {
    if (resizing?.pointer !== event.pointerId) return;
    resizing = undefined;
    announce();
  };
  resizeHandle.addEventListener('pointerup', endResize);
  resizeHandle.addEventListener('pointercancel', () => { resizing = undefined; });

  noteInput.addEventListener('input', () => {
    const object = selected();
    if (object?.kind === 'note') {
      object.text = noteInput.value;
      renderOverlay();
      renderList();
    }
    if (noteInput.value.length > annotateLimits.noteLength) {
      error.textContent = `Keep notes to ${annotateLimits.noteLength} characters.`;
    } else if (error.textContent.startsWith('Keep notes')) {
      error.textContent = '';
    }
  });

  function reset(keepWorkspace = false) {
    session.abort();
    session = new AbortController();
    drag = undefined;
    resizing = undefined;
    stroke = undefined;
    if (current) void current.pdf.close().catch(() => {});
    current = undefined;
    objects = [];
    selectedId = undefined;
    dimsCache.clear();
    noteInput.value = '';
    strokeSelect.value = '2';
    filledInput.checked = false;
    flattenInput.checked = false;
    kindInputs.forEach((input) => { input.checked = input.value === 'highlight'; });
    colorInputs.forEach((input) => { input.checked = input.value === 'yellow'; });
    preview.set();
    overlay.replaceChildren();
    svg.replaceChildren();
    objectsList.replaceChildren();
    resizeHandle.hidden = true;
    position.textContent = '';
    error.textContent = '';
    status.textContent = '';
    pickError.textContent = '';
    clearResult();
    setBusy(false);
    workspace.hidden = true;
    document.body.classList.toggle('tool-workspace-active', keepWorkspace);
    if (keepWorkspace) document.body.classList.add('app-empty');
    else document.body.classList.remove('tool-workspace-active');
  }

  async function select(file: File) {
    if (busy) return;
    const message = workspace.hidden ? pickError : error;
    message.textContent = '';
    if (file.size > annotateLimits.bytes) {
      message.textContent = 'Choose a PDF no larger than 10 MB.';
      return;
    }
    session.abort();
    session = new AbortController();
    setBusy(true);
    reset(true);
    setBusy(true);
    const { signal } = session;
    status.textContent = 'Opening PDF…';
    try {
      const { openLocalPdf } = await import('./local-pdf');
      const pdf = await openLocalPdf(file, { signal, maxPages: annotateLimits.pages });
      if (signal.aborted) {
        await pdf.close();
        return;
      }
      current = { file, pdf };
      const filename = workspace.querySelector<HTMLElement>('[data-editor-meta]')!;
      filename.textContent = file.name;
      filename.title = file.name;
      workspace.hidden = false;
      document.body.classList.add('tool-workspace-active');
      document.body.classList.remove('app-empty');
      status.textContent = '';
      preview.set({
        length: pdf.pageCount,
        label: (index) => `Page ${index + 1}`,
        render: (index, scale, request) =>
          pdf.renderPage(index + 1, { scale, maxSide: 4_000, maxPixels: 16_000_000, signal: request }),
      });
      await ensureDims(0);
      renderOverlay();
      renderInk();
      renderList();
      announce();
    } catch (cause) {
      if (!signal.aborted) pickError.textContent = cause instanceof ToolError ? cause.message : 'This PDF could not be opened.';
      status.textContent = '';
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }

  save.addEventListener('click', async () => {
    if (!current || busy) return;
    const { signal } = session;
    const { file } = current;
    const snapshot: PageAnnotation[] = objects.map((object) => {
      if (object.kind === 'highlight') {
        return { kind: 'highlight', page: object.page + 1, left: object.left, top: object.top, width: object.width, height: object.height, color: object.color };
      }
      if (object.kind === 'ink') {
        return { kind: 'ink', page: object.page + 1, points: object.points.map((point) => ({ ...point })), color: object.color, size: object.size };
      }
      if (object.kind === 'note') {
        return { kind: 'note', page: object.page + 1, left: object.left, top: object.top, width: Math.max(0.08, object.width), text: object.text, color: object.color };
      }
      return { kind: 'shape', shape: object.kind, page: object.page + 1, left: object.left, top: object.top, width: object.width, height: object.height, color: object.color, filled: object.kind === 'rect' || object.kind === 'ellipse' ? object.filled : false };
    });
    clearResult();
    setBusy(true);
    error.textContent = '';
    status.textContent = 'Saving…';
    try {
      const { applyAnnotations } = await import('./annotate-content');
      const outputs = await applyAnnotations(file, snapshot, signal, { flatten: flattenInput.checked });
      if (signal.aborted) return;
      const [output] = outputs;
      artifact = output;
      url = URL.createObjectURL(output.blob);
      download.href = url;
      download.download = output.filename;
      download.textContent = 'Download PDF';
      summary.textContent = summarizeResults(locale,
        [{ name: file.name, size: file.size }],
        [{ name: output.filename, size: output.blob.size }]);
      share.hidden = !canShareResult(output);
      result.hidden = false;
      status.textContent = output.note
        ?? `Your annotated PDF is ready with ${objects.length} ${objects.length === 1 ? 'annotation' : 'annotations'}. Review the preview list, then download.`;
      download.focus();
    } catch (cause) {
      if (!signal.aborted) fail(cause instanceof ToolError ? cause.message : 'This PDF could not be annotated.');
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  });

  share.addEventListener('click', () => {
    if (artifact) openShareResult(artifact);
  });
  adjust.addEventListener('click', () => {
    clearResult();
    status.textContent = '';
    error.textContent = '';
    save.focus();
  });
  document.querySelector('[data-app-reset]')?.addEventListener('click', () => {
    reset(true);
    choose.focus();
  });
  startOver.addEventListener('click', () => {
    reset(true);
    choose.focus();
  });
  choose.addEventListener('click', () => picker.click());
  replace.addEventListener('click', () => picker.click());
  picker.addEventListener('change', () => {
    const [file] = Array.from(picker.files ?? []);
    picker.value = '';
    if (file) void select(file);
  });
  drop.addEventListener('dragover', (event) => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    if (!busy) drop.dataset.over = '';
  });
  drop.addEventListener('dragleave', () => delete drop.dataset.over);
  drop.addEventListener('drop', (event) => {
    event.preventDefault();
    delete drop.dataset.over;
    const [file] = Array.from(event.dataTransfer?.files ?? []);
    if (file) void select(file);
  });
  choose.disabled = false;
}
