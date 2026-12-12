import type { WorkbenchSuiteId, WorkbenchSuiteProcessor } from '../types';

const loaders: Record<WorkbenchSuiteId, () => Promise<WorkbenchSuiteProcessor>> = {
  files: async () => (await import('./files-suite')).processFilesSuite,
  security: async () => (await import('./security-suite')).processSecuritySuite,
  text: async () => (await import('./text-suite')).processTextSuite,
  data: async () => (await import('./data-suite')).processDataSuite,
  developer: async () => (await import('./dev-suite')).processDevSuite,
  utilities: async () => (await import('./calc-suite')).processCalcSuite,
  design: async () => (await import('./design-suite')).processDesignSuite,
  media: async () => (await import('./media-suite')).processMediaSuite,
  social: async () => (await import('./social-suite')).processSocialSuite,
  images: async () => (await import('./images-workbench-suite')).processImagesWorkbenchSuite,
  pdf: async () => (await import('./pdf-workbench-suite')).processPdfWorkbenchSuite,
};

export async function loadWorkbenchSuite(suite: WorkbenchSuiteId): Promise<WorkbenchSuiteProcessor> {
  return loaders[suite]();
}
