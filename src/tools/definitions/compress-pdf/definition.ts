import type { ToolMarketingContent } from '../../types';
import { advancedPdfTool } from '../../pdf/advanced-definition';

const base = advancedPdfTool('compress-pdf', 100, [{
  id: 'level',
  kind: 'radio',
  initial: 'basic',
  values: ['basic', 'moderate', 'strong'],
}], {
  title: 'Compress PDF',
  description: 'Shrink a PDF in your browser while keeping text selectable. Choose lossless cleanup or compress photos and scans.',
  searchTerms: ['compress pdf', 'reduce pdf size', 'shrink pdf', 'optimize pdf'],
  action: 'Compress PDF',
  fields: {
    level: {
      label: 'Compression strength',
      choices: {
        basic: 'Basic',
        moderate: 'Moderate',
        strong: 'Strong',
      },
    },
  },
  limitations: [
    'Rewriting a PDF can invalidate a digital signature.',
    'Moderate and Strong compress supported images. Fine print in scans may soften.',
    'If the selected level saves less than 1%, the original file is kept.',
  ],
  instructions: ['Choose a PDF up to 10 MB.', 'Pick a compression strength and check the file size.', 'Compress PDF and download the optimized copy.'],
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
            answer: 'You can’t set an exact size. Check the finished file against your limit. If it’s still too large, choose “Try another level” to change levels without selecting the file again.',
          },
          {
            question: 'What does “Already optimized” mean?',
            answer: 'The selected level would save less than 1%. You get the original file unchanged. If it contains photos, try another level.',
          },
          {
            question: 'Will the page size change?',
            answer: 'All three levels keep the same page dimensions. Strong can soften small print in scans, so zoom in to check numbers and footnotes.',
          },
          {
            question: 'Can I compress a password-protected PDF?',
            answer: 'Open it in Unlock PDF and enter its password. Then select the unlocked copy here.',
          },
          {
            question: 'Does Compress PDF upload the document?',
            answer: 'Compression runs on your device. Downloading also stays local. Nothing is uploaded.',
          },
        ],
        relatedSlugs: ['delete-pdf-pages', 'split-pdf', 'unlock-pdf', 'merge-pdf', 'pdf-converter'],
      } satisfies ToolMarketingContent,
    },
  },
} satisfies typeof base;
