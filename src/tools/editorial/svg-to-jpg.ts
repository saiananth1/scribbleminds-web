import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'SVG to JPG — Vector Art as a Photo File',
      description: 'Rasterize a self-contained SVG to JPG at its declared size or a custom size. Transparent areas flatten onto white; linked assets are omitted.',
    },
    marketing: {
      subtitle: 'Turn a self-contained SVG into a JPG image at its declared dimensions or a size you choose.',
      howToHeading: 'Rasterize an SVG to JPG',
      howToSteps: [
        'Choose one self-contained .svg file; linked images, fonts, and scripts are omitted.',
        'Leave Width (px), Height (px), and JPG quality blank for the declared size at 92, or type values to fit.',
        'Select Convert SVG to JPG, then confirm white-filled backgrounds and glyph shapes before submitting.',
      ],
      features: [
        {
          icon: 'grid',
          title: 'Pixels follow the declared size',
          body: 'Explicit width and height attributes win over the viewBox; percentage or missing sides fall back, capped at 4,096 px.',
        },
        {
          icon: 'pen',
          title: 'Text becomes picture',
          body: 'Glyphs render with local device fonts, so lettering can shift between machines; outlines convert exactly while live text may vary.',
        },
        {
          icon: 'layers',
          title: 'Backgrounds flatten onto white',
          body: 'Transparent regions composite over solid white during export, and DOCTYPE declarations or remote assets are refused safely.',
        },
      ],
      faqsHeading: 'SVG to JPG questions',
      faqs: [
        {
          question: 'How are pixel dimensions chosen for my SVG?',
          answer: 'Explicit width and height attributes win over the viewBox. A file declaring 48 × 24 over a 24 × 12 viewBox exports at 48 × 24, while percentage or missing sizes fall back to the viewBox side.',
        },
        {
          question: 'What happens to transparent SVG regions?',
          answer: 'They composite over solid white because JPEG has no alpha channel. A half-opacity green band exports near 145, 217, 172, and empty areas become pure white. Convert to PNG instead to keep transparency.',
        },
        {
          question: 'Why was my SVG refused?',
          answer: 'Files over 4,096 px per side, malformed XML, non-SVG bytes, and DOCTYPE declarations are rejected before drawing with a clear message. External resources are omitted rather than fetched, never causing a refusal.',
        },
      ],
      relatedSlugs: ['svg-to-png', 'compress-image', 'resize-image'],
    },
  },
};

export default editorial;
