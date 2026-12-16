import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'PSD to JPG — Share-Ready Preview Export',
      description:
        'Convert a Photoshop PSD to a shareable JPG in your browser. Keep the full composite or fit it smaller, tune quality, and send proofs anywhere.',
    },
    marketing: {
      subtitle:
        'Turn a Photoshop file into a flat JPG that opens anywhere, with optional resizing and quality control for quick proofs and uploads.',
      howToHeading: 'Export a Photoshop file as JPG',
      howToSteps: [
        'Choose one PSD file up to 16 MB.',
        'Leave Width (px) and Height (px) blank to keep the full composite, or type smaller bounds to fit. Leave JPG quality blank for the default of 92, or type a lower value for a smaller file.',
        'Select Convert PSD to JPG, then download the JPG and check transparency before sharing it.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Flattened preview, not layers',
          body: 'The download carries the saved composite view. Layers, masks, and effects arrive merged into one still picture.',
        },
        {
          icon: 'sliders',
          title: 'Quality and size in one pass',
          body: 'Blank JPG quality encodes at the default, and blank size fields keep the composite size. Type values when a smaller file matters.',
        },
        {
          icon: 'share',
          title: 'Proofs that open anywhere',
          body: 'Many viewers, office apps, and upload forms reject Photoshop files. One JPG export ends those rejections for review rounds.',
        },
      ],
      faqsHeading: 'PSD to JPG questions',
      faqs: [
        {
          question: 'Do Photoshop layers stay editable in the JPG?',
          answer: 'No. The converter reads the flattened preview saved inside the file, so layers and effects arrive merged into one still picture. Keep the original file for further editing.',
        },
        {
          question: 'What happens to transparent areas in the export?',
          answer: 'They flatten onto solid white. JPG has no transparency channel, so convert to PNG instead when the background must stay clear.',
        },
        {
          question: 'What should I do when a file will not convert?',
          answer: 'Re-save it from Photoshop as a standard RGB file with Maximize Compatibility enabled, then try again. Files saved without the embedded preview cannot be read.',
        },
        {
          question: 'Does converting to JPG shrink the file or soften detail?',
          answer: 'JPG uses lossy compression that trims file size for sharing and strict upload forms. Fine text and sharp edges can soften slightly, so keep a PNG when exact edges matter.',
        },
      ],
      relatedSlugs: ['psd-to-png', 'psd-to-webp', 'compress-image'],
    },
  },
};

export default editorial;
