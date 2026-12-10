/**
 * Shared every-N split grouping used by the Split PDF processor and the
 * browser-workflow split assist preview. Single source of truth so the
 * preview and the export always agree on group boundaries.
 */

export const splitPerFileError = 'Enter pages per file as a whole number of 1 or more.';

export function splitEveryN(count: number, per: number): number[][] {
  const step = Math.min(per, count);
  const groups: number[][] = [];
  for (let first = 1; first <= count; first += step) {
    groups.push(Array.from({ length: Math.min(step, count - first + 1) }, (_, offset) => first + offset));
  }
  return groups;
}
