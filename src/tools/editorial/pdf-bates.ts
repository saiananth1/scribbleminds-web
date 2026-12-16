import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Stamp Bates Numbers on Every PDF Page',
      description: 'Give every page of a PDF a sequential Bates code like DOC-00001 for discovery or exhibits. Set any short prefix locally and download the stamped copy.',
    },
    marketing: {
      subtitle: 'Stamp sequential Bates codes on every page of a PDF, so exhibits and discovery bundles stay in order.',
      howToHeading: 'Stamp Bates codes across the file',
      howToSteps: [
        'Choose the source file with Choose PDF.',
        'Type a short label in Bates prefix, or leave DOC in place.',
        'Select Stamp Bates Numbers, then download the result and check the first and last codes.',
      ],
      features: [
        {
          icon: 'mark',
          title: 'Sequential codes that count for you',
          body: 'The first page takes DOC-00001 and each page after counts up by one. You type only the prefix.',
        },
        {
          icon: 'pen',
          title: 'Empty prefix still stamps cleanly',
          body: 'Clearing Bates prefix falls back to DOC. Non-Latin characters print as spaces rather than breaking the stamp.',
        },
        {
          icon: 'eye',
          title: 'Check stamps before you file',
          body: 'Codes print over page content near the corner. Open the download and confirm no stamp hides exhibit text.',
        },
      ],
      faqsHeading: 'Bates numbering questions',
      faqs: [
        {
          question: 'What does each code look like?',
          answer: 'Each page gets your prefix, a hyphen, and a zero-padded counter starting at one. With DOC as the prefix, the first three pages read DOC-00001, DOC-00002, and DOC-00003.',
        },
        {
          question: 'What happens when Bates prefix is empty?',
          answer: 'The tool stamps with DOC instead of leaving pages blank. Type any prefix up to 32 characters when you want your own label.',
        },
        {
          question: 'Can numbering start at a different value?',
          answer: 'No. Counting always starts at one on the first page and rises by one per page. Split or reorder the file first when the packet must continue an earlier series.',
        },
        {
          question: 'Will the stamp cover text on the page?',
          answer: 'It can, because each code prints over existing content in its corner. Review the stamped copy before filing, especially on pages with full margins of text.',
        },
      ],
      relatedSlugs: ['pdf-header-footer', 'number-pdf-pages', 'watermark-pdf'],
    },
  },
};

export default editorial;
