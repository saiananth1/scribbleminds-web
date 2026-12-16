import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'SVG to AVIF — Compact Logos for the Web',
      description: 'Turn a self-contained SVG into a compact AVIF at its declared size or a size you set. Transparency is preserved and linked artwork is left out.',
    },
    marketing: {
      subtitle: 'Turn vector logos and icons into compact AVIF images for faster pages, keeping see-through areas intact at a size you choose.',
      howToHeading: 'Convert an SVG logo to AVIF',
      howToSteps: [
        'Choose one self-contained SVG file up to 16 MB.',
        'Leave Width (px), Height (px), and AVIF quality blank for the declared size, or type values to fit a smaller frame.',
        'Select Convert SVG to AVIF, then download the AVIF image.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'Declared size decides the raster',
          body: 'Explicit width and height settings win. Missing or relative sides fall back to the matching viewBox side.',
        },
        {
          icon: 'eye',
          title: 'Linked artwork stays out',
          body: 'Remote images and web fonts never load. Only artwork stored inside the file reaches the AVIF.',
        },
        {
          icon: 'compress',
          title: 'Compact file with transparency',
          body: 'Lossy AVIF encoding shrinks logos and icons for faster pages. See-through areas stay see-through.',
        },
      ],
      faqsHeading: 'SVG to AVIF questions',
      faqs: [
        {
          question: 'How does the tool choose pixel dimensions for my SVG?',
          answer: 'Explicit width and height settings on the drawing win. When a side is missing or relative, the matching viewBox side is used instead. The vector re-renders at the final size, so edges stay crisp.',
        },
        {
          question: 'What happens to linked images, fonts, or animation?',
          answer: 'Only artwork stored inside the file is converted. Linked images and web fonts are left out, and animation does not carry into the still image. Embed everything the artwork needs before converting.',
        },
        {
          question: 'Where will the AVIF file open?',
          answer: 'Current Chrome, Safari, Firefox, and Edge open AVIF files. Some older desktop programs and strict upload forms still accept only JPG or PNG. Convert the same SVG to PNG for those destinations.',
        },
      ],
      relatedSlugs: ['svg-to-png', 'svg-to-webp', 'svg-to-jpg'],
    },
  },
};

export default editorial;
