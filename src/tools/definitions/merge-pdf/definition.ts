import { defineTool } from '../../types';
import { mergeLimits } from '../../pdf/limits';
import { copiesNote, pdfWorkspace, unlockedNote } from '../../pdf/tool-definitions';

const base = pdfWorkspace('merge', {
  title: 'Merge PDFs',
  description: 'Combine several PDF files into one document in the order you choose.',
  searchTerms: ['combine pdf', 'join pdf files', 'concatenate documents'],
  limitations: [mergeLimits, unlockedNote, copiesNote, 'The merged PDF can be up to 80 MB.',
    'PDF files only. Convert JPEG or PNG images with Images to PDF, or use the matching Office-to-PDF converter for Word, Excel, and PowerPoint.'],
  instructions: ['Choose the PDFs to combine.', 'Move the files into the order you want.', 'Merge the files and download the PDF.'],
});

export default defineTool({
  ...base,
  copy: {
    en: {
      ...base.copy.en,
      seo: {
        title: 'Merge PDFs in the Order You Choose',
        description: 'Combine 2–12 PDFs into one file. Set the order before merging, check the page and size limits, and download the result without uploading your PDFs.',
        heading: 'Merge PDFs',
      },
      marketing: {
        subtitle: 'Put a cover letter, supporting documents, or scanned pages into one PDF. Arrange the files before you merge them.',
        trustBullets: [
          'Merge 2–12 unlocked PDFs',
          'Up to 20 MB per file, 50 MB and 100 pages combined',
          'Merge and download on your device',
        ],
        example: {
          title: 'Put a cover sheet first',
          input: 'first.pdf — pages Alpha and Beta\nsecond.pdf — page Gamma (the cover sheet)',
          output: 'merged.pdf — 3 pages\n1. Gamma\n2. Alpha\n3. Beta',
          note: 'Move second.pdf above first.pdf before merging. The order inside each source file stays the same.',
        },
        features: [
          {
            icon: 'layers',
            title: 'Check the whole packet before merging',
            body: 'The file list shows the combined page count and size. Remove extra attachments or shorten a source file if the packet exceeds a limit.',
          },
          {
            icon: 'file-text',
            title: 'Prepare the files you want to combine',
            body: 'Convert still JPEG and PNG files with Images to PDF. For a Word, Excel, or PowerPoint file, save it as a PDF or use the matching Office converter when available.',
          },
        ],
        howToHeading: 'Combine files in a specific order',
        howToSteps: [
          'Select Choose PDFs and add at least two unlocked PDF files.',
          'Drag the files into order, or use the Move up and Move down buttons.',
          'Select Merge PDFs, then Download PDF. Open merged.pdf to verify the page order.',
        ],
        artworkVariant: 'pdf-pages',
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
            answer: 'Open it with Unlock PDF and enter its password. Add the unlocked copy to the merge.',
          },
          {
            question: 'Will bookmarks, form fields, and signatures carry over?',
            answer: 'The tool copies pages into a new PDF. Keep the originals for their bookmarks, interactive form fields, and certificate signatures, and check the merged copy before submitting it.',
          },
          {
            question: 'When are my files uploaded?',
            answer: 'Merging and downloading run on your device. If you choose Share privately and create a link, the finished PDF is uploaded for the verified recipient you specify. Private sharing accepts files up to 10 MB.',
          },
        ],
        relatedSlugs: ['split-pdf', 'organize-pdf', 'extract-pdf-pages', 'delete-pdf-pages', 'compress-pdf', 'pdf-converter'],
      },
    },
  },
});
