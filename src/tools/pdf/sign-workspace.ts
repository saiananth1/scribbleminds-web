import { signatureLayout, type styleFonts } from './sign-layout';
import { textLayer, addLine } from './preview-text';
import type { PageSize } from './page-layout';
import { signPdfLimits } from '../definitions/sign-pdf/definition';
import { canShareResult, openShareResult } from '../../sharing/share-client';
import { ToolError, type ToolResult } from '../types';
import type { LocalPdf } from './local-pdf';
import { attachPagePreview } from './page-preview';
import { summarizeResults } from '../result-summary';
import type { Locale } from '../../i18n';

interface Placement { x: number; y: number; scale: number }

const inks: Record<string, string> = { black: '#000000', blue: '#2251ff', red: '#d51f31' };
const latinPattern = /^[\u0020-\u007E\u00A0-\u00FF]*$/;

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
  const overlay = root.querySelector<HTMLElement>('[data-overlay]')!;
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
  const sign = root.querySelector<HTMLButtonElement>('[data-sign]')!;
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
  const modeInputs = [...root.querySelectorAll<HTMLInputElement>('input[data-mode]')];
  const styleInputs = [...root.querySelectorAll<HTMLInputElement>('input[data-style]')];
  const colorInputs = [...root.querySelectorAll<HTMLInputElement>('input[data-color]')];
  const isApp = document.body.classList.contains('app-shell');
  let current: { file: File; pdf: LocalPdf } | undefined;
  let session = new AbortController();
  let placement: Placement = { x: 0.08, y: 0.72, scale: 1 };
  let hasInk = false;
  let drawingUrl: string | undefined;
  let url: string | undefined;
  let artifact: ToolResult | undefined;
  let busy = false;
  let drag: { pointer: number; originX: number; originY: number; width: number; height: number } | undefined;

  let dims: PageSize | undefined;
  const preview = attachPagePreview(root, (index) => {
    const source = current;
    if (!source) return;
    void source.pdf.pageSize(index + 1, true).then(box => {
      if (source !== current || preview.index !== index) return;
      dims = box;
      renderChip();
      announce();
    }).catch(() => { /* The preview reports page loading errors. */ });
    announce();
  });

  const selected = (inputs: HTMLInputElement[], fallback: string) =>
    inputs.find((input) => input.checked)?.value ?? fallback;

  function announce() {
    if (!current) {
      position.textContent = '';
      return;
    }
    const vertical = zoneName(placement.y, 'top', 'middle', 'bottom');
    const horizontal = zoneName(placement.x, 'left', 'centre', 'right');
    position.textContent = `Signature at ${vertical} ${horizontal}, page ${preview.index + 1} of ${current.pdf.pageCount}.`;
  }

  function renderChip() {
    if (!current || !dims) {
      overlay.replaceChildren();
      return;
    }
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
    const drawn = selected(modeInputs, 'typed') === 'drawn';
    const style = selected(styleInputs, 'classic') as keyof typeof styleFonts;
    const text = name.value.trim() || 'Your signature';
    const layout = signatureLayout(dims, placement, text, style, drawn ? pad.width / pad.height : undefined);
    placement.x = layout.left / dims.width;
    placement.y = layout.top / dims.height;
    chip.style.left = `${placement.x * 100}%`;
    chip.style.top = `${placement.y * 100}%`;
    chip.style.width = `${layout.width / dims.width * 100}%`;
    chip.style.height = `${layout.height / dims.height * 100}%`;
    chip.style.color = inks[selected(colorInputs, 'black')] ?? inks.black;
    const layer = textLayer(layout);
    layer.style.fontFamily = 'Helvetica, Arial, sans-serif';
    chip.replaceChildren(layer);
    if (drawn && drawingUrl) {
      const image = document.createElement('img');
      image.src = drawingUrl;
      image.alt = 'Drawn signature preview';
      image.style.cssText = `position:absolute;top:0;left:0;width:${layout.markWidth / layout.width * 100}%;pointer-events:none`;
      chip.append(image);
    } else if (drawn) {
      addLine(layer, 'Draw in the pad to preview', 0, layout.markHeight / 2,
        Math.min(layout.labelSize, layout.markHeight / 2), layout.width);
    } else {
      const line = addLine(layer, text, layout.offset, layout.size, layout.size, layout.markWidth);
      line.style.fontStyle = 'italic';
      if (style === 'handwritten') line.style.fontFamily = '"Times New Roman", serif';
      if (style === 'bold') line.style.fontFamily = '"Courier New", monospace';
      const rule = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      rule.setAttribute('d', `M0 ${layout.markHeight}h${layout.ruleWidth}`);
      rule.setAttribute('stroke', 'currentColor');
      rule.setAttribute('stroke-width', String(Math.min(1, layout.size / 5)));
      layer.append(rule);
    }
    addLine(layer, layout.label, 0, layout.labelBaseline, layout.labelSize, layout.labelWidth).style.fill = '#333';
    sizeValue.textContent = `${size.value}%`;
    announce();
  }

  function setBusy(value: boolean) {
    busy = value;
    name.disabled = value;
    sign.disabled = value;
    replace.disabled = value;
    sign.textContent = value ? 'Signing…' : 'Sign PDF';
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

  function reset(keepWorkspace = isApp) {
    session.abort();
    session = new AbortController();
    drag = undefined;
    if (current) void current.pdf.close().catch(() => {});
    current = undefined;
    dims = undefined;
    placement = { x: 0.08, y: 0.72, scale: 1 };
    hasInk = false;
    drawingUrl = undefined;
    pad.getContext('2d')?.clearRect(0, 0, pad.width, pad.height);
    name.value = '';
    counter.textContent = '0/80';
    modeInputs.forEach((input) => { input.checked = input.value === 'typed'; });
    styleInputs.forEach((input) => { input.checked = input.value === 'classic'; });
    colorInputs.forEach((input) => { input.checked = input.value === 'black'; });
    size.value = '100';
    typedBlock.hidden = false;
    styleBlock.hidden = false;
    drawBlock.hidden = true;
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
      const box = await pdf.pageSize(pdf.pageCount, true);
      if (signal.aborted) return;
      dims = box;
      placement = {
        x: clampPlacement(40 / Math.max(80, box.width)),
        y: clampPlacement(1 - 98 / Math.max(120, box.height)),
        scale: 1,
      };
      preview.set({
        length: pdf.pageCount,
        label: (index) => `Page ${index + 1}`,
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
    placement = { x: clampPlacement(next.x), y: clampPlacement(next.y), scale: placement.scale };
    renderChip();
    announce();
  }

  function refreshDrawing() {
    drawingUrl = hasInk ? pad.toDataURL('image/png') : undefined;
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

  overlay.addEventListener('click', (event) => {
    if (busy || !current || event.target !== overlay) return;
    const point = overlayPoint(event);
    placement = { x: point.x, y: point.y, scale: placement.scale };
    renderChip();
    announce();
  });
  overlay.addEventListener('pointermove', onChipMove);
  overlay.addEventListener('pointerup', onChipUp);
  overlay.addEventListener('pointercancel', () => { drag = undefined; });

  name.addEventListener('input', () => {
    counter.textContent = `${name.value.length}/80`;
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
      error.textContent = '';
      renderChip();
    });
  }
  for (const input of [...styleInputs, ...colorInputs]) input.addEventListener('change', renderChip);
  size.addEventListener('input', () => {
    placement = { ...placement, scale: Number(size.value) / 100 };
    renderChip();
  });
  clearDrawing.addEventListener('click', () => {
    pad.getContext('2d')?.clearRect(0, 0, pad.width, pad.height);
    hasInk = false;
    drawingUrl = undefined;
    renderChip();
    pad.focus();
  });

  sign.addEventListener('click', async () => {
    if (!current || busy) return;
    const { signal } = session;
    const { file, pdf } = current;
    const mode = selected(modeInputs, 'typed') === 'drawn' ? 'drawn' : 'typed';
    let typedName = '';
    if (mode === 'typed') {
      const checked = checkName();
      if (checked === undefined) return;
      typedName = checked;
    } else if (!hasInk || !drawingUrl) {
      fail('Draw your signature in the pad before signing.');
      pad.focus();
      return;
    }
    clearResult();
    setBusy(true);
    error.textContent = '';
    status.textContent = 'Signing…';
    try {
      const { signPdf } = await import('./sign-pdf');
      const outputs = await signPdf({
        files: { pdf: [file] },
        fields: {
          mode,
          name: typedName,
          style: selected(styleInputs, 'classic'),
          color: selected(colorInputs, 'black'),
          page: preview.index + 1,
          x: Number(placement.x.toFixed(4)),
          y: Number(placement.y.toFixed(4)),
          scale: Math.round(placement.scale * 100),
          ...(mode === 'drawn' ? { drawing: drawingUrl! } : {}),
        },
        messages: {},
        signal,
        onDispose: () => {},
      });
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
      status.textContent = `Your signed PDF is ready. ${pdf.pageCount} ${pdf.pageCount === 1 ? 'page' : 'pages'} signed on page ${preview.index + 1}.`;
      download.focus();
    } catch (cause) {
      if (!signal.aborted) fail(cause instanceof ToolError ? cause.message : 'This PDF could not be signed.');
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
