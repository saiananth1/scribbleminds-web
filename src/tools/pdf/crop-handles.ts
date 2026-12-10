import { cropSides, type CropMargins } from './page-state';

const handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const;
type Handle = (typeof handles)[number];

export interface CropHandlesOptions {
  sheet: HTMLElement;
  mask: HTMLElement;
  marginInputs: NodeListOf<HTMLInputElement>;
  onChange: () => void;
  onBeforeDrag?: () => void;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, Math.round(value * 10) / 10));
}

export function attachCropHandles({ sheet, mask, marginInputs, onChange, onBeforeDrag }: CropHandlesOptions) {
  const bySide = Object.fromEntries(
    Array.from(marginInputs).map((input) => [input.dataset.margin as keyof CropMargins, input]),
  ) as Record<keyof CropMargins, HTMLInputElement>;

  for (const dir of handles) {
    const knob = document.createElement('span');
    knob.className = `pdf-crop-handle handle-${dir}`;
    knob.dataset.cropHandle = dir;
    knob.setAttribute('aria-hidden', 'true');
    mask.append(knob);
  }

  let drag: {
    pointerId: number;
    handle: Handle | 'move';
    startX: number;
    startY: number;
    rect: DOMRect;
    initial: CropMargins;
  } | undefined;

  function readCurrent(): CropMargins {
    const read = (side: keyof CropMargins) => {
      const value = bySide[side]?.valueAsNumber;
      return Number.isFinite(value) ? Math.max(0, Math.min(95, value)) : 0;
    };
    return { top: read('top'), right: read('right'), bottom: read('bottom'), left: read('left') };
  }

  function applyMargins(next: CropMargins) {
    for (const side of cropSides) {
      if (bySide[side]) bySide[side].value = String(next[side]);
    }
    onChange();
  }

  mask.addEventListener('pointerdown', (event) => {
    const target = event.target as HTMLElement | null;
    const handle = (target?.dataset.cropHandle as Handle | undefined) ?? 'move';
    const rect = sheet.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    event.preventDefault();
    onBeforeDrag?.();
    mask.setPointerCapture(event.pointerId);
    drag = {
      pointerId: event.pointerId,
      handle,
      startX: event.clientX,
      startY: event.clientY,
      rect,
      initial: readCurrent(),
    };
  });

  mask.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const dx = ((event.clientX - drag.startX) / drag.rect.width) * 100;
    const dy = ((event.clientY - drag.startY) / drag.rect.height) * 100;
    const { initial, handle } = drag;
    const next: CropMargins = { ...initial };

    if (handle === 'move') {
      const width = 100 - initial.left - initial.right;
      const height = 100 - initial.top - initial.bottom;
      const left = clamp(initial.left + dx, 0, 100 - width);
      const top = clamp(initial.top + dy, 0, 100 - height);
      next.left = left;
      next.right = clamp(100 - width - left, 0, 95);
      next.top = top;
      next.bottom = clamp(100 - height - top, 0, 95);
    } else {
      if (handle.includes('n')) next.top = clamp(initial.top + dy, 0, 95 - initial.bottom);
      if (handle.includes('s')) next.bottom = clamp(initial.bottom - dy, 0, 95 - initial.top);
      if (handle.includes('w')) next.left = clamp(initial.left + dx, 0, 95 - initial.right);
      if (handle.includes('e')) next.right = clamp(initial.right - dx, 0, 95 - initial.left);
    }
    applyMargins(next);
  });

  const stop = (event: PointerEvent) => {
    if (drag && event.pointerId === drag.pointerId) drag = undefined;
  };
  mask.addEventListener('pointerup', stop);
  mask.addEventListener('pointercancel', stop);
}
