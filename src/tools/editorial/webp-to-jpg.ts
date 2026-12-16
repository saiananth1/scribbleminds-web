import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'WebP to JPG — Small Photos for Any Form',
      description: 'Convert a still WebP or the first animation frame to JPG. Transparency flattens onto white, with optional resize and quality from 1 to 100.',
    },
    marketing: {
      subtitle: 'Save a still WebP or the first frame of an animation as a JPG image. Keep the original size or resize it before downloading.',
      howToHeading: 'Convert a WebP to a JPG still',
      howToSteps: [
        'Choose one WebP up to 16 MB and 4,096 px per side; animations convert from the first frame.',
        'Leave Width (px), Height (px), and JPG quality blank for full size at 92, or type smaller values.',
        'Select Convert WebP to JPG, then confirm white-filled transparency looks right before uploading.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Alpha composites over white',
          body: 'WebP alpha has nowhere to go in JPEG, so see-through areas composite over solid white while opaque colors stay faithful.',
        },
        {
          icon: 'sliders',
          title: 'Quality 92 unless you say otherwise',
          body: 'Blank JPG quality encodes at 92; type 1–100 to trade bytes against detail. Typed Width (px) fits proportionally inside smaller bounds.',
        },
        {
          icon: 'zap',
          title: 'Lossy sources stay lossy-sharp',
          body: 'A lossy WebP already discarded detail before conversion; JPG preserves the decoded picture faithfully without inventing sharpness.',
        },
      ],
      faqsHeading: 'WebP to JPG questions',
      faqs: [
        {
          question: 'What happens to transparent areas in my WebP?',
          answer: 'JPEG has no transparency, so see-through regions composite over solid white. A half-transparent green band over nothing exports near 141, 207, 169, and fully clear pixels become pure white.',
        },
        {
          question: 'What happens to an animated WebP?',
          answer: 'Only the first displayed frame is exported as a still JPG, byte-identical to converting that frame alone. Frame timing and later frames are discarded.',
        },
        {
          question: 'Which quality does a blank field use?',
          answer: 'Blank JPG quality encodes at 92. Type a whole number from 1 to 100 to shrink the file or protect detail; a quality-75 export of the same picture measured 322 bytes against 370 at default.',
        },
        {
          question: 'My source WebP was already lossy. Does that matter?',
          answer: 'Yes, slightly. Lossy VP8 decoding already shifts colors before JPG encoding begins, so centers can sit a few steps from the authored values. The JPG faithfully preserves the decoded picture rather than the original art.',
        },
      ],
      relatedSlugs: ['webp-to-png', 'jpg-to-webp', 'compress-image'],
    },
  },
};

export default editorial;
