import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'TGA to JPG — Compact Photos for Sharing',
      description:
        'Turn uncompressed Targa artwork into compact JPG files for forms and sharing. Keep full size or fit smaller, with transparency flattened to white.',
    },
    marketing: {
      subtitle:
        'Convert uncompressed Targa artwork into compact JPG images for uploads and sharing, at full size or fitted smaller.',
      howToHeading: 'Convert a Targa image to JPG',
      howToSteps: [
        'Choose a TGA image with Choose TGA; files up to 16 MB are accepted.',
        'Leave Width (px) and Height (px) blank to keep display size, or type smaller values. Leave JPG quality blank for the default look.',
        'Select Convert TGA to JPG, then download the finished JPG image.',
      ],
      features: [
        {
          icon: 'compress',
          title: 'Heavy Targa files become compact files',
          body: 'Targa stores pixels with almost no compression. Lossy JPG encoding shrinks the download for forms and everyday sharing.',
        },
        {
          icon: 'eye',
          title: 'Transparency flattens to white',
          body: 'JPG has no transparency layer. See-through areas arrive on a solid white backdrop, while opaque art keeps its look.',
        },
        {
          icon: 'sliders',
          title: 'Resize and quality in one pass',
          body: 'Leave the size fields blank for the original look, or fit smaller before saving. Blank quality keeps the default balance.',
        },
      ],
      faqsHeading: 'TGA to JPG questions',
      faqs: [
        {
          question: 'Which Targa files can this tool read?',
          answer:
            'The tool reads uncompressed true-color Targa files. Save other variants as uncompressed true-color TGA first, then convert again.',
        },
        {
          question: 'What happens to transparent areas in the JPG?',
          answer:
            'JPG files do not support transparency. See-through areas are flattened against a solid white backdrop during export.',
        },
        {
          question: 'Will converting to JPG reduce sharpness?',
          answer:
            'JPG uses lossy compression tuned to keep photographic detail clear while cutting file size. Keep the Targa when you need an untouched master for later edits.',
        },
        {
          question: 'What does the quality field do?',
          answer:
            'Leave JPG quality blank for the default balance of size and detail. Type a value only when you want a smaller file or a crisper result.',
        },
      ],
      relatedSlugs: ['tga-to-png', 'tga-to-webp', 'tga-to-avif'],
    },
  },
};

export default editorial;
