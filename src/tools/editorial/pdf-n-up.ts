import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Fit 2 or 4 PDF Pages on Each Sheet',
      description:
        'Fit PDF pages 2-Up or 4-Up onto shared sheets for compact handouts. Set Pages per sheet, run the tool, and download the imposed file for printing.',
    },
    marketing: {
      subtitle:
        'Shrink long PDFs into compact sheets that use less paper while keeping every page in reading order.',
      howToHeading: 'Combine pages onto fewer sheets',
      howToSteps: [
        'Select Choose PDF and open the document you want to condense into shared sheets.',
        'Open Pages per sheet and pick 2-Up for larger type or 4-Up to fit more pages per sheet.',
        'Select Create N-Up PDF, then download the imposed sheets for printing or sharing.',
      ],
      features: [
        {
          icon: 'grid',
          title: '2-Up or 4-Up layouts',
          body: 'Two pages share one sheet for readable handouts. Four pages share one sheet for dense reference packets.',
        },
        {
          icon: 'layers',
          title: 'Pages stay in reading order',
          body: 'Source pages flow onto sheets in sequence, so the imposed file reads start to finish without reordering.',
        },
        {
          icon: 'eye',
          title: 'Scaled to fit each slot',
          body: 'Each page shrinks to fit its slot with even margins, keeping text and images intact for printing.',
        },
      ],
      faqsHeading: 'PDF N-Up FAQs',
      faqs: [
        {
          question: 'Should I pick 2-Up or 4-Up?',
          answer:
            'Pick 2-Up for handouts people read in the room. Pick 4-Up for reference packets where saving paper matters more than type size.',
        },
        {
          question: 'What happens when my pages do not fill the last sheet?',
          answer:
            'The last sheet holds the remaining pages. Extra slots stay empty. The original order stays the same.',
        },
        {
          question: 'Can people still read small text after four pages share a sheet?',
          answer:
            'Yes, but type looks smaller because each page shrinks to share the space. Use 2-Up when the original already uses small type.',
        },
        {
          question: 'What does the imposed message tell me?',
          answer:
            'It reports how many source pages were placed. It also reports how many sheets the new file holds. Use the counts to check that every page made it through.',
        },
      ],
      relatedSlugs: ['pdf-booklet', 'pdf-reverse', 'pdf-extract-odd-even'],
    },
  },
};

export default editorial;
