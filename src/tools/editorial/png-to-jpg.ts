import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'PNG to JPG Converter — Resize and Set Quality',
      description: 'Convert a PNG to JPG in your browser. Keep the original pixel dimensions or resize proportionally, adjust JPEG quality, and fill transparency with white.',
    },
    marketing: {
      subtitle: 'Create a JPG for a form, email, or website. Transparent parts of your PNG appear white in the downloaded image.',
      howToHeading: 'Make a JPG from your PNG',
      howToSteps: [
        'Choose a still PNG.',
        'Leave the size fields blank for the original dimensions, or enter the largest width and height that fit.',
        'Select Convert PNG to JPG. Check the preview and download the JPG.',
      ],
      features: [
        {
          icon: 'layers',
          title: 'Transparency flattens onto white',
          body: 'JPEG has no transparency channel. Fully transparent areas become white, and soft edges blend into white during encoding.',
        },
        {
          icon: 'sliders',
          title: 'Resize and quality in one pass',
          body: 'Leave Width (px) and Height (px) blank for full size, or fit inside both bounds. JPG quality accepts whole numbers from 1 to 100.',
        },
        {
          icon: 'shield',
          title: 'Metadata stripped on export',
          body: 'The browser draws pixels onto a fresh canvas and encodes a new JPG, so embedded location and camera details do not carry over.',
        },
      ],
      faqsHeading: 'PNG to JPG questions',
      faqs: [
        {
          question: 'Does JPG keep a transparent background?',
          answer: 'JPEG has no alpha channel. This converter blends transparency onto white before saving. Keep a copy of the PNG if you need the original background.',
        },
        {
          question: 'What happens if I enter just one dimension?',
          answer: 'The other dimension scales in proportion. Enter both dimensions to fit the image within both bounds. Results cannot exceed the pixel limits.',
        },
        {
          question: 'Why did the JPG file get larger?',
          answer: 'PNG can store small, flat-color graphics in very few bytes. JPG may use more bytes for the same picture, especially at a high quality setting. Check the output size before replacing the PNG.',
        },
        {
          question: 'Does the JPG keep the source metadata?',
          answer: 'The browser draws the image onto a fresh canvas and encodes a new JPG. Source fields such as embedded camera and location tags do not carry over.',
        },
      ],
      relatedSlugs: ['jpg-to-png', 'compress-image', 'resize-image'],
    },
  },
};

export default editorial;
