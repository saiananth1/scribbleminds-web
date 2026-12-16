import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'List Every Font Used Inside a PDF',
      description: 'Open a PDF to list each font family, whether it travels inside the file, and how often it is referenced, so print surprises are easy to explain.',
      heading: 'See every font inside a PDF',
    },
    marketing: {
      subtitle: 'Upload a PDF to see every font family it uses, which ones travel inside the file, and where each one appears.',
      howToHeading: 'List the fonts inside a PDF',
      howToSteps: [
        'Add one PDF through Choose file(s).',
        'Select PDF Fonts to build a table with one row per font family.',
        'Read the Subset and Embedded columns beside each name, and use the References count to see which face dominates.',
      ],
      features: [
        {
          icon: 'file-text',
          title: 'Every family in one table',
          body: 'Each font family gets its own row with subset status, embedded status, and a reference count for comparison.',
        },
        {
          icon: 'search',
          title: 'Spot faces that may substitute',
          body: 'Rows without an embedded marker flag faces a reader or printer may replace, so you can ask the sender for a fixed file.',
        },
        {
          icon: 'eye',
          title: 'Settle print surprises fast',
          body: 'The reference count shows which face the document leans on, helping you describe the issue to a designer or print shop.',
        },
      ],
      faqsHeading: 'PDF Fonts questions',
      faqs: [
        {
          question: 'What does the Embedded column actually tell me?',
          answer: 'Whether a matching font program was found near the font entry. A yes means the face travels inside the file. A no marker means a viewer substitutes its own version, which can shift spacing on another computer.',
        },
        {
          question: 'What does Subset yes or no mean?',
          answer: 'Subset yes means the file carries only the characters the document uses, which is normal for exported files. Subset no means the full family entry is referenced. Either way the row still names the face.',
        },
        {
          question: 'What does the References count mean?',
          answer: 'How many times the face is referenced inside the file. A higher count usually marks the main body face, while a low count often belongs to headings or a single graphic.',
        },
        {
          question: 'The result says no fonts were detected. What now?',
          answer: 'The file likely holds scanned page images with no text layer, so there is no font list to show. Open the file and check whether the words select as text before running this check again.',
        },
      ],
      relatedSlugs: ['pdf-structure', 'pdf-size-analyzer', 'pdf-color-space'],
    },
  },
};

export default editorial;
