import { signPdf } from '../../pdf/sign-pdf';
import type { ToolProcessor } from '../../types';

export const process: ToolProcessor = (job) => signPdf(job);
