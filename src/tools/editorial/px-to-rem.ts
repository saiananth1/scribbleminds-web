import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Px to Rem Converter — rem, em & pt',
      description: 'Turn any pixel value into rem and em against your root font size, with the print pt equivalent alongside. One table shows every value to copy.',
    },
    marketing: {
      subtitle: 'Enter a pixel size and your root font size to get matching rem, em, and pt values in one tidy table.',
      howToHeading: 'Convert pixels to rem, em, and pt',
      howToSteps: [
        'Enter the size in Pixels (px), starting at 24.',
        'Set your base in Root font-size (px), starting at 16.',
        'Select Convert Units and copy the rem, em, and pt rows.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Root-relative rem and em',
          body: 'Divides your pixels by the root size you set, trimming trailing zeros for clean copy-ready values.',
        },
        {
          icon: 'file-text',
          title: 'Print pt beside screen units',
          body: 'Shows the pt equivalent in the same table, so print sizes sit next to the screen values.',
        },
      ],
      faqsHeading: 'Px to rem questions',
      faqs: [
        {
          question: 'What does the em row mean here?',
          answer: 'It matches the rem value exactly, because both divide your pixels by the root size you enter. Copy whichever unit your stylesheet expects.',
        },
        {
          question: 'Why did a small root size change my result?',
          answer: 'Roots below eight rise to eight before the conversion runs. The table then reflects that floor rather than the typed value.',
        },
        {
          question: 'How precise are the printed values?',
          answer: 'Rem and em keep up to four decimals with trailing zeros removed. The pt value always shows two decimals.',
        },
        {
          question: 'Do I have to use a root of 16?',
          answer: 'No. The tool divides by whatever root you set, so a project-specific base reshapes every row. Leave 16 in place for browser-default sizing.',
        },
      ],
      relatedSlugs: ['type-scale', 'clamp-generator', 'spacing-calculator'],
    },
  },
};

export default editorial;
