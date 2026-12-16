import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'ZIP Extractor & Packer — Create or Unpack ZIP',
      description: 'Pack multiple files into a stored ZIP archive or unpack Stored and DEFLATE entries from an unencrypted .zip file right on your device.',
    },
    marketing: {
      subtitle: 'Bundle several files into one named .zip download or list and unpack files from an existing unencrypted archive.',
      howToHeading: 'Create or extract a ZIP archive',
      howToSteps: [
        'Select Choose files or drop your files or .zip archive onto the drop area.',
        'Set Mode to create to bundle files (and edit Archive filename (without .zip)), or extract to unpack an archive.',
        'Select ZIP Extractor, then download your .zip bundle or individual extracted files.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Stored bundling without recompression',
          body: 'Combines multiple files into a UTF-8 stored .zip package quickly, avoiding wasted CPU on already-compressed photos, videos, or PDFs.',
        },
        {
          icon: 'download',
          title: 'Supports Stored and DEFLATE unpacking',
          body: 'Reads standard ZIP central directories, lists every file entry with compressed size and method, and unpacks Stored or DEFLATE entries.',
        },
        {
          icon: 'shield',
          title: 'Flags encrypted or unsupported archives',
          body: 'Stops immediately on password-protected ZIP flags or unsupported compression methods instead of outputting broken files.',
        },
      ],
      faqsHeading: 'ZIP Extractor questions',
      faqs: [
        {
          question: 'Why are extracted files limited to 30 downloads?',
          answer: 'In extract mode, the table lists every non-directory entry in the archive, while download buttons are generated for the first 30 files. Split larger archives or check the full listing first.',
        },
        {
          question: 'Does creating a ZIP shrink large text or CSV files?',
          answer: 'No. Create mode writes stored (method 0) ZIP entries with UTF-8 filenames, which bundles files rapidly without DEFLATE compression. That suits JPG, PNG, and PDF files, while raw text stays full size.',
        },
        {
          question: 'Can ZIP Extractor open password-protected archives?',
          answer: 'No. Password-encrypted ZIP entries trigger an error because encrypted archives are not supported. Use an unencrypted .zip archive created with Stored or DEFLATE compression.',
        },
      ],
      relatedSlugs: ['zip-browser', 'zip-extract', 'file-size-analyzer'],
    },
  },
};

export default editorial;
