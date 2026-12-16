import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'ZIP Archive Browser — Inspect Entries & Sizes',
      description: 'Inspect a .zip archive structure, compressed entry sizes, and Stored or DEFLATE methods in a table, and download individual files without unpacking all.',
      heading: 'ZIP Archive Browser',
    },
    marketing: {
      subtitle: 'Inspect every file path, compressed byte size, and compression method inside a .zip archive before downloading individual entries.',
      howToHeading: 'Inspect and download ZIP entries',
      howToSteps: [
        'Select Choose file or drop one .zip file onto the upload area.',
        'Select ZIP archive to parse the central directory.',
        'Review entry numbers, paths, compressed sizes, and methods, then download any listed file.',
      ],
      features: [
        {
          icon: 'search',
          title: 'Numbered central-directory listing',
          body: 'Displays each file’s 1-based index, full internal folder path, compressed byte size, and Stored or DEFLATE method in one table.',
        },
        {
          icon: 'download',
          title: 'Pick single files to save',
          body: 'Extracts individual entries into direct download buttons using each file’s basename so you can grab one document without unpacking everything.',
        },
        {
          icon: 'info',
          title: 'Compressed size totals upfront',
          body: 'Summarizes total entry count and combined compressed size above the table so bloated archives stand out immediately.',
        },
      ],
      faqsHeading: 'ZIP Archive Browser questions',
      faqs: [
        {
          question: 'Does the table show original or compressed sizes?',
          answer: 'The Size (compressed) column reports the compressed byte count stored in the ZIP directory, formatted in B, KB, or MB. Directory-only entries ending in a slash are omitted from the numbered list.',
        },
        {
          question: 'What happens if a ZIP has more than 30 files?',
          answer: 'Every file entry appears in the numbered directory table and counts toward the header summary, while downloadable buttons are generated for the first 30 file entries.',
        },
        {
          question: 'Why does an encrypted or unsupported ZIP fail?',
          answer: 'The parser checks bit 0 of the ZIP general-purpose flags and stops on password-encrypted entries. Only unencrypted archives using Stored (method 0) or DEFLATE (method 8) are supported.',
        },
      ],
      relatedSlugs: ['zip-tool', 'file-type-detector', 'file-size-analyzer'],
    },
  },
};

export default editorial;
