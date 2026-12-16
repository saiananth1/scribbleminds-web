import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Extract Embedded Files From a PDF',
      description: 'Open a PDF to list every file embedded inside it, with names and sizes, then save each attachment separately in your browser.',
      heading: 'List and save files hidden inside a PDF',
    },
    marketing: {
      subtitle: 'Upload a PDF to see every file tucked inside it, with each name and size listed, then save the ones you need.',
      howToHeading: 'List and save the files inside a PDF',
      howToSteps: [
        'Open one PDF through Choose file(s).',
        'Select PDF Attachments to list every embedded file with its name and size.',
        'Save the files you need from the results table as separate downloads.',
      ],
      features: [
        {
          icon: 'files',
          title: 'Names and sizes at a glance',
          body: 'Each embedded file appears in a table with its name and byte size, so you know what is inside before saving anything.',
        },
        {
          icon: 'download',
          title: 'Save files separately',
          body: 'Keep the attachments you need as individual downloads while the original PDF stays untouched.',
        },
        {
          icon: 'search',
          title: 'Honest answer when empty',
          body: 'Files with nothing embedded get a clear summary plus scan hints instead of a silent blank result.',
        },
      ],
      faqsHeading: 'PDF Attachments questions',
      faqs: [
        {
          question: 'What counts as an attachment here?',
          answer: 'A file stored inside the PDF itself, such as a spreadsheet bundled with a report. Page images, fonts, and annotations belong to the document, so they never appear in the list.',
        },
        {
          question: 'What if my PDF has no embedded files?',
          answer: 'You get a short summary saying nothing extractable was found, plus scan hints from the file. That confirms the list is genuinely empty rather than a failed run.',
        },
        {
          question: 'Do the saved files keep their original names?',
          answer: 'Yes, whenever the PDF stores a name, and it is shown in the results table. Characters a download cannot use are replaced so the file still saves cleanly.',
        },
        {
          question: 'Does listing or saving change the original PDF?',
          answer: 'No. The tool only reads the file and offers each attachment as its own download. The PDF itself stays exactly as it was.',
        },
      ],
      relatedSlugs: ['pdf-structure', 'merge-pdf', 'split-pdf'],
    },
  },
};

export default editorial;
