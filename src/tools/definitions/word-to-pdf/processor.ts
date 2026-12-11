import { convertOfficeToPdf, pdfFilename } from '../../office/convert-office';
import type { ToolProcessor } from '../../types';

export const process: ToolProcessor = async (job) => {
  const pdf = await convertOfficeToPdf(job, 'document');
  const bytes = Uint8Array.from(pdf);
  const [file] = job.files.document;
  return [{ blob: new Blob([bytes.buffer], { type: 'application/pdf' }), filename: pdfFilename(file?.name ?? 'document.docx') }];
};
