import { signatureLayout, type styleFonts } from './sign-layout';
import { textLayer, addLine } from './preview-text';
import type { PageSize } from './page-layout';
import type { SignColor, SignMode, SignPlacementSpec, SignStyle } from './sign-pdf';
import { signPdfLimits } from '../definitions/sign-pdf/definition';
import { ToolError } from '../types';
import type { LocalPdf } from './local-pdf';
import { attachEditorExportActions } from './editor-export-actions';
import { attachPagePreview } from './page-preview';
import { fileSize } from '../../i18n';
import type { Locale } from '../../i18n';

interface Placement { x: number; y: number; scale: number }

interface PinnedSignature {
  id: string;
  mode: SignMode;
  name: string;
  drawing?: string;
  aspect?: number;
  style: SignStyle;
  color: SignColor;
  page: number;
  x: number;
  y: number;
  scale: number;
  includeDate: boolean;
}

const maxPinnedSignatures = 50;
const inks: Record<string, string> = { black: '#000000', blue: '#2251ff', red: '#d51f31' };
const latinPattern = /^[\u0020-\u007E\u00A0-\u00FF]*$/;
let nextPinnedId = 1;

function clampPlacement(value: number) {
  return Math.min(0.95, Math.max(0, value));
}

function zoneName(value: number, low: string, mid: string, high: string) {
  return value < 1 / 3 ? low : value < 2 / 3 ? mid : high;
}

