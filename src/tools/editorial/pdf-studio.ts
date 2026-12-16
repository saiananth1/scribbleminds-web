import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Rotate, Extract or Delete PDF Pages',
      description:
        'Turn every page upright, drop or keep the pages you list, or flip the full order, then download the reworked file in one pass.',
    },
    marketing: {
      subtitle:
        'Straighten a sideways scan, drop extra sheets, keep only the pages you need, or flip the page order in one quick pass.',
      howToHeading: 'Fix pages with one studio pass',
      howToSteps: [
        'Open your PDF through Choose file(s).',
        'Set Mode to rotate, delete, extract, or reverse. For a rotation adjust Degrees, and for delete or extract list the pages in Pages (e.g. 2-4, 9).',
        'Select PDF Studio and download the new file, checking the reported page count.',
      ],
      features: [
        {
          icon: 'rotate',
          title: 'Four page operations in one place',
          body: 'Rotate the whole file, drop listed pages, keep only listed pages, or flip the full order without opening another tool.',
        },
        {
          icon: 'scissors',
          title: 'Listed pages in, listed pages out',
          body: 'Delete removes the pages you name while extract keeps exactly those pages, and the survivors stay in their original order.',
        },
        {
          icon: 'check',
          title: 'Stops before saving an empty file',
          body: 'If a delete choice would leave no pages, the run stops with no download so the original file stays intact.',
        },
      ],
      faqsHeading: 'PDF Studio questions',
      faqs: [
        {
          question: 'Does rotate turn every page or only some?',
          answer:
            'Every page. The Degrees turn is added to each page in the file, so use this mode when the whole scan leans the same way. When only one or two pages are sideways, fix those sheets with a single-page rotation tool instead.',
        },
        {
          question: 'How do I list pages for delete or extract?',
          answer:
            'Type page numbers into the Pages field, using commas for single pages and dashes for spans. Delete drops the pages you list and keeps the rest. Extract does the opposite, keeping only the pages you list.',
        },
        {
          question: 'What does reverse change?',
          answer:
            'Only the order. The last page moves first and the first page moves last, while the text and orientation of each page stay exactly as they were.',
        },
        {
          question: 'What happens when my choice leaves no pages?',
          answer:
            'The run stops and nothing downloads. Broaden an extract list or narrow a delete list, then run PDF Studio again with the same file still selected.',
        },
      ],
      relatedSlugs: ['rotate-pdf-pages', 'extract-pdf-pages', 'delete-pdf-pages'],
    },
  },
};

export default editorial;
