import { copyPdfPages, loadEditablePdf, savePdf } from '../../pdf/edit-pdf';
import { pdfLimits } from '../../pdf/limits';
import { describeGroup, pageNumbers } from '../../pdf/page-ranges';
import { addResult, pdfStem } from '../../pdf/pdf-files';
import { ToolError, type ToolProcessor, type ToolResult } from '../../types';

export const process: ToolProcessor = async ({ files, fields, signal }) => {
  const file = files.pdf[0];
  const pdf = await loadEditablePdf(file, signal);
  const count = pdf.getPageCount();
  const raw = String(fields.ranges ?? '').trim();
  if (fields.mode === 'ranges' && !raw) {
    throw new ToolError('Enter at least one page or range, such as 1 or 2–4.');
  }
  let groups: number[][];
  let everyN: number | undefined;
  if (fields.mode === 'every-n') {
    everyN = Number(fields.per);
    if (!Number.isSafeInteger(everyN) || everyN < 1) {
      throw new ToolError('Enter pages per file as a whole number of 1 or more.');
    }
    if (everyN > count) everyN = count;
    groups = [];
    for (let first = 1; first <= count; first += everyN) {
      groups.push(Array.from({ length: Math.min(everyN, count - first + 1) }, (_, offset) => first + offset));
    }
  } else {
    groups = fields.mode === 'ranges'
      ? raw.split(';').map((group) => pageNumbers(group, count))
      : pdf.getPageIndices().map((index) => [index + 1]);
  }
  if (groups.length > pdfLimits.exports) {
    throw new ToolError('Create up to 30 files per run. Select a smaller set of custom ranges.');
  }
  const results: ToolResult[] = [];
  for (const [index, numbers] of groups.entries()) {
    signal.throwIfAborted();
    const output = await copyPdfPages(pdf, numbers);
    const suffix = fields.mode === 'pages' ? `page-${numbers[0]}` : `part-${index + 1}`;
    addResult(results, await savePdf(output, `${pdfStem(file.name)}-${suffix}.pdf`, signal));
    results[results.length - 1].note = describeGroup(numbers);
  }
  return results;
};
