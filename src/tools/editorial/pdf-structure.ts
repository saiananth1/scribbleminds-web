import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'See Pages, Fonts and Attachments in a PDF',
      description: 'Open a PDF to see its page count, encryption state, font list, attachment count, and document details in one readable on-screen table.',
      heading: 'Look inside a PDF without opening a reader',
    },
    marketing: {
      subtitle: 'Upload a PDF to read its pages, fonts, attachments, encryption state, and document details in a single clear table.',
      howToHeading: 'Inspect what a PDF contains',
      howToSteps: [
        'Add one PDF through Choose file(s).',
        'Select PDF Structure to build the single Property and Value table.',
        'Read the Pages, Fonts found, and Attachments rows to describe the file.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'One table for the whole file',
          body: 'Pages, encryption state, catalog keys, fonts, subtypes, attachments, and document details appear together in a single table.',
        },
        {
          icon: 'search',
          title: 'Answers for hand-off questions',
          body: 'Check the Fonts found and Attachments rows before passing a file on, so font and bundle questions have a clear answer.',
        },
        {
          icon: 'eye',
          title: 'Read-only inspection',
          body: 'The file is only read to produce the table. Nothing inside the document is changed, added, or removed.',
        },
      ],
      faqsHeading: 'PDF Structure questions',
      faqs: [
        {
          question: 'What does the Encrypted row mean?',
          answer: 'It reports whether the file carries encryption. A yes means a reader may ask for a password before the contents show. A no means the file opens directly.',
        },
        {
          question: 'What does the Attachments row count?',
          answer: 'How many files ride inside the PDF itself. An empty count means the document holds no bundled files. A higher count names files you can list separately with the attachments tool.',
        },
        {
          question: 'What are Fonts found and Object subtypes seen?',
          answer: 'Fonts found names the font families scanned inside the file. Object subtypes seen lists the kinds of building blocks noticed during the scan, which hints at images, forms, or notes inside.',
        },
        {
          question: 'Why does Metadata title say unset?',
          answer: 'That row shows the title stored inside the file, which many exports leave blank. An unset value means the file carries no stored title, not that the check failed.',
        },
      ],
      relatedSlugs: ['pdf-fonts', 'pdf-attachments', 'pdf-version'],
    },
  },
};

export default editorial;
