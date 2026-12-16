import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'AVIF to WebP — Pictures Ready for the Web',
      description: 'Turn still AVIF images into WebP with transparency kept and lossless detail. Keep original dimensions or fit smaller with an optional quality setting.',
    },
    marketing: {
      subtitle: 'Turn still AVIF pictures into widely supported WebP files while keeping transparency and original detail intact.',
      howToHeading: 'Convert an AVIF picture to WebP',
      howToSteps: [
        'Choose one AVIF still picture up to 16 MB.',
        'Leave Width (px) and Height (px) blank to keep original dimensions, or type one to fit proportionally smaller. Leave WebP quality blank for lossless output.',
        'Select Convert AVIF to WebP, then download the WebP and check transparency and color.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Transparency stays intact',
          body: 'See-through AVIF backgrounds and soft cutout edges land in WebP unchanged, ready for pages and editors.',
        },
        {
          icon: 'sliders',
          title: 'Lossless unless you choose smaller',
          body: 'Blank WebP quality keeps every decoded pixel. Type a value only when a smaller file matters more than exact detail.',
        },
        {
          icon: 'eye',
          title: 'Colors mapped for everywhere',
          body: 'Wide-gamut and bright AVIF tones map into standard sRGB, so the WebP looks consistent across browsers and apps.',
        },
      ],
      faqsHeading: 'AVIF to WebP questions',
      faqs: [
        {
          question: 'Will transparency survive the conversion?',
          answer: 'Yes. WebP keeps full alpha, so see-through backgrounds and feathered edges from the AVIF remain transparent at the same layout.',
        },
        {
          question: 'Why can bright colors look slightly different after conversion?',
          answer: 'Many AVIF files store wide-gamut color or bright highlights that standard screens display differently. Export maps tones into standard sRGB for reliable viewing, which can soften extreme highlights.',
        },
        {
          question: 'What happens with an animated AVIF sequence?',
          answer: 'The converter handles still pictures only. An animation sequence will not convert, so save the moment you need as a still picture beforehand.',
        },
        {
          question: 'What does a blank WebP quality field do?',
          answer: 'It keeps lossless output with full detail. Type a value only when you prefer a smaller file and accept some softening.',
        },
      ],
      relatedSlugs: ['avif-to-png', 'avif-to-jpg', 'webp-to-avif'],
    },
  },
};

export default editorial;
