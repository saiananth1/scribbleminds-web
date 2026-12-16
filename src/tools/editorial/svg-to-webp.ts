import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'SVG to WebP — Logos Ready for the Web',
      description: 'Rasterize a self-contained SVG into WebP with transparency kept. Leave size and quality blank for a lossless render, or set them for a smaller file.',
    },
    marketing: {
      subtitle: 'Turn a self-contained vector drawing into a WebP picture with transparency kept, at its declared size or a size you set.',
      howToHeading: 'Convert an SVG drawing to WebP',
      howToSteps: [
        'Choose one self-contained SVG file up to 16 MB. Linked artwork and fonts stay out of the render.',
        'Leave Width (px) and Height (px) blank for the declared drawing size, or type values to fit it proportionally. Leave WebP quality blank for lossless output.',
        'Select Convert SVG to WebP, then open the download over its intended background before publishing.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Transparency carries into WebP',
          body: 'See-through regions stay see-through in the download, so icons and logos sit cleanly over page backgrounds.',
        },
        {
          icon: 'sliders',
          title: 'Lossless unless you type a quality',
          body: 'Blank quality keeps every rendered pixel. Type a value only when a smaller file matters more than exact detail.',
        },
        {
          icon: 'eye',
          title: 'Only self-contained artwork renders',
          body: 'Linked images and remote fonts never load, so lettering set in unusual typefaces may shift. Outlined artwork converts exactly.',
        },
      ],
      faqsHeading: 'SVG to WebP questions',
      faqs: [
        {
          question: 'What size will my WebP be?',
          answer: 'Blank size fields keep the drawing at its declared size. Typed values fit the artwork proportionally inside the bounds you set.',
        },
        {
          question: 'Will transparency survive the conversion?',
          answer: 'Yes. WebP keeps full transparency, so see-through backgrounds and soft icon edges remain clear in the download.',
        },
        {
          question: 'Why do some fonts or images go missing?',
          answer: 'Linked images and remote fonts never load, so only artwork stored inside the file is rendered. Convert text to outlines before converting for an exact match.',
        },
        {
          question: 'What does a blank WebP quality field do?',
          answer: 'It keeps lossless output with full detail. Type a value only when you prefer a smaller file and accept some softening.',
        },
      ],
      relatedSlugs: ['svg-to-png', 'svg-to-jpg', 'svg-to-avif'],
    },
  },
};

export default editorial;
