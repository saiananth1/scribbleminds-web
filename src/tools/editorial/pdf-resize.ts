import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Resize PDF Pages to A4, A3, Letter or Legal',
      description: 'Scale every page of a PDF to A4, A3, A5, Letter or Legal with content fitted and centered. Pick one file and one paper size; the layout stays intact.',
    },
    marketing: {
      subtitle: 'Fit a whole document onto the paper your printer expects, keeping every page readable and neatly centered.',
      howToHeading: 'Fit every page to one paper size',
      howToSteps: [
        'Select Choose file(s) and pick the PDF that prints on the wrong sheet.',
        'Open Paper size and pick the stock the printer expects, such as A4 or Letter.',
        'Select PDF Resize and download the result, then open it to check each page sits centered.',
      ],
      artworkVariant: 'pdf-pages',
      features: [
        {
          icon: 'crop',
          title: 'Content fitted, never stretched',
          body: 'Each page scales to fit the new sheet while keeping its shape, so words and images never look squashed.',
        },
        {
          icon: 'layers',
          title: 'One paper size for the whole file',
          body: 'A single choice reshapes every page in the run, keeping mixed files uniform and ready to print.',
        },
        {
          icon: 'rotate',
          title: 'Landscape pages stay landscape',
          body: 'Wide pages keep their sideways layout on the new stock instead of turning upright and shrinking.',
        },
      ],
      faqsHeading: 'PDF Resize questions',
      faqs: [
        {
          question: 'Will my words stretch or squeeze on the new sheet?',
          answer: 'No. Content scales evenly until it fits, then centers on the sheet. Narrow originals leave quiet space at the edges instead of distorting.',
        },
        {
          question: 'What happens to sideways pages in my file?',
          answer: 'They stay sideways. The new sheet turns to match each page, so a wide chart never arrives upright and tiny.',
        },
        {
          question: 'Can I resize only some pages?',
          answer: 'No. One paper choice shapes every page in the file. Split out the pages you need first, then resize that shorter file.',
        },
        {
          question: 'Does resizing change my text or images?',
          answer: 'The layout arrives intact with nothing added or removed. Words and pictures simply sit on a new sheet size.',
        },
      ],
      relatedSlugs: ['pdf-margins', 'crop-pdf-pages', 'compress-pdf'],
    },
  },
};

export default editorial;
