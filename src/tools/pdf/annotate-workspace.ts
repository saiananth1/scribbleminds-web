import { stampLayout, fitRegion, noteLayout, textUnits } from './page-layout';
import { addLine, textLayer } from './preview-text';
import {
  annotationTextLayout,
  noteTextColor,
  standardFontFor,
  annotateLimits,
  type AnnotationColor,
  type PagePlanItem,
  type TextAnnotation,
  type ImageAnnotation,
  type PageAnnotation,
} from './annotate-content';
import { attachEditorExportActions } from './editor-export-actions';
import { ToolError } from '../types';
import type { LocalPdf } from './local-pdf';
import { attachAnnotationPreview } from './annotation-preview';
import { fileSize } from '../../i18n';
import type { Locale } from '../../i18n';

type Kind =
  | 'highlight'
  | 'ink'
  | 'note'
  | 'rect'
  | 'ellipse'
  | 'arrow'
  | 'text'
  | 'image'
  | 'redact'
  | 'underline'
  | 'strikethrough'
  | 'squiggle'
  | 'line'
  | 'checkmark'
  | 'cross';

interface Placed {
  angle?: number;
  opacity?: number;
  font?: TextAnnotation['font'];
  fontSize?: number;
  bold?: boolean;
  align?: TextAnnotation['align'];
  fillColor?: AnnotationColor;
  image?: Pick<ImageAnnotation, 'bytes' | 'mime'> & { src: string; ratio: number };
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
  text: 'Text',
  image: 'Image',
  redact: 'Redaction',
  underline: 'Underline',
  strikethrough: 'Strikethrough',
  squiggle: 'Squiggle',
  line: 'Line',
  checkmark: 'Checkmark',
  cross: 'Cross',
};

