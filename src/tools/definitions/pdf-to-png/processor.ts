import { exportPages } from '../../pdf/export-pages';
import type { ToolProcessor } from '../../types';

export const process: ToolProcessor = (job) => exportPages(job, 'png');
