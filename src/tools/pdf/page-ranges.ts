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
