import { imageProcessor } from '../../image/process-image';

export const process = imageProcessor({ from: 'avif', to: 'webp' });
