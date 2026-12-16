import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Number PDF Pages — Six Spots & Any Start',
      description: 'Stamp bold sequential numerals at any of six corners or edges of an unlocked PDF, choosing close, standard, or generous margins from any start number.',
      heading: 'Add page numbers to a PDF',
    },
    marketing: {
      subtitle: 'Pick one of six positions, a margin, and a first number, then stamp upright numerals across portrait, landscape, and rotated pages.',
      howToHeading: 'Place numbers clear of the text',
      howToSteps: [
        'Choose one unlocked PDF up to 20 MB and 100 pages under PDF document.',
        'Pick a position in Where should numbers appear?, a Margin of Close, Standard, or Generous, and a First page number from 1 to 999,999.',
        'Watch the live preview numeral update, select Add page numbers, then download the copy ending in -numbered.pdf.',
        'Reopen and check the first and last numbers, plus one crowded page where the stamp may overlap a footer.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'Six spots, three margins',
          body: 'Choose top or bottom across left, center, or right with Close, Standard, or Generous insets that respect each page crop.',
        },
        {
          icon: 'sliders',
          title: 'Start anywhere up to 999,999',
          body: 'Enter any whole start from 1 to 999,999 for appendices and exhibit packets; the preview shows the pending numeral in place.',
        },
        {
          icon: 'eye',
          title: 'Bold numerals over the page',
          body: 'Black Helvetica numerals print over content at up to 12 pt, so leave a clear margin and check crowded footers.',
        },
      ],
      faqsHeading: 'Number PDF Pages questions',
      faqs: [
        {
          question: 'Why does the number overlap my footer?',
          answer: 'Numerals print over the original page content, so a busy footer can collide with the stamp. Pick a corner spot or Generous margin instead, and confirm on the live preview before running Add page numbers.',
        },
        {
          question: 'What if I type 0 or a huge value as the start?',
          answer: 'The start must be a whole number from 1 to 999,999. Anything outside that range is refused with “Enter a starting number from 1 to 999,999.” — correct the First page number field and run again.',
        },
        {
          question: 'Do numbers stay upright on rotated or mixed pages?',
          answer: 'Yes. Each numeral is measured against that page’s visible crop, so portrait, landscape, and 90°, 180°, or 270° rotated pages all get an upright stamp at the position and margin you chose.',
        },
        {
          question: 'Do bookmarks, form fields, and signatures survive?',
          answer: 'Not always. Rewriting focuses on visual page content, so interactive forms, outline bookmarks, or certified signatures may not carry into the numbered copy. Output files are supported up to 80 MB.',
        },
      ],
      relatedSlugs: ['merge-pdf', 'organize-pdf', 'watermark-pdf'],
    },
  },
};

export default editorial;
