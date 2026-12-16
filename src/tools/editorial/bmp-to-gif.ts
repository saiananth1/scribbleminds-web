import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'BMP to GIF Converter — Lighter Web Graphics',
      description: 'Convert bulky BMP bitmaps to compact GIF images on your device. Keep the original size or fit smaller, with crisp edges on flat-color art.',
    },
    marketing: {
      subtitle: 'Convert bulky BMP bitmaps to compact GIF files for easy sharing, keeping the original size or fitting a smaller one.',
      howToHeading: 'Convert a BMP bitmap to GIF',
      howToSteps: [
        'Choose one BMP bitmap up to 16 MB.',
        'Leave Width (px) and Height (px) blank to keep the original size, or set them to fit the image smaller.',
        'Select Convert BMP to GIF, then check edges and flat areas before downloading the GIF.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Lighter files for sharing',
          body: 'GIF re-encodes bulky bitmap pixels into a compact file that loads fast in chats and on forums.',
        },
        {
          icon: 'layers',
          title: 'Flat color stays crisp',
          body: 'Logos and simple graphics keep clean edges, since each pixel maps onto the small GIF palette.',
        },
        {
          icon: 'eye',
          title: 'All-or-nothing transparency',
          body: 'Soft semi-transparent edges turn fully solid or fully clear, so inspect cutouts before using the download.',
        },
      ],
      faqsHeading: 'BMP to GIF questions',
      faqs: [
        {
          question: 'Why are BMP files so large?',
          answer: 'BMP stores pixels with little or no compression, so files run far larger than the same picture in a modern format. Converting re-encodes those pixels into a compact GIF without changing the layout.',
        },
        {
          question: 'Will photos or smooth gradients look the same as GIF?',
          answer: 'GIF works with a small palette, so smooth skies and skin tones can show visible bands. Flat logos and cartoons convert cleanly. For photos with gentle shading, convert to PNG or JPG instead.',
        },
        {
          question: 'What happens to transparent areas in my BMP?',
          answer: 'GIF transparency is all or nothing, so feathered shadows and soft edges turn hard. Solid transparent backgrounds still convert cleanly. For smooth see-through edges, convert to PNG or WebP instead.',
        },
      ],
      relatedSlugs: ['bmp-to-png', 'bmp-to-webp', 'bmp-to-jpg'],
    },
  },
};

export default editorial;
