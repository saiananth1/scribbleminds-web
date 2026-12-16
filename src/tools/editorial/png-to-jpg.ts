import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'PNG to JPG Converter — Resize and Set Quality',
      description: 'Convert a still PNG to JPG on your device. Keep original pixel dimensions or fit within custom bounds, set quality 1–100, and fill transparency with white.',
    },
    marketing: {
      subtitle: 'Turn a still PNG into a compact JPG while blending transparent pixels onto a solid white background.',
      howToHeading: 'Convert a still PNG to JPG',
      howToSteps: [
        'Choose a still PNG image up to 20 MB with Choose PNG.',
        'Leave Width (px) and Height (px) blank for original dimensions, or enter the largest width and height that fit plus an optional JPG quality.',
        'Select Convert PNG to JPG, check the Before and After preview, then choose Download JPG.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'White background compositing',
          body: 'Draws transparent pixels onto solid white and blends semi-transparent edges cleanly, preventing black background artifacts in JPG viewers.',
        },
        {
          icon: 'sliders',
          title: 'Aspect-preserving size bounds',
          body: 'Enter one side to scale proportionally or both Width (px) and Height (px) to fit inside a maximum pixel box.',
        },
        {
          icon: 'zap',
          title: 'Higher 8,192 px canvas ceiling',
          body: 'Handles still PNGs up to 20 MB, 16 megapixels, and 8,192 px per side while stripping embedded PNG metadata.',
        },
      ],
      faqsHeading: 'PNG to JPG questions',
      faqs: [
        {
          question: 'Why are animated PNG files rejected?',
          answer: 'This converter checks for an animation control chunk and accepts still PNGs only. Export a single frame first, or convert an animated GIF or WebP if you need frames extracted.',
        },
        {
          question: 'Why can a flat logo become larger as a JPG?',
          answer: 'PNG compresses solid flat colors tightly. Lossy JPEG encoding at default quality 92 can require more bytes for sharp text or icons, so compare file sizes before replacing the PNG.',
        },
        {
          question: 'How do Width (px) and Height (px) calculate the output size?',
          answer: 'Both fields act as maximum bounds rather than stretching the image. A 96 × 48 PNG fitted inside 24 × 24 exports at 24 × 12 with the same proportions.',
        },
      ],
      relatedSlugs: ['png-to-webp', 'jpg-to-png', 'compress-image'],
    },
  },
};

export default editorial;
