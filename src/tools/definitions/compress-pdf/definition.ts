import type { ToolMarketingContent } from '../../types';
import { advancedPdfTool } from '../../pdf/advanced-definition';

const base = advancedPdfTool('compress-pdf', 100, [{
  id: 'level',
  kind: 'radio',
  initial: 'basic',
  values: ['basic', 'moderate', 'strong'],
}], {
  title: 'Compress PDF',
  description: 'Reduce PDF file size in your browser: Basic lossless cleanup, or Moderate and Strong image rebuilds for smaller files. Best for portal upload limits.',
  searchTerms: ['compress pdf', 'reduce pdf size', 'shrink pdf', 'optimize pdf'],
  action: 'Compress PDF',
  fields: {
    level: {
      label: 'Compression strength',
      hint: 'Basic keeps text selectable. Moderate and Strong rebuild pages as images, so text becomes pixels and cannot be selected.',
      choices: {
        basic: 'Basic — lossless cleanup, keeps selectable text and page size',
        moderate: 'Moderate — pages become images up to 1,700 px, text not selectable',
        strong: 'Strong — heavier image compression up to 1,100 px, small text may blur',
      },
    },
  },
  limitations: ['Optimization rewrites the file structure. Scanned-image PDFs may shrink only slightly.', 'Exporting rewrites the file and can invalidate existing certificate signatures.', 'Basic keeps selectable text and page dimensions; already-compact files may stay the same size or grow slightly.', 'Moderate and Strong rebuild every page as an image (about 1700 px and 1100 px long edge at reduced quality): text becomes pixels and cannot be selected, and small text may blur.'],
  instructions: ['Choose a PDF up to 10 MB.', 'Pick a compression strength and read the approximate estimate.', 'Compress PDF and download the optimized copy.'],
});

export default {
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      seo: {
        title: 'Compress PDF — Compare Three Compression Levels',
        description: 'Shrink a PDF in your browser. Keep text selectable with Basic, or try Moderate or Strong for scans. Compare the result with your upload limit.',
        heading: 'Compress PDF',
      },
      marketing: {
        subtitle: 'Keep text searchable in reports and forms, or shrink scanned pages to fit an upload limit.',
        features: [],
        howToHeading: 'How to compress a PDF',
        howToSteps: [
          'Choose an unlocked PDF up to 10 MB and 100 pages.',
          'Pick a compression level, check the estimate and select Compress PDF.',
          'Download the PDF and check the file size and fine print.',
        ],
        faqsHeading: 'Compress PDF',
        faqs: [
          {
            question: 'Can I compress to a specific size, such as 500 KB?',
            answer: 'You can’t set an exact size. Check the finished file against your limit. If it’s still too large, choose “Try another compress option” to change levels without selecting the file again.',
          },
          {
            question: 'Why did my PDF get bigger after compression?',
            answer: 'Basic can add a few bytes to an already compact file. With Moderate or Strong, a picture of a page of text can take up more space than the text itself.',
          },
          {
            question: 'Will the page size change?',
            answer: 'All three levels keep the same page dimensions. Strong can soften small print, so zoom in to check numbers and footnotes.',
          },
          {
            question: 'Can I compress a password-protected PDF?',
            answer: 'Open it in Unlock PDF and enter its password. Then select the unlocked copy here.',
          },
          {
            question: 'Does Compress PDF upload the document?',
            answer: 'Compression runs on your device. Downloading also stays local. Creating a private share is a separate action that uploads the finished file.',
          },
        ],
        relatedSlugs: ['delete-pdf-pages', 'split-pdf', 'unlock-pdf', 'merge-pdf', 'pdf-converter'],
      } satisfies ToolMarketingContent,
    },
  },
} satisfies typeof base;
