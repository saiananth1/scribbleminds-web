import { stampPdf } from '../../pdf/stamp-pdf';
import type { ToolProcessor } from '../../types';

export const process: ToolProcessor = (job) => stampPdf(job, 'watermarked');
