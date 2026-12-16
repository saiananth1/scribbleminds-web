import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CSV to PDF — Printable Spreadsheet Tables',
      description:
        'Convert a CSV spreadsheet into a bordered PDF table in your browser. Names with commas stay intact and text stays selectable.',
    },
    marketing: {
      subtitle: 'Turn spreadsheet rows into a bordered PDF table with a bold header and searchable text.',
      howToHeading: 'Convert a CSV spreadsheet to PDF',
      howToSteps: [
        'Choose your CSV file with Choose CSV.',
        'Check the sheet uses commas between fields and familiar lettering.',
        'Select Convert CSV to PDF, then open the download and check the columns.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'Quoted commas stay in one cell',
          body: 'Names like Reyes, Amelia stay in one cell when quoted. Doubled quotes collapse, and blank lines drop out before layout.',
        },
        {
          icon: 'sliders',
          title: 'Even columns with tidy clipping',
          body: 'Every column shares the page width evenly with a bold header on top. Long entries shorten with an ellipsis so rows stay tidy.',
        },
        {
          icon: 'eye',
          title: 'Real text you can search',
          body: 'Cells are real text, not a picture. Colleagues can search, copy, and print the finished table.',
        },
      ],
      faqsHeading: 'CSV to PDF questions',
      faqs: [
        {
          question: 'Why did my semicolon file land in one column?',
          answer:
            'Only commas split columns here. A semicolon line lands in a single cell, so switch the separator to commas and convert again.',
        },
        {
          question: 'How are long values and uneven rows handled?',
          answer:
            'Long entries shorten with an ellipsis so the table stays neat. The widest row sets the column count, and short rows leave empty cells.',
        },
        {
          question: 'Which text converts, and what is refused?',
          answer:
            'Comma-separated files with familiar Western European lettering convert. Emoji, other scripts, and oversized sheets are refused with a short notice.',
        },
        {
          question: 'Does the table stay selectable after conversion?',
          answer:
            'Yes. Every cell stays real text. Open the download and try selecting a value before you share it.',
        },
      ],
      relatedSlugs: ['txt-to-pdf', 'html-to-pdf', 'merge-pdf'],
    },
  },
};

export default editorial;
