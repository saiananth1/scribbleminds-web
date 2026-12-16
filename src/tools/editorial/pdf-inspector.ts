import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Read PDF Properties and Page Details',
      description:
        'Drop in a PDF to see page count, title, author, creator, producer and a per-page size summary in one results table.',
    },
    marketing: {
      subtitle:
        'Drop in any PDF to read its page count, document details and page size listing in one clear table.',
      howToHeading: 'Read a PDF’s properties in seconds',
      howToSteps: [
        'Select Choose PDF and pick one PDF from your device.',
        'Select Inspect PDF to read the embedded details and page listing.',
        'Scan the Property and Value table for pages, title, author, subject, creator details and the page size sample.',
      ],
      features: [
        {
          icon: 'eye',
          title: 'One table for every property',
          body: 'Pages, title, author, subject, creator details and a page size sample appear side by side, so nothing hides in a reader menu.',
        },
        {
          icon: 'search',
          title: 'Unset fields stay honest',
          body: 'Blank title or author entries show as unset instead of a guess, so you know exactly what the file carries.',
        },
        {
          icon: 'lock',
          title: 'Encrypted files flagged',
          body: 'The results row states whether the file carries encryption, which explains why some readers ask for a password.',
        },
      ],
      faqsHeading: 'PDF Inspector questions',
      faqs: [
        {
          question: 'What does unset mean next to Title or Author?',
          answer:
            'It means the file stores no value for that field. Many exports leave title or author blank, and the inspector reports that instead of guessing.',
        },
        {
          question: 'What is the page size sample?',
          answer:
            'It lists the measured size of pages near the start of the file. When pages differ, the sample shows where the layout changes.',
        },
        {
          question: 'Can I fix a wrong author name here?',
          answer:
            'No. The inspector only reads values and never edits the file. To share a copy without identifying fields, use Strip PDF Metadata after checking what is stored.',
        },
        {
          question: 'Why do the creator details look odd?',
          answer:
            'Creator and producer name the software that made or converted the file. Odd values usually come from the exporting app, not from damage.',
        },
      ],
      relatedSlugs: ['pdf-remove-metadata', 'pdf-word-counter', 'pdf-to-text'],
    },
  },
};

export default editorial;
