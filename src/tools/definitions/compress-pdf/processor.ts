import { compressPdf } from '../../pdf/qpdf-client';
import type { ToolProcessor } from '../../types';

export const process: ToolProcessor = (job) => compressPdf(job);
