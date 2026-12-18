import { fileSize, type Locale } from '../i18n';

export interface NamedSize {
  name: string;
  size: number;
}

// These result labels use regular English plurals, including compound nouns.
export function resultCount(count: number, noun: string): string {
  return `${count.toLocaleString('en')} ${noun}${count === 1 ? '' : 's'}`;
}

export function deltaPercent(before: number, after: number): string {
  if (!before) return '0%';
  const value = Math.round(((after - before) / before) * 100);
  return `${value > 0 ? '+' : ''}${value}%`;
}

/**
 * One-line result summary: completion state, file name(s), output size and
 * file count, plus a before/after delta where a single input size exists
 * (compression first). Original Scribbleminds wording.
 */
export function summarizeResults(
  locale: Locale,
  inputs: readonly NamedSize[],
  outputs: readonly NamedSize[],
): string {
  const total = outputs.reduce((sum, item) => sum + item.size, 0);
  if (inputs.length === 1 && outputs.length === 1) {
    const [input] = inputs;
    const [output] = outputs;
    return `Done · ${input.name} · ${fileSize(input.size, locale)} → ${output.name} · ${fileSize(output.size, locale)} (${deltaPercent(input.size, output.size)})`;
  }
  const files = outputs.length;
  let summary = `Done · ${files} ${files === 1 ? 'file' : 'files'} · ${fileSize(total, locale)} total`;
  if (inputs.length === 1) {
    const [input] = inputs;
    summary += `, from ${input.name} · ${fileSize(input.size, locale)}`;
  }
  return `${summary}.`;
}

/** Strip the last extension for archive naming; never returns empty. */
export function fileStem(filename: string): string {
  return filename.replace(/\.[^.]+$/, '').trim() || 'download';
}
