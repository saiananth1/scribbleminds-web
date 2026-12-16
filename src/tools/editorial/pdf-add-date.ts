import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Stamp a Date on Every PDF Page',
      description:
        "Stamp a date label at the top of every page of a PDF. Leave Date label empty for today's date, or type a custom line for drafts and filings.",
    },
    marketing: {
      subtitle:
        'Stamp today’s date, or your own short label, at the top of every page before you share the file.',
      howToHeading: 'Date-stamp a PDF in three steps',
      howToSteps: [
        'Select your file with Choose PDF.',
        'Type a custom line in Date label (32 characters or fewer), or leave it empty to stamp today’s date.',
        'Select Stamp Date, then download the file and check the top of each page.',
      ],
      features: [
        {
          icon: 'mark',
          title: 'Empty field means today',
          body: 'Leave Date label blank and the tool stamps the current date. Handy for same-day drafts you need to mark fast.',
        },
        {
          icon: 'pen',
          title: 'Your own wording fits too',
          body: 'Type a custom line, such as a deadline or version note. It repeats in the same spot on every page.',
        },
        {
          icon: 'eye',
          title: 'Check the top margin first',
          body: 'The stamp sits over existing content near the top of the page. Open the download and confirm it misses letterheads.',
        },
      ],
      faqsHeading: 'Date stamp questions',
      faqs: [
        {
          question: 'What gets stamped when Date label is empty?',
          answer:
            'The current calendar date in year-month-day form. The tool fills it in automatically, so an untouched field still marks every page.',
        },
        {
          question: 'Can each page show a different date?',
          answer:
            'No. One line repeats unchanged on every page. For per-page sequences, stamp Bates codes with the Bates numbering tool instead.',
        },
        {
          question: 'Which characters survive in a custom label?',
          answer:
            'Plain letters, digits, and punctuation print as typed. Anything outside that range becomes a space, so rewrite accented names without accents first.',
        },
        {
          question: 'Which files are refused?',
          answer:
            'Anything that is not an unlocked PDF is refused with a notice naming the file. Unlock a protected file first, then stamp it.',
        },
      ],
      relatedSlugs: ['pdf-bates', 'pdf-header-footer', 'watermark-pdf'],
    },
  },
};

export default editorial;
