import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Convert ICO Icons to AVIF for Faster Pages',
      description: 'Turn a Windows icon into a compact AVIF image for faster pages. Keep full size or fit smaller dimensions, tune quality, and keep transparency intact.',
    },
    marketing: {
      subtitle: 'Save the largest image in a Windows icon file as a compact AVIF picture for faster pages, keeping transparency intact.',
      howToHeading: 'Convert an ICO icon to AVIF',
      howToSteps: [
        'Choose one ICO icon file.',
        'Leave Width (px), Height (px), and AVIF quality blank for the original look, or type smaller values.',
        'Select Convert ICO to AVIF, then download the AVIF image.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Largest entry wins',
          body: 'Multi-size icon files export only the biggest embedded picture, so the download keeps maximum detail automatically.',
        },
        {
          icon: 'compress',
          title: 'Compact delivery with transparency',
          body: 'AVIF re-encodes the icon with lossy compression while keeping see-through areas intact for lighter page use.',
        },
        {
          icon: 'sliders',
          title: 'Size and quality in one pass',
          body: 'Blank size fields keep the entry size, and blank quality uses the default before you tune detail against file weight.',
        },
      ],
      faqsHeading: 'ICO to AVIF questions',
      faqs: [
        {
          question: 'Which picture is used from a multi-size icon?',
          answer: 'The largest embedded image is exported as a single still picture. Smaller bundled sizes are not preserved, so recreate them afterward with Resize image if a full set is needed.',
        },
        {
          question: 'Will transparency stay intact in the AVIF?',
          answer: 'Yes. AVIF keeps full transparency, so see-through areas around icon artwork remain see-through in the download.',
        },
        {
          question: 'What do blank Width, Height, and quality do?',
          answer: 'Blank Width (px) and Height (px) keep the entry size of the icon. Blank AVIF quality uses the default of 85, and typed values trade file size against detail.',
        },
        {
          question: 'What are the file and dimension limits?',
          answer: 'Each conversion accepts one ICO file up to 16 MB, with up to 4,096 pixels on either side and 12.5 megapixels overall. If a file exceeds those ceilings, shrink the source first and try again.',
        },
      ],
      relatedSlugs: ['ico-to-png', 'ico-to-webp', 'ico-to-jpg'],
    },
  },
};

export default editorial;
