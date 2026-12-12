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
        subtitle: 'Start with Basic for a document you need to search or copy from. For a scan, try Moderate or Strong and check the downloaded size and readability.',
        trustBullets: [
          'Compress one unlocked PDF up to 10 MB and 100 pages',
          'Compare the original and downloaded sizes',
          'Run all three compression levels on your device',
        ],
        comparison: {
          title: 'Choose a compression level',
          columns: ['Level', 'What changes', 'When to use it'],
          rows: [
            ['Basic', 'Cleans up the PDF structure while keeping selectable text and vector graphics.', 'Start here for forms, reports, or documents people need to search.'],
            ['Moderate', 'Rebuilds pages as JPEG images up to 1,700 pixels on the long edge. Text becomes pixels.', 'Try this for scans when you can trade text selection for smaller images.'],
            ['Strong', 'Rebuilds pages as more heavily compressed JPEG images up to 1,100 pixels on the long edge.', 'Try this for a strict size limit. Inspect fine print in the result before sharing it.'],
          ],
        },
        features: [
          {
            icon: 'file-text',
            title: 'Keep the original for future edits',
            body: 'Every mode saves a new file. Moderate and Strong turn each visible page into an image, including any searchable text layer in a scan. Saving a new PDF can invalidate certificate signatures.',
          },
          {
            icon: 'sliders',
            title: 'Use the download size for a portal limit',
            body: 'Compression estimates can differ from the finished size. Compare the finished result with the portal limit. If removing unnecessary pages is allowed, shorten the PDF and check it again.',
          },
        ],
        howToHeading: 'Compress a PDF for an upload',
        howToSteps: [
          'Choose an unlocked PDF up to 10 MB and 100 pages.',
          'Choose a strength, check the estimate, and select Compress PDF.',
          'Compare the finished size with your limit. Download the result and check a page with small text.',
        ],
        artworkVariant: 'pdf-compress',
        faqsHeading: 'Compress PDF',
        faqs: [
          {
            question: 'Can I compress to a specific size, such as 500 KB?',
            answer: 'Choose from three compression levels and check the finished size. The estimate is approximate, and the result depends on what the original PDF contains.',
          },
          {
            question: 'Why did my PDF get bigger after compression?',
            answer: 'Basic can add a small amount of overhead to a file that is already compact. Moderate and Strong may also make a small text PDF larger by replacing lightweight text and vectors with full-page images.',
          },
          {
            question: 'Will the page size change?',
            answer: 'All three levels preserve the visible page dimensions. Moderate and Strong change how many pixels represent the contents of each page, which can affect the clarity of small text.',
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