export function attachSignPdf(root: HTMLElement) {
  const locale = ((root as HTMLElement).dataset.locale ?? 'en') as Locale;
  const picker = root.querySelector<HTMLInputElement>('[data-picker]')!;
  const choose = root.querySelector<HTMLButtonElement>('[data-choose]')!;
  const drop = root.querySelector<HTMLElement>('[data-drop]')!;
  const workspace = root.querySelector<HTMLElement>('[data-workspace]')!;
  const stage = root.querySelector<HTMLElement>('[data-stage]')!;
  let overlay = root.querySelector<HTMLElement>('[data-overlay]')!;
  const position = root.querySelector<HTMLElement>('[data-sig-position]')!;
  const title = root.querySelector<HTMLElement>('[data-title]')!;
  const name = root.querySelector<HTMLInputElement>('[data-name]')!;
  const counter = root.querySelector<HTMLElement>('[data-name-count]')!;
  const typedBlock = root.querySelector<HTMLElement>('[data-typed-block]')!;
  const styleBlock = root.querySelector<HTMLElement>('[data-style-block]')!;
  const drawBlock = root.querySelector<HTMLElement>('[data-draw-block]')!;
  const pad = root.querySelector<HTMLCanvasElement>('[data-draw-pad]')!;
  const clearDrawing = root.querySelector<HTMLButtonElement>('[data-clear-drawing]')!;
  const size = root.querySelector<HTMLInputElement>('[data-size]')!;
  const sizeValue = root.querySelector<HTMLElement>('[data-size-value]')!;
  const includeDateInput = root.querySelector<HTMLInputElement>('[data-include-date]');
  const addSignature = root.querySelector<HTMLButtonElement>('[data-add-signature]');
  const placedBlock = root.querySelector<HTMLElement>('[data-placed-block]');
  const placedList = root.querySelector<HTMLUListElement>('[data-placed-signatures]');
  const sign = root.querySelector<HTMLButtonElement>('[data-sign]')!;
  const replace = root.querySelector<HTMLButtonElement>('[data-replace]')!;
  const result = root.querySelector<HTMLElement>('[data-result]')!;
  const summary = root.querySelector<HTMLElement>('[data-summary]')!;
  const download = root.querySelector<HTMLAnchorElement>('[data-download]')!;
  const adjust = root.querySelector<HTMLButtonElement>('[data-adjust]')!;
  const startOver = root.querySelector<HTMLButtonElement>('[data-start-over]')!;
  const status = root.querySelector<HTMLElement>('[data-status]')!;
  const error = root.querySelector<HTMLElement>('[data-error]')!;
  const pickError = root.querySelector<HTMLElement>('[data-pick-error]')!;
  const modeInputs = [...root.querySelectorAll<HTMLInputElement>('input[data-mode]')];
  const styleInputs = [...root.querySelectorAll<HTMLInputElement>('input[data-style]')];
  const colorInputs = [...root.querySelectorAll<HTMLInputElement>('input[data-color]')];
  const isApp = document.body.classList.contains('app-shell');
  let current: { file: File; pdf: LocalPdf } | undefined;
  let session = new AbortController();
  let placement: Placement = { x: 0.08, y: 0.72, scale: 1 };
  let pinned: PinnedSignature[] = [];
  let activeDirty = true;
  let hasInk = false;
  let drawingUrl: string | undefined;
  let url: string | undefined;
  let busy = false;
  let drag: { pointer: number; originX: number; originY: number; width: number; height: number } | undefined;

  const dimsCache = new Map<number, PageSize>();
  let dims: PageSize | undefined;

  function renderPinnedOnSheet(sheet: HTMLElement, pageIndex: number) {
    const layer = sheet.querySelector<HTMLElement>('.sign-overlay');
    if (!layer) return;
    for (const stale of layer.querySelectorAll('.sign-pinned')) stale.remove();
    const boxDims = dimsCache.get(pageIndex);
    if (!boxDims) return;
    const chip = layer.querySelector<HTMLElement>('.sign-chip');
    for (const entry of pinned) {
      if (entry.page !== pageIndex) continue;
      const placed = document.createElement('div');
      placed.className = 'sign-pinned';
      placed.dataset.pinnedSig = entry.id;
      placed.setAttribute('aria-hidden', 'true');
      renderSignatureNode(placed, boxDims, {
        mode: entry.mode,
        text: entry.name || 'Your signature',
        drawing: entry.drawing,
        aspect: entry.aspect,
        style: entry.style,
        color: entry.color,
        anchor: { x: entry.x, y: entry.y, scale: entry.scale },
        includeDate: entry.includeDate,
      });
      if (chip) layer.insertBefore(placed, chip);
      else layer.append(placed);
    }
  }

  const preview = attachPagePreview(root, {
    scrollSpy: false,
    isLocked: () => Boolean(drag || busy),
    onPage: (index, sheet) => {
      overlay.querySelector('.sign-chip')?.remove();
      overlay = sheet.querySelector<HTMLElement>('[data-overlay]')!;
      const source = current;
      if (!source) return;
      if (pinned.length) activeDirty = true;
      const cached = dimsCache.get(index);
      if (cached) {
        dims = cached;
        renderChip();
        announce();
        return;
      }
      void source.pdf.pageSize(index + 1, true).then(box => {
        dimsCache.set(index, box);
        if (source !== current || preview.index !== index) return;
        dims = box;
        renderChip();
        announce();
      }).catch(() => { /* The preview reports page loading errors. */ });
      announce();
    },
    onPaintSheet: (sheet, index) => {
      renderPinnedOnSheet(sheet, index);
    },
  });

  const selected = (inputs: HTMLInputElement[], fallback: string) =>
    inputs.find((input) => input.checked)?.value ?? fallback;
  const includeDate = () => includeDateInput?.checked ?? true;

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

  function announce() {
    if (!current) {
      position.textContent = '';
      return;
    }
    if (!activeDirty && pinned.length) {
      position.textContent = `${pinned.length} ${pinned.length === 1 ? 'signature' : 'signatures'} placed. Click any page to add another.`;
      return;
    }
    const vertical = zoneName(placement.y, 'top', 'middle', 'bottom');
    const horizontal = zoneName(placement.x, 'left', 'centre', 'right');
    const extra = pinned.length ? ` (${pinned.length} already placed)` : '';
    position.textContent = `Signature at ${vertical} ${horizontal}, page ${preview.index + 1} of ${current.pdf.pageCount}${extra}.`;
  }

  function renderSignatureNode(
    node: HTMLElement,
    boxDims: PageSize,
    spec: {
      mode: SignMode;
      text: string;
      drawing?: string;
      aspect?: number;
      style: keyof typeof styleFonts;
      color: string;
      anchor: Placement;
      includeDate: boolean;
    },
  ) {
    const drawn = spec.mode === 'drawn';
    const layout = signatureLayout(boxDims, spec.anchor, spec.text, spec.style, drawn ? spec.aspect : undefined, spec.includeDate);
    node.style.left = `${layout.left / boxDims.width * 100}%`;
    node.style.top = `${layout.top / boxDims.height * 100}%`;
    node.style.width = `${layout.width / boxDims.width * 100}%`;
    node.style.height = `${layout.height / boxDims.height * 100}%`;
    node.style.color = inks[spec.color] ?? inks.black;
    const layer = textLayer(layout);
    layer.style.fontFamily = 'Helvetica, Arial, sans-serif';
    node.replaceChildren(layer);
    if (drawn && spec.drawing) {
      const image = document.createElement('img');
      image.src = spec.drawing;
      image.alt = 'Drawn signature preview';
      image.style.cssText = `position:absolute;top:0;left:0;width:${layout.markWidth / layout.width * 100}%;pointer-events:none`;
      node.append(image);
    } else if (drawn) {
      addLine(layer, 'Draw in the pad to preview', 0, layout.markHeight / 2,
        Math.min(layout.labelSize || 9, layout.markHeight / 2), layout.width);
    } else {
      const line = addLine(layer, spec.text, layout.offset, layout.size, layout.size, layout.markWidth);
      line.style.fontStyle = 'italic';
      if (spec.style === 'handwritten') line.style.fontFamily = '"Times New Roman", serif';
      if (spec.style === 'bold') line.style.fontFamily = '"Courier New", monospace';
      const rule = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      rule.setAttribute('d', `M0 ${layout.markHeight}h${layout.ruleWidth}`);
      rule.setAttribute('stroke', 'currentColor');
      rule.setAttribute('stroke-width', String(Math.min(1, layout.size / 5)));
      layer.append(rule);
    }
    if (layout.label) {
      addLine(layer, layout.label, 0, layout.labelBaseline, layout.labelSize, layout.labelWidth).style.fill = '#333';
    }
    return layout;
  }

  function renderPinnedList() {
    if (placedBlock) placedBlock.hidden = pinned.length === 0;
    if (!placedList) return;
    placedList.replaceChildren(...pinned.map((entry, index) => {
      const item = document.createElement('li');
      const label = document.createElement('span');
      const titleText = entry.mode === 'drawn' ? 'Drawn signature' : entry.name;
      label.textContent = `${index + 1}. ${titleText} · page ${entry.page + 1}`;
      const actions = document.createElement('div');
      actions.className = 'sign-item-actions';
      if (entry.page !== preview.index) {
        const go = document.createElement('button');
        go.type = 'button';
        go.className = 'button secondary';
        go.textContent = 'Go to';
        go.disabled = busy;
        go.setAttribute('aria-label', `Go to signature ${index + 1} on page ${entry.page + 1}`);
        go.addEventListener('click', () => {
          preview.go(entry.page);
        });
        actions.append(go);
      }
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'button secondary sign-remove-btn';
      remove.textContent = 'Remove';
      remove.disabled = busy;
      remove.setAttribute('aria-label', `Remove signature ${index + 1} on page ${entry.page + 1}`);
      remove.addEventListener('click', () => {
        pinned.splice(index, 1);
        if (!pinned.length) activeDirty = true;
        clearResult();
        status.textContent = '';
        renderPinnedList();
        renderChip();
      });
      actions.append(remove);
      item.append(label, actions);
      return item;
    }));
  }

  function renderChip() {
    if (!current || !dims) {
      overlay.replaceChildren();
      return;
    }
    for (const sheet of preview.sheets) {
      const idx = Number(sheet.dataset.pageIndex);
      if (idx !== preview.index) {
        sheet.querySelector('.sign-chip')?.remove();
        renderPinnedOnSheet(sheet, idx);
      }
    }
    for (const stale of overlay.querySelectorAll('.sign-pinned')) stale.remove();
    let chip = overlay.querySelector<HTMLElement>('.sign-chip');
    if (!chip) {
      chip = document.createElement('div');
      chip.className = 'sign-chip';
      chip.dataset.sigChip = '';
      chip.tabIndex = 0;
      chip.setAttribute('aria-label', 'Signature stamp. Drag or use arrow keys to move it.');
      chip.addEventListener('pointerdown', onChipDown);
      chip.addEventListener('keydown', onChipKey);
      overlay.append(chip);
    }
    for (const entry of pinned) {
      if (entry.page !== preview.index) continue;
      const placed = document.createElement('div');
      placed.className = 'sign-pinned';
      placed.dataset.pinnedSig = entry.id;
      placed.setAttribute('aria-hidden', 'true');
      renderSignatureNode(placed, dims, {
        mode: entry.mode,
        text: entry.name || 'Your signature',
        drawing: entry.drawing,
        aspect: entry.aspect,
        style: entry.style,
        color: entry.color,
        anchor: { x: entry.x, y: entry.y, scale: entry.scale },
        includeDate: entry.includeDate,
      });
      overlay.insertBefore(placed, chip);
    }
    const showActive = activeDirty || pinned.length === 0;
    chip.hidden = !showActive;
    if (showActive) {
      const mode: SignMode = selected(modeInputs, 'typed') === 'drawn' ? 'drawn' : 'typed';
      const style = selected(styleInputs, 'classic') as keyof typeof styleFonts;
      const text = name.value.trim() || 'Your signature';
      const layout = renderSignatureNode(chip, dims, {
        mode,
        text,
        drawing: drawingUrl,
        aspect: pad.width / pad.height,
        style,
        color: selected(colorInputs, 'black'),
        anchor: placement,
        includeDate: includeDate(),
      });
      placement.x = layout.left / dims.width;
      placement.y = layout.top / dims.height;
    }
    sizeValue.textContent = `${size.value}%`;
    renderPinnedList();
    announce();
  }

  function setBusy(value: boolean) {
    busy = value;
    name.disabled = value;
    sign.disabled = value;
    replace.disabled = value;
    if (includeDateInput) includeDateInput.disabled = value;
    if (addSignature) addSignature.disabled = value;
    if (placedList) {
      for (const button of placedList.querySelectorAll('button')) button.disabled = value;
    }
    sign.textContent = value ? 'Signing…' : 'Sign PDF';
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

  function checkName(): string | undefined {
    const value = name.value.trim();
    if (!value) {
      fail('Enter the name you want to sign with.');
      name.focus();
      return undefined;
    }
    if (!latinPattern.test(value)) {
      fail('Use Latin letters, numbers and common punctuation so the signature font can draw every character.');
      name.focus();
      return undefined;
    }
    return value;
  }

  function activeSnapshot(strict: boolean): PinnedSignature | undefined | 'invalid' {
    const mode: SignMode = selected(modeInputs, 'typed') === 'drawn' ? 'drawn' : 'typed';
    const style = selected(styleInputs, 'classic') as SignStyle;
    const color = selected(colorInputs, 'black') as SignColor;
    if (mode === 'typed') {
      const value = name.value.trim();
      if (!value) {
        if (!strict) return undefined;
        fail('Enter the name you want to sign with.');
        name.focus();
        return 'invalid';
      }
      if (!latinPattern.test(value)) {
        fail('Use Latin letters, numbers and common punctuation so the signature font can draw every character.');
        name.focus();
        return 'invalid';
      }
      return {
        id: `sig-${nextPinnedId++}`,
        mode,
        name: value,
        style,
        color,
        page: preview.index,
        x: Number(placement.x.toFixed(4)),
        y: Number(placement.y.toFixed(4)),
        scale: placement.scale,
        includeDate: includeDate(),
      };
    }
    if (!hasInk || !drawingUrl) {
      if (!strict) return undefined;
      fail('Draw your signature in the pad before signing.');
      pad.focus();
      return 'invalid';
    }
    return {
      id: `sig-${nextPinnedId++}`,
      mode,
      name: '',
      drawing: drawingUrl,
      aspect: pad.width / pad.height,
      style,
      color,
      page: preview.index,
      x: Number(placement.x.toFixed(4)),
      y: Number(placement.y.toFixed(4)),
      scale: placement.scale,
      includeDate: includeDate(),
    };
  }

  function toSpec(entry: PinnedSignature): SignPlacementSpec {
    return {
      mode: entry.mode,
      name: entry.name,
      style: entry.style,
      color: entry.color,
      page: entry.page + 1,
      x: Number(entry.x.toFixed(4)),
      y: Number(entry.y.toFixed(4)),
      scale: Math.round(entry.scale * 100),
      includeDate: entry.includeDate,
      ...(entry.mode === 'drawn' && entry.drawing ? { drawing: entry.drawing } : {}),
    };
  }

  function reset(keepWorkspace = isApp) {
    session.abort();
    session = new AbortController();
    drag = undefined;
    if (current) void current.pdf.close().catch(() => {});
    current = undefined;
    dimsCache.clear();
    dims = undefined;
    placement = { x: 0.08, y: 0.72, scale: 1 };
    pinned = [];
    activeDirty = true;
    hasInk = false;
    drawingUrl = undefined;
    pad.getContext('2d')?.clearRect(0, 0, pad.width, pad.height);
    name.value = '';
    counter.textContent = '0/80';
    modeInputs.forEach((input) => { input.checked = input.value === 'typed'; });
    styleInputs.forEach((input) => { input.checked = input.value === 'classic'; });
    colorInputs.forEach((input) => { input.checked = input.value === 'black'; });
    size.value = '100';
    if (includeDateInput) includeDateInput.checked = true;
    typedBlock.hidden = false;
    styleBlock.hidden = false;
    drawBlock.hidden = true;
    renderPinnedList();
    preview.set();
    overlay.replaceChildren();
    position.textContent = '';
    error.textContent = '';
    status.textContent = '';
    pickError.textContent = '';
    clearResult();
    setBusy(false);
    workspace.hidden = true;
    if (keepWorkspace) document.body.classList.add('tool-workspace-active', 'app-empty');
    else document.body.classList.remove('tool-workspace-active');
  }

  async function select(file: File) {
    if (busy) return;
    const message = workspace.hidden ? pickError : error;
    message.textContent = '';
    if (file.size > signPdfLimits.bytes) {
      message.textContent = 'Choose a PDF no larger than 10 MB.';
      return;
    }
    session.abort();
    session = new AbortController();
    const { signal } = session;
    const before = current;
    setBusy(true);
    try {
      const { openLocalPdf } = await import('./local-pdf');
      const pdf = await openLocalPdf(file, { signal, maxPages: signPdfLimits.pages });
      if (signal.aborted) {
        await pdf.close();
        return;
      }
      if (before) void before.pdf.close().catch(() => {});
      current = { file, pdf };
      placement = { x: 0.08, y: 0.72, scale: 1 };
      pinned = [];
      activeDirty = true;
      size.value = '100';
      clearResult();
      error.textContent = '';
      status.textContent = '';
      const filename = workspace.querySelector<HTMLElement>('[data-editor-meta]')!;
      filename.textContent = file.name;
      filename.title = file.name;
      workspace.hidden = false;
      document.body.classList.add('tool-workspace-active');
      document.body.classList.remove('app-empty');
      const last = pdf.pageCount - 1;
      dimsCache.clear();
      const box = await pdf.pageSize(pdf.pageCount, true);
      if (signal.aborted) return;
      dimsCache.set(last, box);
      dims = box;
      placement = {
        x: clampPlacement(40 / Math.max(80, box.width)),
        y: clampPlacement(1 - 98 / Math.max(120, box.height)),
        scale: 1,
      };
      preview.set({
        length: pdf.pageCount,
        label: (index) => `Page ${index + 1}`,
        size: async (index) => {
          const cached = dimsCache.get(index);
          if (cached) return cached;
          const b = await pdf.pageSize(index + 1, true);
          dimsCache.set(index, b);
          return b;
        },
        render: (index, scale, request) =>
          pdf.renderPage(index + 1, { scale, maxSide: 4_000, maxPixels: 16_000_000, signal: request }),
      }, last);
      renderChip();
      title.focus();
    } catch (cause) {
      if (!signal.aborted) message.textContent = cause instanceof ToolError ? cause.message : 'This PDF could not be opened.';
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }

  function overlayPoint(event: PointerEvent): Placement {
    const bounds = overlay.getBoundingClientRect();
    return {
      x: clampPlacement((event.clientX - bounds.left) / Math.max(1, bounds.width)),
      y: clampPlacement((event.clientY - bounds.top) / Math.max(1, bounds.height)),
      scale: placement.scale,
    };
  }

  function onChipDown(event: PointerEvent) {
    if (busy || !current || !event.isPrimary || event.button !== 0 || drag) return;
    event.preventDefault();
    activeDirty = true;
    const bounds = overlay.getBoundingClientRect();
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag = { pointer: event.pointerId, originX: event.clientX, originY: event.clientY, width: bounds.width, height: bounds.height };
  }

  function onChipMove(event: PointerEvent) {
    if (drag?.pointer !== event.pointerId) return;
    placement = {
      x: clampPlacement(placement.x + (event.clientX - drag.originX) / Math.max(1, drag.width)),
      y: clampPlacement(placement.y + (event.clientY - drag.originY) / Math.max(1, drag.height)),
      scale: placement.scale,
    };
    drag.originX = event.clientX;
    drag.originY = event.clientY;
    renderChip();
  }

  function onChipUp(event: PointerEvent) {
    if (drag?.pointer !== event.pointerId) return;
    drag = undefined;
    announce();
    (event.currentTarget as HTMLElement).focus();
  }

  function onChipKey(event: KeyboardEvent) {
    const step = event.shiftKey ? 0.05 : 0.01;
    let next: Placement | undefined;
    if (event.key === 'ArrowLeft') next = { ...placement, x: placement.x - step };
    else if (event.key === 'ArrowRight') next = { ...placement, x: placement.x + step };
    else if (event.key === 'ArrowUp') next = { ...placement, y: placement.y - step };
    else if (event.key === 'ArrowDown') next = { ...placement, y: placement.y + step };
    else return;
    event.preventDefault();
    activeDirty = true;
    placement = { x: clampPlacement(next.x), y: clampPlacement(next.y), scale: placement.scale };
    renderChip();
    announce();
  }

  function refreshDrawing() {
    drawingUrl = hasInk ? pad.toDataURL('image/png') : undefined;
    activeDirty = true;
    renderChip();
  }

  function drawStroke(event: PointerEvent) {
    const context = pad.getContext('2d');
    if (!context) return;
    const bounds = pad.getBoundingClientRect();
    const scaleX = pad.width / Math.max(1, bounds.width);
    const scaleY = pad.height / Math.max(1, bounds.height);
    return {
      x: (event.clientX - bounds.left) * scaleX,
      y: (event.clientY - bounds.top) * scaleY,
      context,
    };
  }

  let pen: { pointer: number; x: number; y: number; moved: number } | undefined;
  pad.addEventListener('pointerdown', (event) => {
    if (busy || !event.isPrimary || event.button !== 0 || pen) return;
    event.preventDefault();
    pad.setPointerCapture(event.pointerId);
    const point = drawStroke(event)!;
    point.context.strokeStyle = inks[selected(colorInputs, 'black')] ?? inks.black;
    point.context.lineWidth = 6;
    point.context.lineCap = 'round';
    point.context.lineJoin = 'round';
    point.context.beginPath();
    point.context.moveTo(point.x, point.y);
    pen = { pointer: event.pointerId, x: point.x, y: point.y, moved: 0 };
  });
  pad.addEventListener('pointermove', (event) => {
    if (pen?.pointer !== event.pointerId) return;
    event.preventDefault();
    const point = drawStroke(event)!;
    pen.moved += Math.abs(point.x - pen.x) + Math.abs(point.y - pen.y);
    point.context.lineTo(point.x, point.y);
    point.context.stroke();
    pen.x = point.x;
    pen.y = point.y;
  });
  const endStroke = (event: PointerEvent) => {
    if (pen?.pointer !== event.pointerId) return;
    if (pen.moved > 4) hasInk = true;
    pen = undefined;
    refreshDrawing();
  };
  pad.addEventListener('pointerup', endStroke);
  pad.addEventListener('pointercancel', () => { pen = undefined; });

  stage.addEventListener('click', (event) => {
    if (busy || !current || event.target !== overlay) return;
    const point = overlayPoint(event);
    activeDirty = true;
    placement = { x: point.x, y: point.y, scale: placement.scale };
    renderChip();
    announce();
  });
  stage.addEventListener('pointermove', onChipMove);
  stage.addEventListener('pointerup', onChipUp);
  stage.addEventListener('pointercancel', () => { drag = undefined; });

  name.addEventListener('input', () => {
    counter.textContent = `${name.value.length}/80`;
    activeDirty = true;
    if (!latinPattern.test(name.value)) {
      error.textContent = 'Use Latin letters, numbers and common punctuation so the signature font can draw every character.';
    } else if (error.textContent.startsWith('Use Latin') || error.textContent.startsWith('Enter the name')) {
      error.textContent = '';
    }
    renderChip();
  });
  for (const input of modeInputs) {
    input.addEventListener('change', () => {
      const drawn = selected(modeInputs, 'typed') === 'drawn';
      typedBlock.hidden = drawn;
      styleBlock.hidden = drawn;
      drawBlock.hidden = !drawn;
      activeDirty = true;
      error.textContent = '';
      renderChip();
    });
  }
  for (const input of [...styleInputs, ...colorInputs]) {
    input.addEventListener('change', () => {
      activeDirty = true;
      renderChip();
    });
  }
  includeDateInput?.addEventListener('change', () => {
    activeDirty = true;
    renderChip();
  });
  size.addEventListener('input', () => {
    activeDirty = true;
    placement = { ...placement, scale: Number(size.value) / 100 };
    renderChip();
  });
  clearDrawing.addEventListener('click', () => {
    pad.getContext('2d')?.clearRect(0, 0, pad.width, pad.height);
    hasInk = false;
    drawingUrl = undefined;
    activeDirty = true;
    renderChip();
    pad.focus();
  });

  addSignature?.addEventListener('click', () => {
    if (!current || busy) return;
    if (pinned.length >= maxPinnedSignatures) {
      fail(`Keep signatures to ${maxPinnedSignatures} or fewer. Remove one before adding another.`);
      return;
    }
    const snapshot = activeSnapshot(true);
    if (!snapshot || snapshot === 'invalid') return;
    pinned.push(snapshot);
    activeDirty = false;
    clearResult();
    error.textContent = '';
    status.textContent = `Signature added to page ${snapshot.page + 1} (${pinned.length} placed). Click any page to add another.`;
    renderChip();
  });

  sign.addEventListener('click', async () => {
    if (!current || busy) return;
    const { signal } = session;
    const { file } = current;
    const specs: SignPlacementSpec[] = pinned.map(toSpec);
    if (activeDirty || !specs.length) {
      const active = activeSnapshot(specs.length === 0);
      if (active === 'invalid') return;
      if (active) specs.push(toSpec(active));
    }
    if (!specs.length) {
      if (selected(modeInputs, 'typed') === 'typed') checkName();
      else fail('Draw your signature in the pad before signing.');
      return;
    }
    clearResult();
    setBusy(true);
    error.textContent = '';
    status.textContent = 'Signing…';
    try {
      const { signPdf } = await import('./sign-pdf');
      const [first] = specs;
      const outputs = await signPdf({
        files: { pdf: [file] },
        fields: specs.length === 1
          ? {
            mode: first.mode,
            name: first.name ?? '',
            style: first.style ?? 'classic',
            color: first.color ?? 'black',
            page: first.page ?? preview.index + 1,
            x: first.x ?? Number(placement.x.toFixed(4)),
            y: first.y ?? Number(placement.y.toFixed(4)),
            scale: first.scale ?? Math.round(placement.scale * 100),
            includeDate: first.includeDate ?? true,
            ...(first.mode === 'drawn' && first.drawing ? { drawing: first.drawing } : {}),
          }
          : { signatures: JSON.stringify(specs) },
        messages: {},
        signal,
        onDispose: () => {},
      });
      if (signal.aborted) return;
      const [output] = outputs;
      url = URL.createObjectURL(output.blob);
      download.href = url;
      download.download = output.filename;
      download.textContent = 'Download PDF';
      download.title = output.filename;
      summary.textContent = specs.length === 1
        ? `Signed on page ${first.page ?? preview.index + 1} · ${fileSize(output.blob.size, locale)}`
        : `${specs.length} signatures placed · ${fileSize(output.blob.size, locale)}`;
      exportActions.setResult(output.blob, output.filename);
      result.hidden = false;
      status.textContent = '';
      result.scrollIntoView({ block: 'nearest' });
      download.focus();
    } catch (cause) {
      if (!signal.aborted) fail(cause instanceof ToolError ? cause.message : 'This PDF could not be signed.');
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  });

  adjust.addEventListener('click', () => {
    clearResult();
    status.textContent = '';
    error.textContent = '';
    sign.focus();
  });
  startOver.addEventListener('click', () => {
    reset(true);
    choose.focus();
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
  document.querySelector('[data-app-reset]')?.addEventListener('click', () => { reset(true); choose.focus(); });
  window.addEventListener('pagehide', () => reset());
}
