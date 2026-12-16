import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'SVG to PNG — Rasterize Vectors Lossless',
      description: 'Rasterize a self-contained SVG to PNG at its declared size or a size you set. Transparency is preserved; linked fonts and remote images are omitted.',
    },
    marketing: {
      subtitle: 'Turn a self-contained SVG into a PNG image at its declared dimensions or a size you choose.',
      howToHeading: 'Rasterize an SVG to PNG',
      howToSteps: [
        'Choose one self-contained .svg file; linked images, fonts, and scripts are omitted.',
        'Leave Width (px) and Height (px) blank for the declared or viewBox size, or set them to fit proportionally.',
        'Select Convert SVG to PNG, then check edges and transparency before using the download.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'Declared size decides the pixels',
          body: 'Explicit width and height attributes win; missing or percentage sides fall back to the viewBox, capped at 4,096 px per side.',
        },
        {
          icon: 'eye',
          title: 'Linked artwork stays out',
          body: 'Remote images, web fonts, scripts, and SMIL animation never load; only artwork stored inside the file is rasterized.',
        },
        {
          icon: 'layers',
          title: 'Alpha preserved for overlays',
          body: 'Transparent regions remain transparent in the PNG, so icons and logos composite cleanly over any background.',
        },
      ],
      faqsHeading: 'SVG to PNG questions',
      faqs: [
        {
          question: 'How are pixel dimensions chosen for my SVG?',
          answer: 'Explicit width and height attributes on the root tag win. Percentage or missing sides fall back to the matching viewBox dimension, capped at 4,096 px per side and 12.5 megapixels. A 64 × 32 viewBox with no sizes rasterizes at 64 × 32.',
        },
        {
          question: 'Why do linked images or fonts disappear?',
          answer: 'External images, web fonts, scripts, and SMIL animation are excluded so rasterization stays offline and safe. The result carries a notice that only artwork stored inside the file was converted.',
        },
        {
          question: 'Can I rasterize an SVG larger than its drawing?',
          answer: 'Yes. Type Width (px) to fit the artwork proportionally inside smaller or larger bounds; the vector re-renders rather than stretching pixels. Typed sizes still cannot exceed the pixel caps.',
        },
      ],
      relatedSlugs: ['svg-to-jpg', 'resize-image', 'compress-image'],
    },
  },
};

export default editorial;
