import { convertDocument } from '../../documents/browser-convert';
import { csvPdf } from '../../documents/csv-pdf';
import type { ToolProcessor } from '../../types';

export const process: ToolProcessor = (job) => convertDocument(job, csvPdf, Infinity);
