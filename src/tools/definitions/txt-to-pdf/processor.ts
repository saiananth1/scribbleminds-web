import { convertDocument } from '../../documents/browser-convert';
import { textPdf } from '../../documents/text-pdf';
import type { ToolProcessor } from '../../types';

export const process: ToolProcessor = (job) => convertDocument(job, textPdf);
