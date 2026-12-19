import { editTextLayout, imageLayout, fitRegion } from './page-layout';
import { addLine, textLayer } from './preview-text';
import { editContentLimits, fonts, type EditColor, type EditFont, type PageEditObject } from './edit-content';
import { ToolError } from '../types';
import type { LocalPdf } from './local-pdf';
import { attachEditorExportActions } from './editor-export-actions';
import { attachPagePreview } from './page-preview';
import { fileSize } from '../../i18n';
import type { Locale } from '../../i18n';

type Kind = 'text' | 'cover' | 'image' | 'rect' | 'line';

interface Placed {
  id: string;
  kind: Kind;
  page: number;
  left: number;
  top: number;
  width: number;
  height: number;
  text: string;
  size: number;
  color: EditColor;
  font: EditFont;
  filled: boolean;
  vertical: boolean;
  aspect?: number;
  imageUrl?: string;
  imageBytes?: Uint8Array;
  imageMime?: 'image/png' | 'image/jpeg';
}

const kindLabels: Record<Kind, string> = {
  text: 'Text box',
  cover: 'Cover box',
  image: 'Image',
  rect: 'Rectangle',
  line: 'Line',
};

const fontFaces: Record<EditFont, string> = {
  helvetica: 'Helvetica, Arial, sans-serif',
  'helvetica-bold': 'Helvetica, Arial, sans-serif',
  times: 'Georgia, "Times New Roman", serif',
  courier: '"Courier New", monospace',
};

const inkCss: Record<EditColor, string> = {
  black: '#000000',
  blue: '#2251ff',
  red: '#d51f31',
  white: '#ffffff',
};

function clamp(value: number) {
  return Math.min(0.95, Math.max(0, value));
}

function pct(value: number) {
  return `${Math.round(value * 100)}`;
}

let nextId = 1;

