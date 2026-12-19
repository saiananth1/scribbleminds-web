import { cropSides, type CropMargins } from './page-state';

const handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const;
type Handle = (typeof handles)[number];

const handleLabels: Record<Handle, string> = {
  nw: 'Crop handle top left corner',
  n: 'Crop handle top edge',
  ne: 'Crop handle top right corner',
  e: 'Crop handle right edge',
  se: 'Crop handle bottom right corner',
  s: 'Crop handle bottom edge',
  sw: 'Crop handle bottom left corner',
  w: 'Crop handle left edge',
};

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
    const knob = document.createElement('button');
    knob.type = 'button';
    knob.className = `pdf-crop-handle handle-${dir}`;
    knob.dataset.cropHandle = dir;
    knob.setAttribute('aria-label', `${handleLabels[dir]}. Arrow keys adjust by 1 percent, shift plus arrows by 5 percent.`);
    knob.addEventListener('keydown', (event) => {
      if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      onBeforeDrag?.();
      const step = event.shiftKey ? 5 : 1;
      const current = readCurrent();
      const next: CropMargins = { ...current };
      const vertical = dir.includes('n') ? 'top' : dir.includes('s') ? 'bottom' : null;
      const horizontal = dir.includes('w') ? 'left' : dir.includes('e') ? 'right' : null;
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        if (!vertical) return;
        const growing = event.key === 'ArrowDown';
        if (vertical === 'top') next.top = clamp(current.top + (growing ? step : -step), 0, 95 - current.bottom);
        else next.bottom = clamp(current.bottom + (growing ? -step : step), 0, 95 - current.top);
      } else {
        if (!horizontal) return;
        if (horizontal === 'left') next.left = clamp(current.left + (event.key === 'ArrowRight' ? step : -step), 0, 95 - current.right);
        else next.right = clamp(current.right + (event.key === 'ArrowRight' ? -step : step), 0, 95 - current.left);
      }
      applyMargins(next);
      knob.focus();
    });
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
    if (target?.dataset.cropHandle && target instanceof HTMLButtonElement && event.pointerType === 'mouse' && event.button !== 0) return;
    const handle = (target?.dataset.cropHandle as Handle | undefined) ?? 'move';
    const rect = (mask.parentElement ?? sheet).getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    // Let keyboard focus land on handles without starting a drag.
    if (event.target instanceof HTMLButtonElement && document.activeElement !== event.target) {
      (event.target as HTMLButtonElement).focus({ preventScroll: true });
    }
    event.preventDefault();
    onBeforeDrag?.();
    try {
      mask.setPointerCapture(event.pointerId);
    } catch {
      // Ignore capture failures (e.g. synthetic events in tests).
    }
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
