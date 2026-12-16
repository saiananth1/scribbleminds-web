import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'PSD to PNG — Flat Preview for Sharing',
      description: 'Save the flattened preview of a Photoshop file as a lossless PNG. Keep full size or fit it smaller for mockups, docs, and upload forms.',
    },
    marketing: {
      subtitle: 'Turn a Photoshop file into a flat PNG that keeps transparency and opens anywhere standard pictures are accepted.',
      howToHeading: 'Save a Photoshop file as PNG',
      howToSteps: [
        'Choose one PSD file up to 16 MB.',
        'Leave Width (px) and Height (px) blank to keep the full preview, or set one to fit the export smaller.',
        'Select Convert PSD to PNG, then download the PNG and check transparency before sharing it.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Flattened preview, not layers',
          body: 'The download carries the saved composite view. Text and shape layers arrive merged and cannot be edited further.',
        },
        {
          icon: 'eye',
          title: 'Transparency stays see-through',
          body: 'See-through backgrounds and soft cutout edges from the Photoshop file remain transparent in the PNG download.',
        },
        {
          icon: 'share',
          title: 'Opens where PSD will not',
          body: 'Many viewers, office apps, and upload forms reject Photoshop files. One PNG export ends those rejections.',
        },
      ],
      faqsHeading: 'PSD to PNG questions',
      faqs: [
        {
          question: 'Do Photoshop layers stay editable in the PNG?',
          answer: 'No. The converter reads the flattened preview saved inside the file, so layers, masks, and effects arrive merged into one still picture. Keep the original file for further editing.',
        },
        {
          question: 'Why can the PNG be larger than the Photoshop file?',
          answer: 'PNG compresses without discarding detail, so every decoded pixel is preserved exactly. Compact photographic areas expand when stored this way. Use Compress image afterward when a smaller file matters.',
        },
        {
          question: 'What happens to transparent areas in the export?',
          answer: 'They stay transparent. PNG keeps full alpha, so cutouts and soft edges from the Photoshop file composite cleanly over any backdrop.',
        },
        {
          question: 'What should I do when a file will not convert?',
          answer: 'Re-save it from Photoshop as a standard RGB file with Maximize Compatibility enabled, then try again. Files saved without the embedded preview cannot be read.',
        },
      ],
      relatedSlugs: ['psd-to-jpg', 'psd-to-webp', 'resize-image'],
    },
  },
};

export default editorial;