const inkCss: Record<AnnotationColor, string> = {
  yellow: '#ffe659',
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
  const stage = root.querySelector<HTMLElement>('[data-stage]')!;
  let overlay = root.querySelector<HTMLElement>('[data-overlay]')!;
  let svg = root.querySelector<SVGSVGElement>('[data-svg]')!;
  const position = root.querySelector<HTMLElement>('[data-annotation-position]')!;
  const panel = root.querySelector<HTMLElement>('.edit-panel')!;
  const objectsList = root.querySelector<HTMLUListElement>('[data-annotations]')!;
  const noteInput = root.querySelector<HTMLTextAreaElement>('[data-note]')!;
  const strokeSelect = root.querySelector<HTMLSelectElement>('[data-stroke]')!;
  const filledInput = root.querySelector<HTMLInputElement>('[data-filled]')!;
  const flattenInput = root.querySelector<HTMLInputElement>('[data-flatten]')!;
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
  const colorInputs = [...root.querySelectorAll<HTMLInputElement>('input[data-color]')];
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
  let current: { file: File; pdf: LocalPdf } | undefined;
  let session = new AbortController();
  let objects: Placed[] = [];
  let selectedId: string | undefined;
  let editingId: string | undefined;
  let url: string | undefined;
  let busy = false;
  let drag:
    | {
        pointer: number;
        startX: number;
        startY: number;
        originX: number;
        originY: number;
        width: number;
        height: number;
        id: string;
        moved: boolean;
        wasSelected: boolean;
      }
    | undefined;
  let resizing: { pointer: number; originX: number; originY: number; width: number; height: number } | undefined;
  let stroke: { pointer: number; id: string; points: { x: number; y: number }[] } | undefined;
  const dimsCache = new Map<number, { width: number; height: number }>();

  const supportsText = (kind: Kind) =>
    kind === 'text' || kind === 'note' || kind === 'highlight' || kind === 'rect' || kind === 'ellipse';
  const boxTextColor = (object: Placed) => {
    if (object.kind === 'note') return cssColor(noteTextColor(object.color));
    return object.kind === 'text'
      ? cssColor(object.color)
      : object.filled && (object.kind === 'rect' || object.kind === 'ellipse') && object.color !== 'yellow'
        ? '#ffffff'
        : inkCss.black;
  };

  function paintSheet(sheet: HTMLElement, index: number) {
    const layer = sheet.querySelector<HTMLElement>('.edit-overlay')!;
    if (layer === overlay && editingId) return;
    renderOverlay(index, layer);
    renderInk(index, layer, sheet.querySelector<SVGSVGElement>('[data-svg]')!);
  }

  const preview = attachAnnotationPreview(root, (sheet) => {
    if (editingId) stopEditing(false);
    overlay = sheet.querySelector<HTMLElement>('[data-overlay]')!;
    svg = sheet.querySelector<SVGSVGElement>('[data-svg]')!;
    sheet.append(...grips, resizeHandle);
    if (selected()?.page !== preview.index) {
      if (selected()?.kind === 'note') noteInput.value = '';
      selectedId = undefined;
    }
    positionResizeHandle();
    syncPage();
    announce();
  }, paintSheet, () => !!(drag || stroke || resizing || hand || busy));

  const mode = () => kindInputs.find((input) => input.checked)?.value ?? 'highlight';
  const selectedKind = () => (mode() === 'marker' ? 'ink' : mode()) as Kind;
  const cssColor = (color: AnnotationColor) => inkCss[color] ?? color;

  const selectedColor = () =>
    customColor ?? ((colorInputs.find((input) => input.checked)?.value ?? 'yellow') as AnnotationColor);
  const selected = () => objects.find((object) => object.id === selectedId);

  async function ensureDims(index: number) {
    if (!current || dimsCache.has(index)) return;
    const source = current;
    try {
      const plan = pages[index];
      const dims = await pageDimensions(source.pdf, plan);
      if (pages[index] !== plan) return;
      if (source === current) dimsCache.set(index, dims);
    } catch {
      // The page preview reports rendering failures.
    }
  }

  function inkPath(points: { x: number; y: number }[]) {
    return points
      .map((point, index) => `${index ? 'L' : 'M'}${(point.x * 100).toFixed(2)} ${(point.y * 100).toFixed(2)}`)
      .join(' ');
  }

  function renderInk(pageIndex = preview.index, layer = overlay, ink = svg) {
    ink.setAttribute('viewBox', '0 0 100 100');
    ink.setAttribute('preserveAspectRatio', 'none');
    ink.replaceChildren(
      ...objects
        .filter((object) => object.kind === 'ink' && object.page === pageIndex)
        .map((object) => {
          const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          path.setAttribute('d', inkPath(object.points));
          path.setAttribute('fill', 'none');
          path.setAttribute('stroke', cssColor(object.color));

          path.setAttribute('stroke-linecap', 'round');
          path.setAttribute('stroke-linejoin', 'round');
          path.setAttribute('vector-effect', 'non-scaling-stroke');
          path.dataset.inkOf = object.id;
          path.setAttribute('stroke-opacity', String(object.opacity ?? 1));
          path.setAttribute(
            'stroke-width',
            String((object.size * layer.clientWidth) / (dimsCache.get(pageIndex)?.width || 600)),
          );
          return path;
        }),
    );
  }

  function describe(object: Placed, index: number) {
    const total = pages.length;
    const extra = supportsText(object.kind) && object.text.trim() ? ` — “${object.text.trim().slice(0, 40)}”` : '';
    const where =
      object.kind === 'ink'
        ? `page ${object.page + 1} of ${total}`
        : `at left ${pct(object.left)}%, top ${pct(object.top)}%, page ${object.page + 1} of ${total}`;
    return `${kindLabels[object.kind]} ${index + 1} ${where}${extra}.`;
  }

  function announce() {
    if (!current) {
      position.textContent = '';
      return;
    }
    syncPanel();
    const object = selected();
    objectsList.querySelector('[aria-current]')?.removeAttribute('aria-current');
    if (object) objectsList.children[objects.indexOf(object)]?.firstElementChild?.setAttribute('aria-current', 'true');
    if (object) position.textContent = describe(object, objects.indexOf(object));
    else if (objects.length)
      position.textContent = `${objects.length} ${objects.length === 1 ? 'annotation' : 'annotations'} placed. Select one to move it.`;
    else position.textContent = `No annotations yet on page ${preview.index + 1} of ${pages.length}.`;
  }

  function startEditing(id: string, initialChar?: string) {
    const object = objects.find((candidate) => candidate.id === id);
    if (!object || !supportsText(object.kind) || busy || !current) return;
    selectedId = id;
    editingId = id;
    if (initialChar !== undefined && object.text.length < annotateLimits.noteLength) {
      object.text += initialChar;
      if (object.kind === 'note') noteInput.value = object.text;
      clearResult();
    } else if (object.kind === 'note') {
      noteInput.value = object.text;
    }
    renderOverlay();
    renderInk();
    renderList();
    announce();
    const editor = overlay.querySelector<HTMLTextAreaElement>(`[data-annotation="${id}"] [data-inline-editor]`);
    if (editor) {
      editor.focus({ preventScroll: true });
      const end = editor.value.length;
      editor.setSelectionRange(end, end);
    }
  }

  function stopEditing(refocusBox = false) {
    if (!editingId) return;
    const previous = editingId;
    editingId = undefined;
    renderOverlay();
    renderList();
    announce();
    if (history[cursor]?.items.find((o) => o.id === previous)?.text !== selected()?.text) record();
    if (refocusBox) {
      overlay.querySelector<HTMLElement>(`[data-annotation="${previous}"]`)?.focus({ preventScroll: true });
    }
  }

  function appendStaticText(
    node: HTMLElement,
    object: Placed,
    dims: { width: number; height: number },
    layout: ReturnType<typeof noteLayout>,
  ) {
    node.style.fontFamily = 'Helvetica, Arial, sans-serif';
    node.style.color = boxTextColor(object);
    const layer = textLayer({ width: object.width * dims.width, height: object.height * dims.height });
    layout.lines.forEach((line, index) => {
      if (!line) return;
      addLine(
        layer,
        line,
        layout.pad,
        layout.pad + layout.size + index * layout.lineHeight,
        layout.size,
        textUnits(line) * layout.size,
      );
    });
    node.append(layer);
  }

  function renderOverlay(pageIndex = preview.index, layer = overlay) {
    const dims = dimsCache.get(pageIndex);
    if (!dims) {
      if (layer === overlay) resizeHandle.hidden = true;
      return layer.replaceChildren();
    }
    const hadFocus =
      layer.contains(document.activeElement) && !(document.activeElement instanceof HTMLTextAreaElement);
    const scale = (layer.clientWidth || dims.width) / Math.max(1, dims.width);
    layer.replaceChildren(
      ...objects
        .filter((object) => object.page === pageIndex && object.kind !== 'ink')
        .map((object) => {
          const isEditing = editingId === object.id && supportsText(object.kind);
          if (object.kind === 'note' || isEditing || (supportsText(object.kind) && object.text.trim())) {
            object.width = Math.max(0.08, object.width);
          }
          const displayText = object.text.trim() ? object.text : object.kind === 'note' ? 'Empty note' : '';
          const textBoxLayout =
            displayText || isEditing ? noteLayout(dims, Math.max(0.08, object.width), displayText || 'M') : undefined;
          const face = standardFontFor(object.font, object.bold);
          const formatted =
            object.kind === 'text'
              ? annotationTextLayout(dims, object.width, displayText.trim() || 'M', face, object.fontSize)
              : undefined;
          if (formatted || textBoxLayout)
            object.height = Math.max(object.height, formatted?.minHeight ?? textBoxLayout!.height);
          Object.assign(object, fitRegion(object));
          if (object.kind === 'redact') object.angle = 0;
          if (object.angle) {
            const rad = (object.angle * Math.PI) / 180;
            const c = Math.abs(Math.cos(rad)),
              s = Math.abs(Math.sin(rad));
            const w = object.width * dims.width,
              h = object.height * dims.height;
            const rw = w * c + h * s,
              rh = h * c + w * s;
            const factor = Math.min(1, dims.width / rw, dims.height / rh);
            object.width *= factor;
            object.height *= factor;
            const dx = Math.max(0, ((rw - w) * factor) / (2 * dims.width));
            const dy = Math.max(0, ((rh - h) * factor) / (2 * dims.height));
            object.left = Math.max(dx, Math.min(1 - object.width - dx, object.left));
            object.top = Math.max(dy, Math.min(1 - object.height - dy, object.top));
          }
          const node = document.createElement('div');
          if (object.angle) node.style.transform = 'rotate(' + object.angle + 'deg)';
          node.className = 'annotation-object';
          node.dataset.annotation = object.id;
          node.dataset.kind = object.kind;
          node.dataset.size =
            object.kind === 'note'
              ? String(object.text.trim().length || 0)
              : String(Math.round((object.kind === 'highlight' ? object.height : object.width) * 1000));
          node.tabIndex = 0;
          node.setAttribute('role', 'button');
          node.setAttribute(
            'aria-label',
            `${describe(object, objects.indexOf(object))} Press arrow keys to move, plus and minus to resize, Enter to type inside, Delete to remove.`,
          );
          if (object.id === selectedId) node.toggleAttribute('data-selected', true);
          if (isEditing) node.toggleAttribute('data-editing', true);
          node.style.left = `${object.left * 100}%`;
          node.style.top = `${object.top * 100}%`;
          node.style.width = object.width * 100 + '%';
          node.style.height = object.height * 100 + '%';
          node.style.opacity = String(object.opacity ?? 1);
          const color = cssColor(object.color);
          if (object.kind === 'text') {
            node.style.background = object.filled ? (object.fillColor ?? 'white') : 'transparent';
            node.style.fontFamily =
              object.font === 'times'
                ? 'Times New Roman'
                : object.font === 'courier'
                  ? 'Courier New'
                  : 'Helvetica, Arial, sans-serif';
            node.style.fontWeight = object.bold ? 'bold' : 'normal';
            node.style.textAlign = object.align ?? 'left';
            node.style.fontSize = formatted!.size * scale + 'px';
            node.style.color = color;
            node.style.lineHeight = '1.35';
            node.style.whiteSpace = 'pre-wrap';
            node.style.overflowWrap = 'anywhere';
            if (!isEditing) {
              const layout = formatted!;
              const width = object.width * dims.width;
              const layer = textLayer({ width, height: object.height * dims.height });
              if (object.text.trim())
                layout.lines.forEach((line, i) => {
                  if (!line) return;
                  const length = textUnits(line, face) * layout.size;
                  const x =
                    object.align === 'center'
                      ? (width - length) / 2
                      : object.align === 'right'
                        ? width - layout.pad - length
                        : layout.pad;
                  addLine(layer, line, x, layout.pad + layout.size + i * layout.lineHeight, layout.size, length);
                });
              node.append(layer);
            }
          } else if (object.kind === 'image') {
            const img = new Image();
            img.src = object.image!.src;
            img.draggable = false;
            img.style.cssText = 'width:100%;height:100%;pointer-events:none';
            node.append(img);
          } else if (object.kind === 'redact') {
            node.style.background = 'black';
            node.style.opacity = '1';
            node.style.zIndex = '1';
          } else if (object.kind === 'highlight') {
            node.style.width = `${object.width * 100}%`;
            node.style.height = `${object.height * 100}%`;
            node.style.background = color;
            node.style.opacity = isEditing ? '1' : String(object.opacity ?? 0.45);
            node.style.padding = '0';
          } else if (object.kind === 'note') {
            node.style.width = `${object.width * 100}%`;
            node.style.height = `${object.height * 100}%`;
            node.style.background = color;
            node.style.boxShadow = `inset 0 0 0 1px ${boxTextColor(object)}33`;
          } else if (object.kind === 'rect') {
            node.style.width = `${object.width * 100}%`;
            node.style.height = `${object.height * 100}%`;
            node.style.padding = '0';
            node.style.background = object.filled ? cssColor(object.color) : 'transparent';
            if (!object.filled) node.style.border = `${object.size * scale}px solid ${cssColor(object.color)}`;
          } else if (object.kind === 'ellipse') {
            node.style.width = `${object.width * 100}%`;
            node.style.height = `${object.height * 100}%`;
            node.style.padding = '0';
            node.style.borderRadius = '50%';
            node.style.background = object.filled ? cssColor(object.color) : 'transparent';
            if (!object.filled) node.style.border = `${object.size * scale}px solid ${cssColor(object.color)}`;
          } else {
            node.style.width = `${object.width * 100}%`;
            node.style.height = `${object.height * 100}%`;
            node.style.padding = '0';
            const bar = document.createElement('span');
            if (object.kind === 'checkmark' || object.kind === 'cross') {
              const mark = textLayer({ width: 100, height: 100 });
              mark.setAttribute('preserveAspectRatio', 'none');
              const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
              path.setAttribute('d', object.kind === 'cross' ? 'M5 5L95 95M95 5L5 95' : 'M5 50L36 90L95 8');
              path.setAttribute('stroke', color);
              path.setAttribute('stroke-width', String(object.size * scale));
              path.setAttribute('vector-effect', 'non-scaling-stroke');
              path.setAttribute('fill', 'none');
              mark.append(path);
              node.append(mark);
            } else {
              bar.style.position = 'absolute';
              bar.style.inset = '50% 0 auto 0';
              bar.style.blockSize = '3px';
              bar.style.transform = 'translateY(-50%)';
              bar.style.background = cssColor(object.color);
              const head = document.createElement('span');
              head.style.position = 'absolute';
              head.style.inset = '50% 0 auto auto';
              head.style.inlineSize = '0';
              head.style.blockSize = '0';
              head.style.transform = 'translateY(-50%)';
              head.style.borderBlock = '7px solid transparent';
              head.style.borderInlineStart = `11px solid ${cssColor(object.color)}`;
              bar.style.blockSize = object.size * scale + 'px';
              if (object.kind === 'underline' || object.kind === 'squiggle') {
                bar.style.inset = 'auto 0 0';
                bar.style.transform = 'none';
              }
              if (object.kind === 'squiggle') {
                bar.style.background = 'none';
                bar.style.borderBottom = object.size * scale + 'px wavy ' + color;
              }
              node.append(bar);
              if (object.kind === 'arrow') node.append(head);
            }
          }
          if (isEditing && textBoxLayout) {
            const editor = document.createElement('textarea');
            editor.className = 'annotation-editor';
            editor.dataset.inlineEditor = '';
            editor.maxLength = annotateLimits.noteLength;
            editor.placeholder = object.kind === 'note' ? 'Type note…' : 'Type text…';
            editor.setAttribute('aria-label', `Edit text for ${kindLabels[object.kind]}`);
            editor.value = object.text;
            editor.style.fontSize = `${Math.max(11, textBoxLayout.size * scale)}px`;
            editor.style.lineHeight = '1.35';
            editor.style.padding = `${Math.max(2, textBoxLayout.pad * scale)}px`;
            editor.style.color = boxTextColor(object);
            if (object.kind === 'text') {
              editor.style.font = 'inherit';
              editor.style.textAlign = 'inherit';
              editor.style.padding = 6 * scale + 'px';
            }
            editor.addEventListener('pointerdown', (event) => event.stopPropagation());
            editor.addEventListener('click', (event) => event.stopPropagation());
            editor.addEventListener('keydown', (event) => {
              event.stopPropagation();
              if (event.key === 'Escape') {
                event.preventDefault();
                stopEditing(true);
              }
            });
            editor.addEventListener('input', () => {
              object.text = editor.value;
              if (object.kind === 'note') noteInput.value = editor.value;
              node.dataset.size =
                object.kind === 'note'
                  ? String(object.text.trim().length || 0)
                  : String(Math.round((object.kind === 'highlight' ? object.height : object.width) * 1000));
              const nextLayout =
                object.kind === 'text'
                  ? {
                      height: annotationTextLayout(dims, object.width, object.text || 'M', face, object.fontSize)
                        .minHeight,
                    }
                  : noteLayout(dims, Math.max(0.08, object.width), object.text || 'M');
              if (nextLayout.height > object.height) {
                object.height = nextLayout.height;
                Object.assign(object, fitRegion(object));
                node.style.top = `${object.top * 100}%`;
                node.style.height = `${object.height * 100}%`;
                if (layer === overlay) positionResizeHandle();
              }
              clearResult();
              if (editor.value.length > annotateLimits.noteLength) {
                error.textContent = `Keep notes to ${annotateLimits.noteLength} characters.`;
              } else if (error.textContent.startsWith('Keep notes') || error.textContent.includes('has no text')) {
                error.textContent = '';
              }
            });
            editor.addEventListener('blur', () => {
              if (editingId === object.id) stopEditing(false);
            });
            node.append(editor);
          } else if (object.kind !== 'text' && textBoxLayout && displayText) {
            appendStaticText(node, object, dims, textBoxLayout);
          }
          node.addEventListener('pointerdown', (event) => onObjectDown(event, object.id));
          node.addEventListener('dblclick', (event) => {
            event.preventDefault();
            event.stopPropagation();
            startEditing(object.id);
          });
          node.addEventListener('keydown', (event) => onObjectKey(event, object.id));
          node.addEventListener('focus', () => {
            if (selectedId !== object.id) {
              selectedId = object.id;
              if (object.kind === 'note') noteInput.value = object.text;
              renderOverlay();
              renderInk();
              renderList();
              announce();
            }
          });
          return node;
        }),
    );
    // Ink strokes are SVG paths without pointer targets; expose each stroke
    // as a focusable chip so it stays keyboard-operable and deletable.
    for (const object of objects.filter((item) => item.kind === 'ink' && item.page === pageIndex)) {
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
      const bounds = fitRegion({
        ...stroke,
        width: Math.max(0.04, stroke.width),
        height: Math.max(0.03, stroke.height),
      });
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
      layer.append(chip);
    }
    if (layer === overlay) positionResizeHandle();
    renderWatermark(dims, layer);
    if (hadFocus && selectedId && !editingId) {
      layer.querySelector<HTMLElement>(`[data-annotation="${selectedId}"]`)?.focus({ preventScroll: true });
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
    for (const grip of grips) grip.hidden = true;
    if (!object || object.page !== preview.index || object.kind === 'ink') {
      resizeHandle.hidden = true;
      return;
    }
    if (!editingId && !object.angle) {
      for (const grip of grips) {
        const dir = grip.dataset.direction!;
        grip.hidden = false;
        grip.style.left =
          100 * (object.left + object.width * (dir.includes('w') ? 0 : dir.includes('e') ? 1 : 0.5)) + '%';
        grip.style.top =
          100 * (object.top + object.height * (dir.includes('n') ? 0 : dir.includes('s') ? 1 : 0.5)) + '%';
      }
    }
    resizeHandle.hidden = false;
    resizeHandle.style.left = `clamp(var(--touch) / 2, ${(object.left + object.width) * 100}%, 100% - var(--touch) / 2)`;
    resizeHandle.style.top = `clamp(var(--touch) / 2, ${(object.top + object.height) * 100}%, 100% - var(--touch) / 2)`;
  }

  function renderList() {
    objectsList.replaceChildren(
      ...objects.map((object, index) => {
        const item = document.createElement('li');
        const name = `${kindLabels[object.kind]} ${index + 1}`;
        const label = document.createElement('span');
        label.textContent = name;
        const location = document.createElement('small');
        location.textContent = `Page ${object.page + 1}`;
        const select = document.createElement('button');
        select.type = 'button';
        select.className = 'annotation-select';
        select.title = `Select ${name} on page ${object.page + 1}`;
        select.setAttribute('aria-label', select.title);
        if (object.id === selectedId) select.setAttribute('aria-current', 'true');
        const icon = kindInputs.find(input => input.value === object.kind)?.nextElementSibling;
        if (icon) select.append(icon.cloneNode(true));
        select.append(label, location);
        select.addEventListener('click', () => {
          const rowOffset = select.getBoundingClientRect().top - panel.getBoundingClientRect().top;
          editingId = undefined;
          selectedId = object.id;
          if (object.kind === 'note') noteInput.value = object.text;
          if (object.page !== preview.index) preview.go(object.page);
          renderOverlay();
          renderInk();
          announce();
          // Different annotations reveal different controls above the list.
          // Keep the clicked row anchored while revealing the mark in the PDF.
          const mark = overlay.querySelector<HTMLElement>(`[data-annotation="${object.id}"]`);
          mark?.focus({ preventScroll: true });
          mark?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          panel.scrollTop += select.getBoundingClientRect().top - panel.getBoundingClientRect().top - rowOffset;
        });
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'annotation-delete';
        remove.title = `Delete ${name}`;
        remove.setAttribute('aria-label', remove.title);
        remove.append(command('Delete').querySelector('svg')!.cloneNode(true));
        remove.disabled = busy;
        remove.addEventListener('click', () => {
          removeObject(object.id);
          const next = objectsList.children[Math.min(index, objects.length - 1)];
          (next?.querySelector('button') ?? save).focus({ preventScroll: true });
        });
        item.append(select, remove);
        return item;
      }),
    );
  }

  function refresh() {
    renderOverlay();
    renderInk();
    renderList();
    announce();
    clearResult();
    record();
    error.textContent = '';
  }

  function clearResult() {
    if (url) URL.revokeObjectURL(url);
    url = undefined;
    exportActions.clear();
    if (!result.hidden) status.textContent = '';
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
    panel.inert = value;
    stage.inert = value;
    save.disabled = value;
    replace.disabled = value;
    save.textContent = value ? 'Saving…' : 'Save PDF';
  }

  function removeObject(id: string) {
    const index = objects.findIndex((object) => object.id === id);
    if (index < 0) return;
    const [removed] = objects.splice(index, 1);
    if (removed.page !== preview.index) {
      const sheet = stage.querySelector<HTMLElement>(`[data-page-index="${removed.page}"]`);
      if (sheet) paintSheet(sheet, removed.page);
    }
    if (selectedId === id) selectedId = undefined;
    if (editingId === id) editingId = undefined;
    status.textContent = `${kindLabels[removed.kind]} removed. ${objects.length} ${objects.length === 1 ? 'annotation' : 'annotations'} left.`;
    refresh();
  }

  function defaultBox(kind: Kind): Pick<Placed, 'width' | 'height'> {
    if (kind === 'checkmark' || kind === 'cross') return { width: 0.07, height: 0.05 };
    if (kind === 'underline' || kind === 'strikethrough' || kind === 'squiggle' || kind === 'line')
      return { width: 0.3, height: 0.03 };
    if (kind === 'highlight') return { width: 0.4, height: 0.035 };
    if (kind === 'rect' || kind === 'ellipse') return { width: 0.35, height: 0.15 };
    if (kind === 'arrow') return { width: 0.3, height: 0.04 };
    return { width: 0.3, height: 0.08 };
  }

  function placeAt(left: number, top: number) {
    if (!current || busy) return;
    if (objects.length >= annotateLimits.objects) {
      fail(`Keep annotations to ${annotateLimits.objects} items or fewer. Delete one before adding another.`);
      return;
    }
    const kind = selectedKind();
    if (mode() === 'select') {
      selectedId = undefined;
      refresh();
      return;
    }
    if (['ink', 'eraser', 'pan'].includes(kind)) return;
    if (kind === 'image' && !image) return fail('Choose a PNG or JPEG first.');
    const centered = { left: clamp(left), top: clamp(top) };
    const box = defaultBox(kind);
    if (kind === 'image' && image) {
      const dims = dimsCache.get(preview.index)!;
      box.height = Math.min(0.6, (box.width * dims.width) / (dims.height * image.ratio));
      box.width = (box.height * dims.height * image.ratio) / dims.width;
    }
    const object: Placed = {
      id: `annotation-${nextId++}`,
      kind,
      page: preview.index,
      left: centered.left,
      top: centered.top,
      width: box.width,
      height: box.height,
      text: kind === 'note' ? noteInput.value : '',
      color: selectedColor(),
      size: Math.min(12, Math.max(1, Number(strokeSelect.value) || 2)),
      ...styleValues(),
      image: kind === 'image' ? image : undefined,
      filled:
        kind === 'text' ? style('filled').checked : (kind === 'rect' || kind === 'ellipse') && filledInput.checked,
      points: [],
    };
    objects.push(object);
    selectedId = object.id;
    status.textContent = '';
    if ((kind === 'note' && !object.text) || kind === 'text') {
      error.textContent = '';
      clearResult();
      startEditing(object.id);
      return;
    }
    refresh();
    overlay.querySelector<HTMLElement>(`[data-annotation="${object.id}"]`)?.focus();
  }

  function moveSelected(deltaX: number, deltaY: number) {
    const object = selected();
    if (!object || !current || object.kind === 'ink') return;
    object.left = clamp(object.left + deltaX);
    object.top = clamp(object.top + deltaY);
    refresh();
  }

  function resizeSelected(factor: number) {
    const object = selected();
    if (!object || object.kind === 'ink') return;
    object.width = Math.min(1, Math.max(0.02, object.width * factor));
    if (object.kind !== 'arrow') {
      object.height = Math.min(1, Math.max(0.01, object.height * factor));
    }
    refresh();
  }

  function onObjectDown(event: PointerEvent, id: string) {
    if (busy || !current || !event.isPrimary || event.button !== 0 || drag) return;
    if (editingId === id) return;
    event.preventDefault();
    event.stopPropagation();
    if (editingId) editingId = undefined;
    const panelTop = panel.scrollTop;
    const wasSelected = selectedId === id;
    selectedId = id;
    const target = objects.find((candidate) => candidate.id === id);
    if (target?.kind === 'note') noteInput.value = target.text;
    renderOverlay();
    renderInk();
    announce();
    const node = overlay.querySelector<HTMLElement>(`[data-annotation="${id}"]`);
    const bounds = overlay.getBoundingClientRect();
    overlay.setPointerCapture(event.pointerId);
    drag = {
      pointer: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: event.clientX,
      originY: event.clientY,
      width: bounds.width,
      height: bounds.height,
      id,
      moved: false,
      wasSelected,
    };
    node?.focus({ preventScroll: true });
    panel.scrollTop = panelTop;
  }

  function onObjectMove(event: PointerEvent) {
    if (drag?.pointer !== event.pointerId) return;
    const object = objects.find((candidate) => candidate.id === drag!.id);
    if (!object || object.kind === 'ink') return;
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 4) return;
    drag.moved = true;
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
    const object = objects.find((candidate) => candidate.id === finished.id);
    if (!finished.moved && object && supportsText(object.kind) && (finished.wasSelected || object.kind === 'note')) {
      startEditing(object.id);
      return;
    }
    announce();
    if (finished.moved) {
      clearResult();
      record();
    }
    overlay.querySelector<HTMLElement>(`[data-annotation="${selectedId}"]`)?.focus({ preventScroll: true });
  }

  function onObjectKey(event: KeyboardEvent, id: string) {
    if (editingId === id) return;
    if (id !== selectedId) selectedId = id;
    const object = objects.find((candidate) => candidate.id === id);
    const step = event.shiftKey ? 0.05 : 0.01;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      moveSelected(-step, 0);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      moveSelected(step, 0);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveSelected(0, -step);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveSelected(0, step);
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      resizeSelected(1.15);
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      resizeSelected(1 / 1.15);
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      if (event.target instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)) return;
      event.preventDefault();
      removeObject(id);
    } else if (object && supportsText(object.kind) && (event.key === 'Enter' || event.key === 'F2')) {
      event.preventDefault();
      startEditing(id);
    } else if (
      object &&
      supportsText(object.kind) &&
      event.key.length === 1 &&
      event.key !== ' ' &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      event.preventDefault();
      startEditing(id, event.key);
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
      live.setAttribute('stroke', cssColor(selectedColor()));
      live.setAttribute(
        'stroke-width',
        String((+strokeSelect.value * overlay.clientWidth) / (dimsCache.get(preview.index)?.width || 600)),
      );
      live.setAttribute('stroke-opacity', String(+style('opacity').value / 100));
      live.setAttribute('vector-effect', 'non-scaling-stroke');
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
      id: finished.id,
      kind: 'ink',
      page: preview.index,
      left: 0,
      top: 0,
      width: 0,
      height: 0,
      text: '',
      color: selectedColor(),
      size: Math.min(12, Math.max(1, Number(strokeSelect.value) || 2)),
      filled: false,
      opacity: Number(style('opacity').value) / 100,
      points: finished.points,
    };
    objects.push(object);
    selectedId = object.id;
    status.textContent = '';
    refresh();
    overlay.querySelector<HTMLElement>(`[data-annotation="${object.id}"]`)?.focus();
  }

  stage.addEventListener('pointerdown', (event) => {
    if (busy || !current || !event.isPrimary || event.button !== 0) return;
    if (event.target !== overlay) return;
    if (selectedKind() === 'ink') {
      try {
        overlay.setPointerCapture(event.pointerId);
      } catch {
        /* no-op */
      }
      beginStroke(event);
    }
  });
  stage.addEventListener('pointermove', (event) => {
    if (stroke) extendStroke(event);
    else onObjectMove(event);
  });
  stage.addEventListener('pointerup', (event) => {
    if (stroke) commitStroke(event);
    else onObjectUp(event);
  });
  stage.addEventListener('pointercancel', () => {
    stroke = undefined;
    drag = undefined;
    svg.querySelector('[data-live-stroke]')?.remove();
  });
  // A captured drag can end with a click on the overlay. Only a press on
  // the blank sheet should place a new object.
  let pressedPaper = false;
  let dismissedEdit = false;
  stage.addEventListener(
    'pointerdown',
    (event) => {
      pressedPaper = event.target === overlay;
      if (pressedPaper && editingId) {
        dismissedEdit = true;
        stopEditing(false);
      } else {
        dismissedEdit = false;
      }
    },
    true,
  );
  stage.addEventListener('click', (event) => {
    if (dismissedEdit) {
      dismissedEdit = false;
      return;
    }
    if (event.detail && !pressedPaper) return;
    if (busy || !current || event.target !== overlay || selectedKind() === 'ink') return;
    const point = overlayPoint(event);
    placeAt(point.left, point.top);
  });
  const shapes = root.querySelector<HTMLDetailsElement>('[data-shapes]')!;
  function closeShapes() {
    if (shapes.open && shapes.contains(document.activeElement)) shapes.querySelector('summary')?.focus();
    shapes.open = false;
  }
  shapes.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeShapes();
  });
  kindInputs.forEach((input) => {
    input.addEventListener('change', () => {
      field('shape-name').textContent = shapes.contains(input) ? kindLabels[selectedKind()] : '';
      closeShapes();
      if (editingId) stopEditing(false);
      selectedId = undefined;
      customColor = undefined;
      const kind = mode();
      field('custom-color').value = ['marker', 'highlight', 'note'].includes(kind) ? inkCss.yellow : inkCss.black;
      style('angle').value = '0';
      style('opacity').value = kind === 'marker' ? '35' : kind === 'highlight' ? '45' : '100';
      strokeSelect.value = kind === 'marker' ? '8' : '2';
      colorInputs.forEach(
        (el) => (el.checked = el.value === (['marker', 'highlight', 'note'].includes(kind) ? 'yellow' : 'black')),
      );
      stage.dataset.mode = selectedKind();
      renderOverlay();
      renderInk();
      announce();
    });
  });
  stage.addEventListener('keydown', (event) => {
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

  const grips = ['nw', 'n', 'ne', 'e', 's', 'sw', 'w'].map((dir) => {
    const grip = document.createElement('span');
    grip.dataset.direction = dir;
    grip.className = 'annotation-grip';
    grip.hidden = true;
    grip.style.cursor = dir + '-resize';
    resizeHandle.before(grip);
    return grip;
  });
  for (const handle of [...grips, resizeHandle]) {
    handle.addEventListener('pointerdown', (event) => {
      const object = selected();
      if (busy || !object || !event.isPrimary || event.button !== 0 || resizing) return;
      event.preventDefault();
      event.stopPropagation();
      if (editingId) stopEditing(false);
      handle.setPointerCapture(event.pointerId);
      const bounds = overlay.getBoundingClientRect();
      resizing = {
        pointer: event.pointerId,
        originX: event.clientX,
        originY: event.clientY,
        width: bounds.width,
        height: bounds.height,
      };
    });
    handle.addEventListener('pointermove', (event) => {
      if (resizing?.pointer !== event.pointerId) return;
      const object = selected();
      if (!object || object.kind === 'ink') return;
      const deltaX = (event.clientX - resizing.originX) / Math.max(1, resizing.width);
      const deltaY = (event.clientY - resizing.originY) / Math.max(1, resizing.height);
      resizing.originX = event.clientX;
      resizing.originY = event.clientY;
      const dir = handle.dataset.direction ?? 'se';
      if (dir.includes('w')) {
        const right = object.left + object.width;
        object.left = Math.max(0, Math.min(right - 0.02, object.left + deltaX));
        object.width = right - object.left;
      } else if (dir.includes('e')) object.width = Math.min(1 - object.left, Math.max(0.02, object.width + deltaX));
      if (dir.includes('n')) {
        const bottom = object.top + object.height;
        object.top = Math.max(0, Math.min(bottom - 0.01, object.top + deltaY));
        object.height = bottom - object.top;
      } else if (dir.includes('s')) object.height = Math.min(1 - object.top, Math.max(0.01, object.height + deltaY));
      renderOverlay();
    });
    const endResize = (event: PointerEvent) => {
      if (resizing?.pointer !== event.pointerId) return;
      resizing = undefined;
      clearResult();
      record();
      announce();
    };
    handle.addEventListener('pointerup', endResize);
    handle.addEventListener('pointercancel', endResize);
  }

  noteInput.addEventListener('change', () => {
    if (selected()?.kind === 'note') record();
  });
  noteInput.addEventListener('input', () => {
    const object = selected();
    if (object?.kind === 'note') {
      object.text = noteInput.value;
      const inlineEditor =
        editingId === object.id
          ? overlay.querySelector<HTMLTextAreaElement>(`[data-annotation="${object.id}"] [data-inline-editor]`)
          : null;
      if (inlineEditor) {
        inlineEditor.value = noteInput.value;
      } else {
        renderOverlay();
      }
      renderList();
      clearResult();
    }
    if (noteInput.value.length > annotateLimits.noteLength) {
      error.textContent = `Keep notes to ${annotateLimits.noteLength} characters.`;
    } else if (error.textContent.startsWith('Keep notes') || error.textContent.includes('has no text')) {
      error.textContent = '';
    }
  });

  flattenInput.addEventListener('change', clearResult);
  const field = (name: string) => root.querySelector<HTMLInputElement>(`[data-${name}]`)!;
  const style = (name: string) => field(`style="${name}"`);
  const wm = field('watermark'),
    wmOpacity = field('wm-opacity');
  const thumbs = root.querySelector<HTMLElement>('[data-thumbs]')!;
  const command = (name: string) => root.querySelector<HTMLButtonElement>(`[data-command="${name}"]`)!;
  let pages: PagePlanItem[] = [];
  let customColor: AnnotationColor | undefined;
  let image: Placed['image'];
  const assetUrls = new Set<string>();
  const history: { items: Placed[]; plan: PagePlanItem[]; index: number; watermark: string; opacity: string }[] = [];
  let cursor = -1;
  const cloneItems = (items: Placed[]) =>
    items.map((item) => ({ ...item, points: item.points.map((p) => ({ ...p })) }));
  function record() {
    if (!current || !pages.length) return;
    history.splice(cursor + 1);
    history.push({
      items: cloneItems(objects),
      plan: pages.slice(),
      index: preview.index,
      watermark: wm.value,
      opacity: wmOpacity.value,
    });
    if (history.length > 40) history.shift();
    cursor = history.length - 1;
    syncPanel();
  }
  function restore(delta: number) {
    const state = history[cursor + delta];
    if (!state || busy) return;
    cursor += delta;
    objects = cloneItems(state.items);
    pages = state.plan.slice();
    wm.value = state.watermark;
    wmOpacity.value = state.opacity;
    selectedId = editingId = undefined;
    noteInput.value = '';
    showPages(state.index);
    clearResult();
    renderList();
    syncPanel();
  }
  function resetStudio() {
    recognized = false;
    field('ocr-status').textContent = 'English scans · up to 10 pages';
    command('Recognize text').disabled = false;
    pages = [];
    cursor = -1;
    history.length = 0;
    image = customColor = undefined;
    for (const src of assetUrls) URL.revokeObjectURL(src);
    assetUrls.clear();
    thumbs.replaceChildren();
    for (const key of ['image', 'watermark', 'find']) field(key).value = '';
    wmOpacity.value = '25';
    for (const input of root.querySelectorAll<HTMLInputElement>('[data-style]')) {
      if (input instanceof HTMLSelectElement) input.selectedIndex = 0;
      else if (input.type === 'checkbox') input.checked = input.defaultChecked;
      else input.value = input.defaultValue;
    }
    style('opacity').value = '45';
    root.querySelectorAll<HTMLDetailsElement>('.document-tools').forEach((el) => (el.open = false));
  }
  function styleValues() {
    return {
      angle: +style('angle').value,
      opacity: Number(style('opacity').value) / 100,
      font: style('font').value as TextAnnotation['font'],
      fontSize: Number(style('fontSize').value),
      bold: style('bold').checked,
      fillColor: style('fillColor').value as AnnotationColor,
      align: style('align').value as TextAnnotation['align'],
    };
  }
  function syncPanel() {
    const object = selected();
    const kind = object?.kind ?? selectedKind();
    const toolName = mode() === 'marker' && kind === 'ink' ? 'Highlighter' : kindLabels[kind];
    field('style-title').textContent = toolName ? `${toolName} style` : '';
    field('appearance').hidden = !toolName || kind === 'redact';
    field('color-picker').hidden = field('color-block').hidden = kind === 'image' || field('appearance').hidden;
    field('angle').hidden = ['ink', 'redact', 'pan', 'select', 'eraser'].includes(kind);
    field('text-style').hidden = kind !== 'text';
    field('image-block').hidden = mode() !== 'image';
    field('redact-warning').hidden = mode() !== 'redact' && !objects.some((o) => o.kind === 'redact');
    field('note-block').hidden = kind !== 'note';
    field('color-label').textContent = kind === 'note' ? 'Note background' : 'Color';
    field('shape-block').hidden = !['rect', 'ellipse'].includes(kind);
    field('ink-block').hidden = ![
      'ink',
      'rect',
      'ellipse',
      'line',
      'arrow',
      'cross',
      'checkmark',
      'underline',
      'strikethrough',
      'squiggle',
    ].includes(kind);
    command('Undo').disabled = cursor <= 0;
    command('Redo').disabled = cursor >= history.length - 1;
    command('Delete').disabled = command('Duplicate').disabled = !object;
    command('Delete page').disabled = pages.length <= 1;
    if (!object) return;
    for (const key of ['font', 'fontSize', 'align', 'fillColor'] as const) {
      if (object[key]) style(key).value = String(object[key]);
    }
    style('angle').value = String(object.angle ?? 0);
    style('opacity').value = String(Math.round((object.opacity ?? 1) * 100));
    style('bold').checked = !!object.bold;
    style('filled').checked = filledInput.checked = object.filled;
    strokeSelect.value = String(object.size);
    colorInputs.forEach((el) => (el.checked = el.value === object.color));
    customColor = object.color.startsWith('#') ? object.color : undefined;
    field('custom-color').value = cssColor(object.color);
  }
  root
    .querySelectorAll<HTMLInputElement>('[data-style],[data-color],[data-custom-color],[data-stroke],[data-filled]')
    .forEach((el) => {
      el.addEventListener('change', () => {
        if (el.matches('[data-custom-color],[data-color]')) {
          customColor = el.matches('[data-custom-color]') ? (el.value as AnnotationColor) : undefined;
          if (customColor) colorInputs.forEach((input) => (input.checked = false));
        }
        const item = selected();
        if (!item || busy) return;
        if (el.matches('[data-style]')) {
          if (el.type === 'number') el.value = String(Math.max(+el.min, Math.min(+el.max, +el.value)));
          Object.assign(item, styleValues());
          if (item.kind === 'text') item.filled = style('filled').checked;
        } else if (el.matches('[data-stroke]')) item.size = +strokeSelect.value;
        else if (el === filledInput) item.filled = el.checked;
        else item.color = selectedColor();
        refresh();
      });
    });
  field('image').addEventListener('change', async () => {
    const file = field('image').files?.[0];
    image = undefined;
    if (!file) return;
    if (file.size > annotateLimits.imageBytes || !['image/jpeg', 'image/png'].includes(file.type))
      return fail('Choose a PNG or JPEG up to 5 MB.');
    const src = URL.createObjectURL(file);
    assetUrls.add(src);
    const img = new Image();
    img.src = src;
    try {
      await img.decode();
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (field('image').files?.[0] !== file) return;
      image = { src, bytes, mime: file.type as ImageAnnotation['mime'], ratio: img.naturalWidth / img.naturalHeight };
      error.textContent = '';
      status.textContent = 'Click the page to place the image.';
    } catch {
      fail('Choose a readable PNG or JPEG.');
    }
  });
  function renderWatermark(dims: { width: number; height: number }, target: HTMLElement) {
    const text = wm.value.trim();
    if (!text) return;
    const layer = textLayer(dims);
    const { x, y, angle, size, length } = stampLayout(dims, text);
    layer.style.position = 'absolute';
    layer.style.inset = '0';
    layer.style.opacity = String(+wmOpacity.value / 100);
    layer.style.color = '#3d4754';
    layer.style.fontWeight = 'bold';
    addLine(layer, text, 0, 0, size, length).setAttribute(
      'transform',
      `translate(${x} ${dims.height - y}) rotate(${-angle})`,
    );
    target.append(layer);
  }
  for (const input of [wm, wmOpacity]) {
    input.addEventListener('input', () => {
      stage.querySelectorAll<HTMLElement>('[data-page-index]').forEach(paintSheet);
      clearResult();
    });
    input.addEventListener('change', record);
  }
  async function pageDimensions(pdf: LocalPdf, item: PagePlanItem) {
    const base = item.source ? await pdf.pageSize(item.source, true) : { width: item.width!, height: item.height! };
    const factor = 1 - (item.crop?.left ?? 0) / 50;
    return item.rotation % 180
      ? { width: base.height * factor, height: base.width * factor }
      : { width: base.width * factor, height: base.height * factor };
  }
  async function renderPage(pdf: LocalPdf, item: PagePlanItem, scale: number, signal: AbortSignal, small = false) {
    const canvas = document.createElement('canvas');
    const release = () => {
      canvas.width = canvas.height = 0;
    };
    if (!item.source) {
      const size = await pageDimensions(pdf, item);
      const ratio = Math.min(scale, (small ? 140 : 4000) / Math.max(size.width, size.height));
      canvas.width = Math.max(1, size.width * ratio);
      canvas.height = Math.max(1, size.height * ratio);
      return { canvas, release };
    }
    const rendered = await pdf.renderPage(item.source, {
      scale,
      rotationDelta: item.rotation,
      maxSide: small ? 140 : 4000,
      maxPixels: small ? 19600 : 16000000,
      signal,
    });
    const margin = (item.crop?.left ?? 0) / 100;
    if (!margin) return rendered;
    const input = rendered.canvas;
    canvas.width = Math.max(1, input.width * (1 - 2 * margin));
    canvas.height = Math.max(1, input.height * (1 - 2 * margin));
    canvas.getContext('2d')!.drawImage(input, -input.width * margin, -input.height * margin);
    rendered.release();
    return { canvas, release };
  }
  function syncPage() {
    command('Move earlier').disabled = preview.index === 0;
    command('Move later').disabled = preview.index === pages.length - 1;
    field('crop').value = String(pages[preview.index]?.crop?.left ?? 0);
    Array.from(thumbs.children).forEach((button, i) => button.toggleAttribute('aria-current', i === preview.index));
    syncPanel();
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting || !current) continue;
        const button = entry.target;
        observer.unobserve(button);
        const item = pages[Number(button.getAttribute('data-index'))];
        if (!item) continue;
        void renderPage(current.pdf, item, 0.25, session.signal, true)
          .then(({ canvas, release }) => {
            if (button.isConnected) button.prepend(canvas);
            else release();
          })
          .catch(() => {
            /* Page numbers remain usable if a thumbnail fails. */
          });
      }
    },
    { root: thumbs },
  );
  function showPages(index: number) {
    const pdf = current!.pdf;
    dimsCache.clear();
    observer.disconnect();
    thumbs.replaceChildren(
      ...pages.map((_, i) => {
        const button = document.createElement('button');
        button.textContent = String(i + 1);
        button.dataset.index = String(i);
        button.setAttribute('aria-label', 'Go to page ' + (i + 1));
        button.onclick = () => preview.go(i);
        observer.observe(button);
        return button;
      }),
    );
    preview.set(
      {
        length: pages.length,
        size: async (i) => {
          await ensureDims(i);
          return dimsCache.get(i)!;
        },
        render: (i, scale, signal) => renderPage(pdf, pages[i], scale, signal),
      },
      index,
    );
  }
  let recognized = false;
  async function recognizeText() {
    if (!current || busy || recognized) return;
    const { file, pdf } = current;
    const { signal } = session;
    const message = field('ocr-status');
    if (pdf.pageCount > 10) return fail('Text recognition supports up to 10 original pages.');
    setBusy(true);
    message.textContent = 'Recognizing English text…';
    try {
      const { process } = await import('../definitions/pdf-ocr/processor');
      const { openLocalPdf } = await import('./local-pdf');
      let warning = '';
      const [output] = await process({
        files: { pdf: [file] },
        fields: {},
        messages: {},
        signal,
        onDispose: () => {},
        onWarning: (text) => {
          warning = text;
        },
      });
      signal.throwIfAborted();
      const searchable = new File([output.blob], file.name, { type: 'application/pdf' });
      if (searchable.size > annotateLimits.bytes) throw new ToolError('The searchable PDF exceeds the 10 MB limit.');
      const source = await openLocalPdf(searchable, { signal, maxPages: 10 });
      if (signal.aborted) {
        await source.close();
        return;
      }
      current = { file: searchable, pdf: source };
      recognized = true;
      clearResult();
      showPages(preview.index);
      void pdf.close().catch(() => {});
      message.textContent = warning || 'Text recognized. Check the results with Find.';
      error.textContent = '';
      command('Recognize text').disabled = true;
    } catch (cause) {
      if (!signal.aborted)
        message.textContent = cause instanceof ToolError ? cause.message : 'Could not recognize text.';
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }
  async function findNext() {
    const source = current;
    const query = field('find').value.trim().toLowerCase();
    if (!source || !query) return;
    const plan = pages.slice();
    for (let step = 1; step <= plan.length; step++) {
      const i = (preview.index + step) % plan.length;
      const n = plan[i].source;
      const text = n ? await source.pdf.pageText(n) : '';
      if (source !== current || pages[i] !== plan[i]) return;
      if (
        text.toLowerCase().includes(query) ||
        objects.some((o) => o.page === i && o.text.toLowerCase().includes(query))
      ) {
        preview.go(i);
        status.textContent = 'Found on page ' + (i + 1);
        return;
      }
    }
    status.textContent = 'No matching text.';
  }
  field('find').onkeydown = (event) => {
    if (event.key === 'Enter') command('Find next').click();
  };
  function changePage(action: string) {
    let i = preview.index;
    const item = pages[i];
    if (!item) return;
    if (action === 'Move earlier' || action === 'Move later') {
      const target = i + (action === 'Move earlier' ? -1 : 1);
      if (!pages[target]) return;
      [pages[i], pages[target]] = [pages[target], pages[i]];
      for (const object of objects) {
        if (object.page === i) object.page = target;
        else if (object.page === target) object.page = i;
      }
      i = target;
    } else if (action === 'Delete page') {
      if (pages.length === 1) return;
      pages.splice(i, 1);
      objects = objects.filter((o) => o.page !== i);
      objects.forEach((o) => {
        if (o.page > i) o.page--;
      });
      i = Math.min(i, pages.length - 1);
    } else if (action === 'Rotate page' || action === 'crop') {
      const sheet = cloneItems(objects.filter((o) => o.page === i));
      if (action === 'Rotate page') {
        const dims = dimsCache.get(i);
        if (!dims && sheet.length) return fail('Wait for the page preview to finish.');
        for (const o of sheet) {
          if (o.kind === 'ink') {
            o.points = o.points.map(({ x, y }) => ({ x: 1 - y, y: x }));
          } else if (o.kind === 'redact') {
            Object.assign(o, { left: 1 - o.top - o.height, top: o.left, width: o.height, height: o.width });
          } else {
            const width = (o.width * dims!.width) / dims!.height;
            const height = (o.height * dims!.height) / dims!.width;
            const left = 1 - o.top - o.height / 2 - width / 2,
              top = o.left + o.width / 2 - height / 2;
            if (left < 0 || top < 0 || left + width > 1 || top + height > 1)
              return fail('Move annotations away from the edge before rotating.');
            Object.assign(o, { width, height, left, top, angle: (((o.angle ?? 0) + 630) % 360) - 180 });
          }
        }
        pages[i] = { ...item, rotation: (item.rotation + 90) % 360 };
      } else {
        const m = +field('crop').value;
        if (!field('crop').checkValidity()) return fail('Enter a margin from 0 to 40%.');
        const factor = (100 - 2 * (item.crop?.left ?? 0)) / (100 - 2 * m);
        const convert = (v: number) => 0.5 + (v - 0.5) * factor;
        for (const o of sheet) {
          o.left = convert(o.left);
          o.top = convert(o.top);
          o.width *= factor;
          o.height *= factor;
          o.points = o.points.map(({ x, y }) => ({ x: convert(x), y: convert(y) }));
          const outside =
            o.kind === 'ink'
              ? o.points.some((p) => p.x < 0 || p.y < 0 || p.x > 1 || p.y > 1)
              : o.left < 0 || o.top < 0 || o.left + o.width > 1 || o.top + o.height > 1;
          if (outside) {
            syncPage();
            return fail('Use a smaller crop to keep every annotation on the page.');
          }
        }
        pages[i] = { ...item, crop: { left: m, top: m, right: m, bottom: m } };
      }
      const updated = new Map(sheet.map((o) => [o.id, o]));
      objects = objects.map((o) => updated.get(o.id) ?? o);
    } else {
      if (pages.length >= annotateLimits.pages) return fail('The PDF can contain up to 100 pages.');
      const copies = action === 'Copy page' ? cloneItems(objects.filter((o) => o.page === i)) : [];
      if (objects.length + copies.length > annotateLimits.objects) return fail('Keep annotations to 200 or fewer.');
      const dims = dimsCache.get(i) ?? { width: 595, height: 842 };
      pages.splice(i + 1, 0, action === 'Copy page' ? { ...item } : { source: null, rotation: 0, ...dims });
      objects.forEach((o) => {
        if (o.page > i) o.page++;
      });
      objects.push(...copies.map((o) => ({ ...o, page: i + 1, id: 'annotation-' + nextId++ })));
      i++;
    }
    selectedId = editingId = undefined;
    showPages(i);
    refresh();
  }
  field('crop').onchange = () => changePage('crop');
  root.querySelectorAll<HTMLButtonElement>('[data-command]').forEach(
    (button) =>
      (button.onclick = () => {
        if (busy || !current) return;
        const action = button.dataset.command!;
        if (action === 'Recognize text') {
          void recognizeText();
          return;
        }
        if (action === 'Undo' || action === 'Redo') return restore(action === 'Undo' ? -1 : 1);
        if (action === 'Find next') {
          void findNext().catch(() => fail('Could not search this PDF.'));
          return;
        }
        if (action.endsWith(' page') || action.startsWith('Move ')) return changePage(action);
        const item = selected();
        if (!item) return;
        if (action === 'Delete') return removeObject(item.id);
        if (objects.length >= annotateLimits.objects) return fail('Keep annotations to 200 or fewer.');
        const copy = cloneItems([item])[0];
        copy.id = 'annotation-' + nextId++;
        copy.left = clamp(copy.left + 0.025);
        copy.top = clamp(copy.top + 0.025);
        copy.points.forEach((p) => {
          p.x = Math.min(1, p.x + 0.025);
          p.y = Math.min(1, p.y + 0.025);
        });
        objects.push(copy);
        selectedId = copy.id;
        refresh();
      }),
  );
  root.addEventListener('keydown', (event) => {
    if (
      (event.ctrlKey || event.metaKey) &&
      event.key.toLowerCase() === 'z' &&
      !(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)
    ) {
      event.preventDefault();
      restore(event.shiftKey ? 1 : -1);
    }
  });
  let resizeFrame = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      if (current && !editingId && overlay.clientWidth) {
        stage.querySelectorAll<HTMLElement>('[data-page-index]').forEach(paintSheet);
      }
    });
  }).observe(stage);

  let hand: { x: number; y: number; id: number } | undefined;
  stage.addEventListener(
    'pointerdown',
    (event) => {
      if (busy) return;
      if (mode() === 'eraser') {
        const id = (event.target as Element).closest<HTMLElement>('[data-annotation]')?.dataset.annotation;
        if (id) removeObject(id);
        event.stopImmediatePropagation();
      } else if (mode() === 'pan') {
        hand = { x: event.clientX, y: event.clientY, id: event.pointerId };
        overlay.setPointerCapture(event.pointerId);
        event.stopImmediatePropagation();
      }
    },
    true,
  );
  stage.addEventListener('pointermove', (event) => {
    if (hand?.id !== event.pointerId) return;
    stage.scrollBy(hand.x - event.clientX, 0);
    window.scrollBy(0, hand.y - event.clientY);
    hand.x = event.clientX;
    hand.y = event.clientY;
  });
  stage.addEventListener('lostpointercapture', () => {
    hand = undefined;
  });

  function reset(keepWorkspace = false) {
    session.abort();
    session = new AbortController();
    drag = undefined;
    resizing = undefined;
    stroke = undefined;
    editingId = undefined;
    if (current) void current.pdf.close().catch(() => {});
    current = undefined;
    resetStudio();
    objects = [];
    selectedId = undefined;
    dimsCache.clear();
    noteInput.value = '';
    strokeSelect.value = '2';
    filledInput.checked = false;
    flattenInput.checked = false;
    shapes.open = false;
    field('shape-name').textContent = '';
    stage.dataset.mode = 'highlight';
    kindInputs.forEach((input) => {
      input.checked = input.value === 'highlight';
    });
    colorInputs.forEach((input) => {
      input.checked = input.value === 'yellow';
    });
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
      pages = Array.from({ length: pdf.pageCount }, (_, i) => ({ source: i + 1, rotation: 0 }));
      showPages(0);
      record();
      await ensureDims(0);
      renderOverlay();
      renderInk();
      renderList();
      announce();
    } catch (cause) {
      if (!signal.aborted)
        pickError.textContent = cause instanceof ToolError ? cause.message : 'This PDF could not be opened.';
      status.textContent = '';
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }

  save.addEventListener('click', async () => {
    if (!current || busy) return;
    if (editingId) stopEditing(false);
    const { signal } = session;
    const { file } = current;
    const snapshot: PageAnnotation[] = objects.map((object) => {
      const page = object.page + 1;
      const { kind } = object;
      if (kind === 'image') return { ...object, kind, page, bytes: object.image!.bytes, mime: object.image!.mime };
      if (kind === 'redact') return { ...object, kind, page, color: 'black' };
      if (kind === 'text') return { ...object, kind, page, fillColor: object.filled ? object.fillColor : undefined };
      if (kind === 'note') return { ...object, kind, page };
      if (kind === 'ink') return { ...object, kind, page };
      if (kind === 'highlight' || kind === 'underline' || kind === 'strikethrough' || kind === 'squiggle')
        return { ...object, kind: 'highlight', style: kind, page };
      return { ...object, kind: 'shape', shape: kind, page, strokeWidth: object.size, fillColor: undefined };
    });
    clearResult();
    setBusy(true);
    error.textContent = '';
    status.textContent = 'Saving…';
    try {
      const { applyAnnotations } = await import('./annotate-content');
      const outputs = await applyAnnotations(file, snapshot, signal, {
        flatten: flattenInput.checked,
        recognized,
        pages,
        watermark: { text: wm.value, color: '#3d4754', opacity: +wmOpacity.value / 100 },
      });
      if (signal.aborted) return;
      const [output] = outputs;
      url = URL.createObjectURL(output.blob);
      download.href = url;
      download.download = output.filename;
      download.textContent = 'Download PDF';
      download.title = output.filename;
      summary.textContent = `${objects.length} ${objects.length === 1 ? 'annotation' : 'annotations'} · ${fileSize(output.blob.size, locale)}`;
      exportActions.setResult(output.blob, output.filename);
      result.hidden = false;
      status.textContent = output.note ?? '';
      setBusy(false);
      download.focus();
    } catch (cause) {
      if (!signal.aborted) fail(cause instanceof ToolError ? cause.message : 'This PDF could not be annotated.');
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
