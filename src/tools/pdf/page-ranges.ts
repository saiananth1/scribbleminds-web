import { ToolError } from '../types';

export function pageNumbers(raw: string, total: number): number[] {
  const pages = new Set<number>();
  for (const value of raw.split(',')) {
    const match = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(value.trim());
    const first = Number(match?.[1]);
    const last = Number(match?.[2] ?? match?.[1]);
    if (!match || !Number.isSafeInteger(first) || !Number.isSafeInteger(last)
      || first < 1 || last > total || last < first) {
      throw new ToolError(`Use page numbers from 1 to ${total} and ascending ranges, such as 1 or 2–4.`);
    }
    for (let page = first; page <= last; page += 1) pages.add(page);
  }
  return [...pages];
}

/** Compact page-range context such as "Pages 5, 7–9 · 4 pages" or "Page 3 · 1 page". */
export function describeGroup(numbers: readonly number[]): string {
  const ranges: string[] = [];
  let first = numbers[0];
  let last = numbers[0];
  for (const page of numbers.slice(1)) {
    if (page === last + 1) {
      last = page;
    } else {
      ranges.push(first === last ? String(first) : `${first}–${last}`);
      first = last = page;
    }
  }
  ranges.push(first === last ? String(first) : `${first}–${last}`);
  const label = numbers.length === 1 ? `Page ${ranges[0]}` : `Pages ${ranges.join(', ')}`;
  return `${label} · ${numbers.length} ${numbers.length === 1 ? 'page' : 'pages'}`;
}
