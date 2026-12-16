import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Watermark Image — Text or Logo at Any Opacity',
      description: 'Stamp white or black text up to 100 characters, or a logo in any corner, with 10–100% opacity. Exports a flat PNG.',
    },
    marketing: {
      subtitle: 'Choose Text or Logo mode, set placement, size, and opacity, then stamp a permanent mark onto the PNG.',
      howToHeading: 'Stamp a text or logo watermark',
      howToSteps: [
        'Choose a picture up to 16 MB and 4,096 pixels per side.',
        'Pick Text mode with up to 100 characters or Logo image mode with a second file.',
        'Set Text placement, Text size (%), and Watermark opacity (%), then select Watermark image.',
      ],
      features: [
        {
          icon: 'pen',
          title: 'Text marks up to 100 characters',
          body: 'White or black bold lettering with a contrasting border anchors top, center, or bottom with a 4% margin.',
        },
        {
          icon: 'sliders',
          title: 'Opacity and size dials',
          body: 'Text scales 3% to 40% of the shorter edge and logos 5% to 50% of image width, both at 10% to 100% opacity.',
        },
        {
          icon: 'layers',
          title: 'First-frame flat PNG export',
          body: 'Animated sources stamp only their first frame, and the mark merges permanently with transparency intact.',
        },
      ],
      faqsHeading: 'Watermark Image questions',
      faqs: [
        {
          question: 'Can someone remove the watermark afterward?',
          answer: 'The mark is composited directly into the pixels and saved as a flat PNG with no separate layer, so recipients cannot toggle it off. Keep the unmarked original for clean reuse.',
        },
        {
          question: 'What are the upload and size limits?',
          answer: 'Files up to 16 MB and 4,096 pixels per side qualify. Animated GIF or WebP files use only their first frame, and multipage TIFF files use page one.',
        },
        {
          question: 'Should I use text or a logo for a photo credit?',
          answer: 'Small bottom text at moderate opacity credits cleanly without hiding the subject. A corner logo at 20% width suits brand marks, while centered text survives cropping better.',
        },
      ],
      relatedSlugs: ['photo-editor', 'crop-image', 'compress-image'],
    },
  },
};

export default editorial;
