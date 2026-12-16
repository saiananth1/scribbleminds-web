import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'PDF Header Stamp — Label Every Page',
      description: 'Stamp one header label at the top left of every PDF page locally. The CONFIDENTIAL default, custom drafts, and DOC fallback sit at 48 pt.',
    },
    marketing: {
      subtitle: 'Stamp one header line at the top left of every page, from CONFIDENTIAL to a custom draft label.',
      howToHeading: 'Stamp a header on every page',
      howToSteps: [
        'Choose a PDF with Choose PDF.',
        'Type the header line in Header label, keeping it to 64 characters or less. An empty field stamps DOC.',
        'Select Add Header/Footer, then download the file and check the top left corner.',
      ],
      features: [
        {
          icon: 'pen',
          title: 'Same label, every page, one spot',
          body: 'CONFIDENTIAL — or any line up to 64 characters — lands 48 pt from the left and 28 pt below the top edge of every page.',
        },
        {
          icon: 'sliders',
          title: 'Empty field falls back to DOC',
          body: 'Clearing Header label still stamps every page, falling back to DOC. Non-Latin characters are replaced with spaces before drawing.',
        },
        {
          icon: 'eye',
          title: 'Check overlap before sharing',
          body: 'The stamp sits over existing content near the top margin. Open the download and confirm it misses letterheads on every page.',
        },
      ],
      faqsHeading: 'PDF header and footer questions',
      faqs: [
        {
          question: 'Where exactly does the label land?',
          answer: 'At 48 pt from the left edge and 28 pt below the top of each page, in bold Helvetica sized up to 10 pt. The same fixed spot repeats on every page of the document.',
        },
        {
          question: 'What happens when Header label is empty?',
          answer: 'The processor falls back to DOC rather than stamping nothing. To leave pages unmarked, skip this tool rather than clearing the field.',
        },
        {
          question: 'Can each page carry a different number?',
          answer: 'No — this stamp repeats one fixed label. For sequential codes like DOC-0001, use the Bates numbering stamp; for page counts, use Number PDF Pages.',
        },
        {
          question: 'Which files are refused?',
          answer: 'Anything that is not an unlocked PDF, such as a text file renamed to .pdf, is refused with a notice naming the file. Unlock a password-protected PDF first, then stamp it.',
        },
      ],
      relatedSlugs: ['pdf-bates', 'number-pdf-pages', 'watermark-pdf'],
    },
  },
};

export default editorial;
