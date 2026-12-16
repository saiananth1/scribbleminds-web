import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'TGA to WebP — Smaller Files, Same Artwork',
      description:
        'Convert uncompressed Targa images into compact lossless WebP files for faster pages. Keep full size or set Width and Height smaller, with alpha preserved.',
    },
    marketing: {
      subtitle:
        'Convert uncompressed Targa artwork into compact WebP images for faster pages, keeping transparency and detail intact at full size.',
      howToHeading: 'Convert a TGA to WebP',
      howToSteps: [
        'Choose an uncompressed TGA file up to 16 MB, or drag it into the area above.',
        'Leave Width (px) and Height (px) blank to keep the original size, or type smaller values. Leave WebP quality blank for lossless output.',
        'Select Convert TGA to WebP, then download the finished WebP image.',
      ],
      features: [
        {
          icon: 'compress',
          title: 'Heavy Targa files become compact files',
          body: 'Targa stores pixels with almost no compression. Lossless WebP encoding keeps every pixel while shrinking the download for web use.',
        },
        {
          icon: 'layers',
          title: 'Transparency stays transparent',
          body: 'See-through regions in a Targa carry into WebP unchanged, including soft edges. Opaque pictures export with a solid frame.',
        },
        {
          icon: 'sliders',
          title: 'Resize and quality in one pass',
          body: 'Leave the size fields blank for the original look, or set a smaller fit before saving. Blank quality keeps output lossless.',
        },
      ],
      faqsHeading: 'TGA to WebP questions',
      faqs: [
        {
          question: 'Which Targa files can this tool read?',
          answer:
            'The tool reads uncompressed true-color Targa files. Save other variants as uncompressed true-color TGA first, then convert again.',
        },
        {
          question: 'Will transparency stay intact in the WebP?',
          answer:
            'Yes. WebP supports full alpha transparency, so see-through backgrounds and soft edges from the Targa remain clear in the download.',
        },
        {
          question: 'What does the quality field do?',
          answer:
            'Leave WebP quality blank for lossless output. Type a value only when you want to trade a little fidelity for a smaller file.',
        },
        {
          question: 'Where can I use the WebP afterward?',
          answer:
            'WebP suits fast web pages and current browsers, pairing lossless detail with small files. Older desktop tools and some upload forms still prefer JPG or PNG, so keep the Targa for those destinations.',
        },
      ],
      relatedSlugs: ['tga-to-png', 'tga-to-jpg', 'tga-to-avif'],
    },
  },
};

export default editorial;
