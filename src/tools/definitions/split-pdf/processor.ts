import { copyPdfPages, loadEditablePdf, savePdf } from '../../pdf/edit-pdf';
import { pdfLimits } from '../../pdf/limits';
import { describeGroup, pageNumbers } from '../../pdf/page-ranges';
import { splitEveryN, splitPerFileError } from '../../pdf/split-groups';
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
  if (fields.mode === 'every-n') {
    const everyN = Number(fields.per);
    if (!Number.isSafeInteger(everyN) || everyN < 1) {
      throw new ToolError(splitPerFileError);
    }
    groups = splitEveryN(count, everyN);
  } else {
    groups = fields.mode === 'ranges'
      ? raw.split(';').map((group) => pageNumbers(group, count))
      : pdf.getPageIndices().map((index) => [index + 1]);
  }
  if (groups.length > pdfLimits.exports) {
    throw new ToolError(fields.mode === 'ranges'
      ? 'Create up to 30 files per run. Select a smaller set of custom ranges.'
      : fields.mode === 'every-n'
        ? 'Create up to 30 files per run. Increase Pages per file or use Custom ranges.'
        : 'Create up to 30 files per run. Choose fewer pages or use Every N pages.');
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
