import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Merge PDFs in the Order You Choose',
      description: 'Combine 2 to 12 unlocked PDFs up to 100 pages and 50 MB total. Drag or step files into order, check page counts, and save merged.pdf locally.',
      heading: 'Merge PDFs',
    },
    marketing: {
      subtitle: 'Put a cover letter, supporting documents, or scanned pages into one PDF. Arrange the files before you merge them.',
      howToHeading: 'Combine files in a specific order',
      howToSteps: [
        'Select Choose PDFs and add 2 to 12 unlocked PDF files.',
        'Drag rows with the grip or use Move up and Move down to set the sequence.',
        'Select Merge PDFs, then Download PDF and open merged.pdf to verify the page order.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Live packet page and size count',
          body: 'Totals pages and megabytes across queued files so you see if a packet approaches the 100-page or 50 MB limit.',
        },
        {
          icon: 'sliders',
          title: 'Keyboard and drag file ordering',
          body: 'Step PDFs with Move up and Move down or drag rows, add more via + Add PDFs, or drop unwanted files.',
        },
        {
          icon: 'file-text',
          title: 'Unchanged internal page sequence',
          body: 'Copies every page as-is into merged.pdf up to 80 MB without re-rendering fonts or rotating existing pages.',
        },
      ],
      faqsHeading: 'Merge PDFs',
      faqs: [
        {
          question: 'How many pages can the merged PDF contain?',
          answer: 'The input files can contain up to 100 pages total. Each file can be up to 20 MB, the selected files can total up to 50 MB, and the saved PDF can be up to 80 MB.',
        },
        {
          question: 'Can I rearrange two pages from the same file?',
          answer: 'Use Reorder PDF Pages for individual pages. Merge PDFs changes the order of whole files and keeps the page sequence inside each file.',
        },
        {
          question: 'What can I do if a file is password-protected?',
          answer: 'Open it with Unlock PDF and enter its password, or watch for “? pages” in the file list before merging. Add the unlocked copy to the merge.',
        },
        {
          question: 'Will bookmarks, form fields, and signatures carry over?',
          answer: 'The tool copies pages into a new PDF. Keep the originals for their bookmarks, interactive form fields, and certificate signatures, and check the merged copy before submitting it.',
        },
        {
          question: 'Can I combine JPEG photos or Word files in the same list?',
          answer: 'Merge PDFs accepts PDF files only. Convert still JPEG or PNG images with Images to PDF first, or convert Word, Excel, and PowerPoint files to PDF before adding them.',
        },
      ],
      relatedSlugs: ['organize-pdf', 'split-pdf', 'compress-pdf'],
    },
  },
};

export default editorial;