export function attachEditPdf(root: HTMLElement) {
  const locale = (root.dataset.locale ?? 'en') as Locale;
  const picker = root.querySelector<HTMLInputElement>('[data-picker]')!;
  const choose = root.querySelector<HTMLButtonElement>('[data-choose]')!;
  const drop = root.querySelector<HTMLElement>('[data-drop]')!;
  const workspace = root.querySelector<HTMLElement>('[data-workspace]')!;
  const stage = root.querySelector<HTMLElement>('[data-stage]')!;
  let overlay = root.querySelector<HTMLElement>('[data-overlay]')!;
  const position = root.querySelector<HTMLElement>('[data-edit-position]')!;
  const objectsList = root.querySelector<HTMLUListElement>('[data-objects]')!;
  const textInput = root.querySelector<HTMLInputElement>('[data-text]')!;
  const fontSelect = root.querySelector<HTMLSelectElement>('[data-font]')!;
  const sizeInput = root.querySelector<HTMLInputElement>('[data-text-size]')!;
  const imagePicker = root.querySelector<HTMLInputElement>('[data-image-picker]')!;
  const imageChoose = root.querySelector<HTMLButtonElement>('[data-image-choose]')!;
  const filledInput = root.querySelector<HTMLInputElement>('[data-filled]')!;
  const directionSelect = root.querySelector<HTMLSelectElement>('[data-line-direction]')!;
  const resizeHandle = root.querySelector<HTMLButtonElement>('[data-resize]')!;
  const save = root.querySelector<HTMLButtonElement>('[data-save]')!;
  const replace = root.querySelector<HTMLButtonElement>('[data-replace]')!;
  const result = root.querySelector<HTMLElement>('[data-result]')!;
  const summary = root.querySelector<HTMLElement>('[data-summary]')!;
  const download = root.querySelector<HTMLAnchorElement>('[data-download]')!;
  const adjust = root.querySelector<HTMLButtonElement>('[data-adjust]')!;
  const startOver = root.querySelector<HTMLButtonElement>('[data-start-over]')!;
  const status = root.querySelector<HTMLElement>('[data-status]')!;
  const error = root.querySelector<HTMLElement>('[data-error]')!;
  const pickError = root.querySelector<HTMLElement>('[data-pick-error]')!;
  const kindInputs = [...root.querySelectorAll<HTMLInputElement>('input[data-kind]')];
  const textColors = [...root.querySelectorAll<HTMLInputElement>('input[data-text-color]')];
  const shapeColors = [...root.querySelectorAll<HTMLInputElement>('input[data-shape-color]')];
  const textBlock = root.querySelector<HTMLElement>('[data-text-block]');
  const textColorsBlock = root.querySelector<HTMLElement>('[data-text-colors]');
  const imageBlock = root.querySelector<HTMLElement>('[data-image-block]');
  const shapeBlock = root.querySelector<HTMLElement>('[data-shape-block]');
  const rectBlock = root.querySelector<HTMLElement>('[data-rect-block]');
  const lineBlock = root.querySelector<HTMLElement>('[data-line-block]');
  const placedBlock = root.querySelector<HTMLElement>('[data-placed-block]');
  let current: { file: File; pdf: LocalPdf } | undefined;
  let session = new AbortController();
  let objects: Placed[] = [];
  let selectedId: string | undefined;
  let pendingImage: { bytes: Uint8Array; mime: 'image/png' | 'image/jpeg'; url: string; aspect: number } | undefined;
  const imageUrls = new Set<string>();
  let url: string | undefined;
  let busy = false;
  let drag: { pointer: number; originX: number; originY: number; startX: number; startY: number; width: number; height: number; id: string } | undefined;
  let lastTap: { id: string; at: number } | undefined;
  let resizing: { pointer: number; originX: number; originY: number; width: number; height: number } | undefined;
  const dimsCache = new Map<number, { width: number; height: number }>();

  const preview = attachPagePreview(root, {
    onPage: (index, sheet) => {
      overlay = sheet.querySelector<HTMLElement>('[data-overlay]')!;
      sheet.append(resizeHandle);
      if (selected()?.page !== index) {
        selectedId = undefined;
        renderAllOverlays();
      }
      void ensureDims(index).then(() => renderOverlay(index, overlay));
      positionResizeHandle();
      announce();
    },
    onPaintSheet: (sheet, index) => {
      const layer = sheet.querySelector<HTMLElement>('.edit-overlay');
      if (!layer) return;
      void ensureDims(index).then(() => renderOverlay(index, layer));
    },
    isLocked: () => Boolean(drag || resizing || busy || overlay.querySelector('.edit-inline-input')),
  });

  const selectedKind = () => kindInputs.find((input) => input.checked)?.value as Kind ?? 'text';
  const selectedTextColor = () => (textColors.find((input) => input.checked)?.value ?? 'black') as EditColor;
  const selectedShapeColor = () => (shapeColors.find((input) => input.checked)?.value ?? 'black') as EditColor;
  const selected = () => objects.find((object) => object.id === selectedId);

  function syncOptionBlocks() {
    const kind = selectedKind();
    if (textBlock) textBlock.hidden = kind !== 'text';
    if (textColorsBlock) textColorsBlock.hidden = kind !== 'text';
    if (imageBlock) imageBlock.hidden = kind !== 'image';
    if (shapeBlock) shapeBlock.hidden = kind !== 'rect' && kind !== 'line';
    if (rectBlock) rectBlock.hidden = kind !== 'rect';
    if (lineBlock) lineBlock.hidden = kind !== 'line';
  }
  for (const input of kindInputs) input.addEventListener('change', syncOptionBlocks);
  syncOptionBlocks();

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

  function describe(object: Placed, index: number) {
    const total = current?.pdf.pageCount ?? 0;
    const extra = object.kind === 'text' && object.text.trim() ? ` — “${object.text.trim().slice(0, 40)}”` : '';
    return `${kindLabels[object.kind]} ${index + 1} at left ${pct(object.left)}%, top ${pct(object.top)}%, page ${object.page + 1} of ${total}${extra}.`;
  }

  function announce() {
    if (!current) {
      position.textContent = '';
      return;
    }
    const object = selected();
    if (object) position.textContent = describe(object, objects.indexOf(object));
    else if (objects.length) position.textContent = `${objects.length} ${objects.length === 1 ? 'item' : 'items'} placed. Select an item to move it.`;
    else position.textContent = `No items yet on page ${preview.index + 1} of ${current.pdf.pageCount}.`;
  }

  function renderOverlay(pageIndex = preview.index, layer = overlay) {
    if (layer === overlay && layer.querySelector('.edit-inline-input')) return;
    const dims = dimsCache.get(pageIndex);
    if (!dims) {
      if (layer === overlay) resizeHandle.hidden = true;
      return layer.replaceChildren();
    }
    const hadFocus = layer.contains(document.activeElement);
    layer.replaceChildren(...objects
      .filter((object) => object.page === pageIndex)
      .map((object) => {
        const text = object.text.trim() || 'Type text…';
        const layout = object.kind === 'text' ? editTextLayout(dims, text, fonts[object.font], object.size) : undefined;
        if (layout) {
          object.width = layout.width;
          object.height = layout.height;
        } else if (object.kind === 'image' && object.aspect) {
          Object.assign(object, imageLayout(dims, object.width, object.aspect));
        }
        Object.assign(object, fitRegion(object));
        const node = document.createElement('div');
        node.className = 'edit-object';
        node.dataset.editObject = object.id;
        node.dataset.kind = object.kind;
        node.dataset.size = object.kind === 'text' ? String(object.size) : String(Math.round(object.width * 100));
        node.tabIndex = 0;
        node.setAttribute('role', 'button');
        node.setAttribute('aria-label', `${describe(object, objects.indexOf(object))} Press arrow keys to move, plus and minus to resize, Delete to remove.`);
        if (object.id === selectedId) node.toggleAttribute('data-selected', true);
        node.style.left = `${object.left * 100}%`;
        node.style.top = `${object.top * 100}%`;
        if (layout) {
          node.style.width = `${object.width * 100}%`;
          node.style.height = `${object.height * 100}%`;
          node.style.fontFamily = fontFaces[object.font];
          node.style.fontWeight = object.font === 'helvetica-bold' ? '700' : '400';
          node.style.color = inkCss[object.color];
          const svg = textLayer({ width: object.width * dims.width, height: object.height * dims.height });
          addLine(svg, text, layout.size * 0.1, layout.size, layout.size, layout.length);
          node.append(svg);
          node.style.background = 'rgb(255 255 255 / 72%)';
        } else if (object.kind === 'image' && object.imageUrl) {
          const image = document.createElement('img');
          image.src = object.imageUrl;
          image.alt = '';
          image.style.display = 'block';
          image.style.inlineSize = '100%';
          image.style.blockSize = '100%';
          node.style.height = `${object.height * 100}%`;
          node.style.width = `${object.width * 100}%`;
          node.append(image);
        } else if (object.kind === 'cover') {
          node.style.width = `${object.width * 100}%`;
          node.style.height = `${object.height * 100}%`;
          node.style.background = '#ffffff';
        } else if (object.kind === 'rect') {
          node.style.width = `${object.width * 100}%`;
          node.style.height = `${object.height * 100}%`;
          node.style.background = object.filled ? inkCss[object.color] : 'transparent';
          if (!object.filled) node.style.border = `2px solid ${inkCss[object.color]}`;
        } else {
          node.style.width = `${object.width * 100}%`;
          node.style.height = `${object.height * 100}%`;
          const bar = document.createElement('span');
          bar.style.position = 'absolute';
          if (object.vertical) {
            bar.style.inset = '0 auto 0 50%';
            bar.style.inlineSize = '3px';
            bar.style.transform = 'translateX(-50%)';
          } else {
            bar.style.inset = '50% 0 auto 0';
            bar.style.blockSize = '3px';
            bar.style.transform = 'translateY(-50%)';
          }
          bar.style.background = inkCss[object.color];
          node.append(bar);
        }
        node.addEventListener('pointerdown', (event) => onObjectDown(event, object.id));
        node.addEventListener('keydown', (event) => onObjectKey(event, object.id));
        node.addEventListener('focus', () => {
          if (selectedId !== object.id) {
            selectedId = object.id;
            renderAllOverlays();
            renderList();
            syncControls();
            announce();
          }
        });
        return node;
      }));
    if (layer === overlay) {
      positionResizeHandle();
      // Re-rendering replaces chip nodes, so hand focus back to the selected
      // item when focus was inside the overlay (arrow-key moving and resizing
      // stay on the keyboard without re-tabbing after every step).
      if (hadFocus && selectedId) {
        layer.querySelector<HTMLElement>(`[data-edit-object="${selectedId}"]`)?.focus({ preventScroll: true });
      }
    }
  }

  function renderAllOverlays() {
    for (const sheet of preview.sheets) {
      const layer = sheet.querySelector<HTMLElement>('.edit-overlay');
      if (layer) renderOverlay(Number(sheet.dataset.pageIndex), layer);
    }
  }

  function positionResizeHandle() {
    const object = selected();
    if (!object || object.page !== preview.index) {
      resizeHandle.hidden = true;
      return;
    }
    resizeHandle.hidden = false;
    resizeHandle.style.left = `clamp(var(--touch) * 0.15, ${(object.left + object.width) * 100}%, 100% - var(--touch) * 0.85)`;
    resizeHandle.style.top = `clamp(var(--touch) * 0.15, ${(object.top + object.height) * 100}%, 100% - var(--touch) * 0.85)`;
  }

  function renderList() {
    if (placedBlock) placedBlock.hidden = objects.length === 0;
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
        renderList();
        syncControls();
        announce();
        overlay.querySelector<HTMLElement>(`[data-edit-object="${object.id}"]`)?.focus();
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

  function syncControls() {
    const object = selected();
    if (object?.kind === 'text') {
      textInput.value = object.text;
      sizeInput.value = String(object.size);
      fontSelect.value = object.font;
      for (const input of textColors) input.checked = input.value === object.color;
    }
  }

  function refresh() {
    renderAllOverlays();
    renderList();
    announce();
    clearResult();
    error.textContent = '';
  }

  function clearResult() {
    if (url) URL.revokeObjectURL(url);
    url = undefined;
    exportActions.clear();
    result.hidden = true;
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
    // Preview URLs are shared and revoked together on reset.
    if (selectedId === id) selectedId = undefined;
    status.textContent = `${kindLabels[removed.kind]} removed. ${objects.length} ${objects.length === 1 ? 'item' : 'items'} left.`;
    refresh();
  }

  function defaultBox(kind: Kind): Pick<Placed, 'width' | 'height' | 'vertical'> {
    if (kind === 'cover') return { width: 0.3, height: 0.06, vertical: false };
    if (kind === 'rect') return { width: 0.3, height: 0.15, vertical: false };
    if (kind === 'line') {
      return directionSelect.value === 'vertical'
        ? { width: 0.03, height: 0.2, vertical: true }
        : { width: 0.3, height: 0.03, vertical: false };
    }
    return { width: 0.3, height: 0.04, vertical: false };
  }

  function placeAt(left: number, top: number) {
    if (!current || busy) return;
    if (objects.length >= editContentLimits.objects) {
      fail(`Keep edits to ${editContentLimits.objects} items or fewer. Delete an item before adding another.`);
      return;
    }
    const kind = selectedKind();
    const centered = { left: clamp(left), top: clamp(top) };
    if (kind === 'text') {
      const empty = !textInput.value.trim();
      const size = Math.min(72, Math.max(8, Math.round(Number(sizeInput.value) || 18)));
      sizeInput.value = String(size);
      const box = defaultBox(kind);
      const object: Placed = {
        id: `edit-${nextId++}`, kind, page: preview.index,
        left: centered.left, top: centered.top, width: box.width, height: box.height,
        text: textInput.value, size, color: selectedTextColor(), font: fontSelect.value as EditFont,
        filled: false, vertical: false,
      };
      objects.push(object);
      selectedId = object.id;
      status.textContent = '';
      refresh();
      if (empty) startInlineEdit(object.id);
      else overlay.querySelector<HTMLElement>(`[data-edit-object="${selectedId}"]`)?.focus();
      return;
    } else if (kind === 'cover') {
      const box = defaultBox(kind);
      const object: Placed = {
        id: `edit-${nextId++}`, kind, page: preview.index,
        left: centered.left, top: centered.top, width: box.width, height: box.height,
        text: '', size: 18, color: 'white', font: 'helvetica', filled: true, vertical: false,
      };
      objects.push(object);
      selectedId = object.id;
    } else if (kind === 'image') {
      if (!pendingImage) {
        fail('Choose a PNG or JPEG image first, then select the preview to place it.');
        imageChoose.focus();
        return;
      }
      const width = 0.3;
      const object: Placed = {
        id: `edit-${nextId++}`, kind, page: preview.index,
        left: centered.left, top: centered.top, width,
        height: width, aspect: pendingImage.aspect,
        text: '', size: 18, color: 'black', font: 'helvetica', filled: false, vertical: false,
        imageUrl: pendingImage.url, imageBytes: pendingImage.bytes, imageMime: pendingImage.mime,
      };
      // Share the preview URL across placements of the same image; revoked on reset.
      objects.push(object);
      selectedId = object.id;
    } else {
      const box = defaultBox(kind);
      const object: Placed = {
        id: `edit-${nextId++}`, kind, page: preview.index,
        left: centered.left, top: centered.top, width: box.width, height: box.height,
        text: '', size: 18, color: selectedShapeColor(), font: 'helvetica',
        filled: kind === 'rect' && filledInput.checked, vertical: box.vertical,
      };
      objects.push(object);
      selectedId = object.id;
    }
    status.textContent = '';
    refresh();
    overlay.querySelector<HTMLElement>(`[data-edit-object="${selectedId}"]`)?.focus();
  }

  function moveSelected(deltaX: number, deltaY: number) {
    const object = selected();
    if (!object || !current) return;
    object.left = clamp(object.left + deltaX);
    object.top = clamp(object.top + deltaY);
    renderOverlay();
    renderList();
    announce();
  }

  function resizeSelected(factor: number) {
    const object = selected();
    if (!object) return;
    if (object.kind === 'text') {
      object.size = Math.min(72, Math.max(8, object.size + (factor > 1 ? 2 : -2)));
      sizeInput.value = String(object.size);
    } else {
      object.width = Math.min(1, Math.max(0.02, object.width * factor));
      if (object.kind === 'image' || object.kind === 'rect' || object.kind === 'cover') {
        object.height = Math.min(1, Math.max(0.01, object.height * factor));
      }
      if (object.kind === 'line' && !object.vertical) object.height = 0.03;
      if (object.kind === 'line' && object.vertical) object.width = 0.03;
    }
    renderOverlay();
    announce();
  }

  function startInlineEdit(id: string) {
    const object = objects.find((candidate) => candidate.id === id);
    if (!object || object.kind !== 'text' || busy) return;
    const node = overlay.querySelector<HTMLElement>(`[data-edit-object="${id}"]`);
    if (!node || node.querySelector('.edit-inline-input')) return;
    selectedId = object.id;
    const inline = document.createElement('input');
    inline.type = 'text';
    inline.className = 'edit-inline-input';
    inline.maxLength = 200;
    inline.value = object.text;
    inline.placeholder = 'Type text…';
    inline.setAttribute('aria-label', 'Edit text in place');
    let committed = false;
    const commit = () => {
      if (committed) return;
      committed = true;
      object.text = inline.value;
      textInput.value = inline.value;
      inline.remove();
      renderOverlay();
      renderList();
      announce();
    };
    inline.addEventListener('input', () => {
      object.text = inline.value;
      textInput.value = inline.value;
      clearResult();
    });
    inline.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' || e.key === 'Escape') commit();
    });
    inline.addEventListener('blur', commit);
    inline.addEventListener('pointerdown', (e) => e.stopPropagation());
    node.append(inline);
    inline.focus();
    inline.select();
  }

  function onObjectDown(event: PointerEvent, id: string) {
    if (busy || !current || !event.isPrimary || event.button !== 0 || drag) return;
    event.preventDefault();
    event.stopPropagation();
    selectedId = id;
    renderOverlay();
    renderList();
    syncControls();
    announce();
    const node = overlay.querySelector<HTMLElement>(`[data-edit-object="${id}"]`);
    const bounds = overlay.getBoundingClientRect();
    overlay.setPointerCapture(event.pointerId);
    drag = {
      pointer: event.pointerId,
      originX: event.clientX,
      originY: event.clientY,
      startX: event.clientX,
      startY: event.clientY,
      width: bounds.width,
      height: bounds.height,
      id,
    };
    node?.focus();
  }

  function onObjectMove(event: PointerEvent) {
    if (drag?.pointer !== event.pointerId) return;
    const object = objects.find((candidate) => candidate.id === drag!.id);
    if (!object) return;
    object.left = clamp(object.left + (event.clientX - drag.originX) / Math.max(1, drag.width));
    object.top = clamp(object.top + (event.clientY - drag.originY) / Math.max(1, drag.height));
    drag.originX = event.clientX;
    drag.originY = event.clientY;
    renderOverlay();
  }

  function onObjectUp(event: PointerEvent) {
    if (drag?.pointer !== event.pointerId) return;
    const finished = drag;
    drag = undefined;
    const moved = Math.hypot(event.clientX - finished.startX, event.clientY - finished.startY);
    renderList();
    announce();
    const now = Date.now();
    if (moved < 5 && lastTap && lastTap.id === finished.id && now - lastTap.at < 500) {
      lastTap = undefined;
      startInlineEdit(finished.id);
      return;
    }
    if (moved < 5) lastTap = { id: finished.id, at: now };
    else lastTap = undefined;
    overlay.querySelector<HTMLElement>(`[data-edit-object="${selectedId}"]`)?.focus();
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

  // A captured drag can end with a click on the overlay. Only a press on
  // the blank sheet should place a new object.
  let pressedPaper = false;
  stage.addEventListener('pointerdown', (event) => {
    pressedPaper = event.target instanceof Element && event.target.classList.contains('edit-overlay');
  }, true);
  stage.addEventListener('click', (event) => {
    if (event.detail && !pressedPaper) return;
    if (busy || !current || event.target !== overlay) return;
    const point = overlayPoint(event);
    placeAt(point.left, point.top);
  });
  stage.addEventListener('keydown', (event) => {
    if (busy || !current) return;
    if ((event.key === 'Enter' || event.key === ' ') && event.target === overlay) {
      event.preventDefault();
      // Keyboard placement lands near the centre, staggered so repeated
      // placements stay selectable.
      const nudge = (objects.length % 5) * 0.04;
      placeAt(0.35 + nudge, 0.4 + nudge);
    }
  });
  stage.addEventListener('pointermove', onObjectMove);
  stage.addEventListener('pointerup', onObjectUp);
  stage.addEventListener('pointercancel', () => { drag = undefined; });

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
    if (!object) return;
    const deltaX = (event.clientX - resizing.originX) / Math.max(1, resizing.width);
    const deltaY = (event.clientY - resizing.originY) / Math.max(1, resizing.height);
    resizing.originX = event.clientX;
    resizing.originY = event.clientY;
    if (object.kind === 'text') {
      object.size = Math.min(72, Math.max(8, Math.round(object.size + (deltaX + deltaY) * 60)));
      sizeInput.value = String(object.size);
    } else {
      object.width = Math.min(1, Math.max(0.02, object.width + deltaX));
      object.height = Math.min(1, Math.max(0.01, object.height + (object.kind === 'line' && !object.vertical ? 0 : deltaY)));
      if (object.kind === 'line') {
        if (object.vertical) object.width = 0.03;
        else object.height = 0.03;
      }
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

  textInput.addEventListener('input', () => {
    const object = selected();
    if (object?.kind === 'text') {
      object.text = textInput.value;
      renderOverlay();
      renderList();
    }
    if (!/^[\u0020-\u007E\u00A0-\u00FF]*$/.test(textInput.value)) {
      error.textContent = 'Use Latin letters, numbers and common punctuation so the text font can draw every character.';
    } else if (error.textContent.startsWith('Use Latin')) {
      error.textContent = '';
    }
  });
  sizeInput.addEventListener('input', () => {
    const object = selected();
    const size = Math.round(Number(sizeInput.value));
    if (object?.kind === 'text' && Number.isFinite(size)) {
      object.size = Math.min(72, Math.max(8, size));
      renderOverlay();
    }
  });
  fontSelect.addEventListener('change', () => {
    const object = selected();
    if (object?.kind === 'text') {
      object.font = fontSelect.value as EditFont;
      renderOverlay();
    }
  });
  for (const input of textColors) {
    input.addEventListener('change', () => {
      const object = selected();
      if (object?.kind === 'text') {
        object.color = selectedTextColor();
        renderOverlay();
      }
    });
  }

  imageChoose.addEventListener('click', () => imagePicker.click());
  imagePicker.addEventListener('change', () => {
    const file = imagePicker.files?.[0];
    imagePicker.value = '';
    if (!file) return;
    if (!file.size || file.size > editContentLimits.imageBytes) {
      fail(`“${file.name}” must be a nonempty PNG or JPEG image no larger than 5 MB.`);
      imageChoose.focus();
      return;
    }
    const mime = /\.png$/i.test(file.name) || file.type === 'image/png'
      ? 'image/png'
      : /\.(jpe?g)$/i.test(file.name) || file.type === 'image/jpeg' ? 'image/jpeg' : undefined;
    if (!mime) {
      fail(`“${file.name}” must be a PNG or JPEG image. Convert it first and try again.`);
      imageChoose.focus();
      return;
    }
    const url = URL.createObjectURL(file);
    const probe = new Image();
    probe.onload = () => {
      const aspect = probe.naturalWidth / Math.max(1, probe.naturalHeight);
      probe.remove();
      void file.arrayBuffer().then((buffer) => {
        if (pendingImage) imageUrls.delete(pendingImage.url);
        pendingImage = { bytes: new Uint8Array(buffer), mime, url, aspect };
        imageUrls.add(url);
        status.textContent = `“${file.name}” is ready — select the preview to place it.`;
        error.textContent = '';
      }).catch(() => {
        URL.revokeObjectURL(url);
        fail(`“${file.name}” could not be read. Try saving a fresh copy.`);
      });
    };
    probe.onerror = () => {
      URL.revokeObjectURL(url);
      probe.remove();
      fail(`“${file.name}” could not be read as an image. Choose a PNG or JPEG file.`);
      imageChoose.focus();
    };
    probe.src = url;
  });

  function reset(keepWorkspace = false) {
    session.abort();
    session = new AbortController();
    drag = undefined;
    resizing = undefined;
    if (current) void current.pdf.close().catch(() => {});
    current = undefined;
    for (const created of imageUrls) URL.revokeObjectURL(created);
    imageUrls.clear();
    pendingImage = undefined;
    objects = [];
    selectedId = undefined;
    dimsCache.clear();
    textInput.value = '';
    sizeInput.value = '18';
    fontSelect.value = 'helvetica';
    kindInputs.forEach((input) => { input.checked = input.value === 'text'; });
    textColors.forEach((input) => { input.checked = input.value === 'black'; });
    shapeColors.forEach((input) => { input.checked = input.value === 'black'; });
    filledInput.checked = false;
    directionSelect.value = 'horizontal';
    syncOptionBlocks();
    if (placedBlock) placedBlock.hidden = true;
    preview.set();
    overlay.replaceChildren();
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
    if (file.size > editContentLimits.bytes) {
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
      const pdf = await openLocalPdf(file, { signal, maxPages: editContentLimits.pages });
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
        size: async (index) => {
          await ensureDims(index);
          return dimsCache.get(index);
        },
        render: (index, scale, request) =>
          pdf.renderPage(index + 1, { scale, maxSide: 4_000, maxPixels: 16_000_000, signal: request }),
      });
      await ensureDims(0);
      renderOverlay();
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
    const snapshot: PageEditObject[] = objects.map((object) => {
      if (object.kind === 'text') {
        return { kind: 'text', page: object.page + 1, left: object.left, top: object.top, text: object.text, size: object.size, color: object.color, font: object.font };
      }
      if (object.kind === 'cover') {
        return { kind: 'cover', page: object.page + 1, left: object.left, top: object.top, width: object.width, height: object.height };
      }
      if (object.kind === 'image') {
        return { kind: 'image', page: object.page + 1, left: object.left, top: object.top, width: object.width, bytes: object.imageBytes!, mime: object.imageMime! };
      }
      return { kind: object.kind, page: object.page + 1, left: object.left, top: object.top, width: object.width, height: object.height, color: object.color, filled: object.filled, vertical: object.vertical };
    });
    clearResult();
    setBusy(true);
    error.textContent = '';
    status.textContent = 'Saving…';
    try {
      const { applyEdits } = await import('./edit-content');
      const outputs = await applyEdits(file, snapshot, signal);
      if (signal.aborted) return;
      const [output] = outputs;
      url = URL.createObjectURL(output.blob);
      download.href = url;
      download.download = output.filename;
      download.textContent = 'Download PDF';
      download.title = output.filename;
      summary.textContent = `${objects.length} ${objects.length === 1 ? 'edit' : 'edits'} · ${fileSize(output.blob.size, locale)}`;
      exportActions.setResult(output.blob, output.filename);
      result.hidden = false;
      status.textContent = '';
      result.scrollIntoView({ block: 'nearest' });
      download.focus();
    } catch (cause) {
      if (!signal.aborted) fail(cause instanceof ToolError ? cause.message : 'This PDF could not be edited.');
    } finally {
      if (!signal.aborted) setBusy(false);
    }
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
