import { convertPdfToPdfA, pdfaFilename } from '../../office/convert-pdfa';
import type { ToolProcessor } from '../../types';

export const process: ToolProcessor = async (job) => {
  const pdfa = await convertPdfToPdfA(job, 'document');
  const bytes = Uint8Array.from(pdfa);
  const [file] = job.files.document;
  return [{ blob: new Blob([bytes.buffer], { type: 'application/pdf' }), filename: pdfaFilename(file?.name ?? 'document.pdf') }];
};
