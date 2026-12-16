import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'PSD to WebP — Lighter Files for the Web',
      description:
        'Turn a Photoshop composite into a compact lossless WebP for faster pages. Keep full size or fit smaller, preserve transparency, and download the result.',
    },
    marketing: {
      subtitle:
        'Save the flattened preview of a Photoshop file as a compact WebP image for faster sharing, keeping see-through areas intact.',
      howToHeading: 'Convert a PSD to WebP',
      howToSteps: [
        'Choose a PSD file up to 16 MB, or drag it into the area above.',
        'Leave Width (px) and Height (px) blank to keep the display size, or type smaller values. Leave WebP quality blank for lossless output.',
        'Select Convert PSD to WebP, then download the finished WebP image.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Flattened artwork exports cleanly',
          body: 'The tool saves the stored preview as one flat picture. Layers and effects do not carry over, so what you see is what exports.',
        },
        {
          icon: 'compress',
          title: 'Compact files for faster pages',
          body: 'Lossless WebP keeps the artwork sharp while weighing less than the source. Pages load faster without visible changes to the picture.',
        },
        {
          icon: 'sliders',
          title: 'Size and quality in one pass',
          body: 'Blank size fields keep the display size. Blank quality keeps output lossless, and typed values fit the picture smaller before saving.',
        },
      ],
      faqsHeading: 'PSD to WebP questions',
      faqs: [
        {
          question: 'Do Photoshop layers stay editable after conversion?',
          answer:
            'No. The download is a single flat picture made from the stored preview. Layers and editable effects are left out, so keep the original file for further edits.',
        },
        {
          question: 'Will transparency stay intact in the WebP?',
          answer:
            'Yes. WebP keeps full transparency, so see-through backgrounds and soft edges from the preview remain see-through in the download.',
        },
        {
          question: 'Does WebP work everywhere the picture will be used?',
          answer:
            'Modern browsers open WebP reliably, which makes it a strong choice for web pages. Some older desktop programs and strict forms still prefer classic formats, so keep the source for those cases.',
        },
        {
          question: 'What should I do when a PSD will not convert?',
          answer:
            'Open the file in Photoshop and save it again with compatibility preview enabled. Then return with the fresh copy and run the conversion again.',
        },
      ],
      relatedSlugs: ['psd-to-png', 'psd-to-jpg', 'compress-image'],
    },
  },
};

export default editorial;
