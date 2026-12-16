import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Count PDF Pages With Sizes and Layout',
      description:
        "Drop in a PDF to get its exact page count plus each page's paper name and portrait-or-landscape reading, shown as a simple on-screen summary.",
      heading: 'Count pages and check layouts in a PDF',
    },
    marketing: {
      subtitle:
        'Find out how many pages a PDF holds, with paper names and orientation listed for every page.',
      howToHeading: 'Count the pages in a PDF',
      howToSteps: [
        'Choose your PDF through Choose file(s).',
        'Confirm the file name appears, then select PDF Page Counter to run the check.',
        'Read the page total plus the paper name and orientation shown for each page.',
      ],
      features: [
        {
          icon: 'files',
          title: 'Total plus per-page breakdown',
          body: "See the overall count alongside each page's paper name and orientation, so mixed documents make sense at a glance.",
        },
        {
          icon: 'search',
          title: 'Spot mixed layouts fast',
          body: 'Pages that switch between portrait and landscape, or between paper names, stand out in the list without opening a reader.',
        },
        {
          icon: 'file-text',
          title: 'Read-only check',
          body: 'The file is only read to produce the summary. Nothing inside the document is changed or rearranged.',
        },
      ],
      faqsHeading: 'PDF Page Counter questions',
      faqs: [
        {
          question: 'What exactly does the result show?',
          answer:
            'You get the total page count together with the paper name and orientation reported for each page. That combination helps when a file mixes layouts and you need to describe it accurately.',
        },
        {
          question: 'What if pages use different paper or orientation?',
          answer:
            'Each page is listed on its own, so a switch partway through is easy to spot. Use that list to decide whether the file needs standardising elsewhere.',
        },
        {
          question: 'Does counting work on scanned PDFs?',
          answer:
            'Yes. The check reads the page structure rather than the text layer, so scans count the same as exported documents. A page holding only images still counts as one page.',
        },
        {
          question: 'Does the tool change my PDF?',
          answer:
            'No. It only reads the file and shows the summary on screen. The document keeps its pages, order, and content exactly as they were.',
        },
      ],
      relatedSlugs: ['pdf-page-dimensions', 'pdf-structure', 'pdf-size-analyzer'],
    },
  },
};

export default editorial;
