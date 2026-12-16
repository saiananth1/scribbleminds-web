import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'WebP to GIF — Keep Animation, Plays Anywhere',
      description: 'Convert a still or animated WebP into a GIF on your device. Looping and timing carry over, with optional resize for sharing anywhere.',
    },
    marketing: {
      subtitle:
        'Convert a still or looping WebP into a GIF that plays anywhere. Looping carries over, and blank size fields keep the display size.',
      howToHeading: 'Convert a WebP to a looping GIF',
      howToSteps: [
        'Choose one WebP with Choose WebP. Still images and looping animations are both accepted.',
        'Leave Width (px) and Height (px) blank to keep the display size, or type values to fit the GIF smaller.',
        'Select Convert WebP to GIF, then download the GIF and check that it still loops.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Motion carries over',
          body: 'Frame order and looping move into the GIF, so stickers and demos keep playing after export.',
        },
        {
          icon: 'eye',
          title: 'Transparency turns hard-edged',
          body: 'See-through areas stay see-through only where fully clear. Soft shadows and feathered edges turn solid or vanish.',
        },
        {
          icon: 'sliders',
          title: 'Resize in the same pass',
          body: 'Blank size fields keep the display size, and typed values fit the GIF smaller without a second tool.',
        },
      ],
      faqsHeading: 'WebP to GIF questions',
      faqs: [
        {
          question: 'Does the GIF keep playing like my WebP?',
          answer: 'Yes. Animated WebP files export as looping GIFs with their original frame order and timing. Still WebP files export as still GIF images.',
        },
        {
          question: 'Does transparency survive the conversion?',
          answer: 'Only partly. Fully clear areas stay clear, but soft shadows and feathered edges turn hard because GIF pixels cannot be half transparent. For smooth see-through edges, convert to PNG or WebP instead.',
        },
        {
          question: 'Why do photos or smooth shading show bands?',
          answer: 'GIF holds a small palette, so skies and skin tones can split into visible bands. Flat logos and cartoons convert cleanly. For gentle shading, convert to PNG or JPG instead.',
        },
        {
          question: 'What are the file and frame limits?',
          answer: 'Each conversion accepts one WebP up to 16 MB. Animations hold up to 48 frames, and longer loops are refused rather than shortened.',
        },
      ],
      relatedSlugs: ['webp-to-png', 'webp-to-jpg', 'gif-to-webp'],
    },
  },
};

export default editorial;
