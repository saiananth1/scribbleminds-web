export interface PageEdit {
  /** One-based page index in the original file. */
  source: number;
  checked: boolean;
  /** Clockwise rotation to add to the original rotation. */
  rotation: number;
}

export const cropSides = ['top', 'right', 'bottom', 'left'] as const;
export type CropMargins = Record<(typeof cropSides)[number], number>;

export function normalizeRotation(angle: number) {
  return ((angle % 360) + 360) % 360;
}
