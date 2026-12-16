import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'BMP to PNG — Smaller Files, Same Pixels',
      description: 'Turn a bulky BMP bitmap into a compact PNG in your browser. Keep full size or resize first, with 32-bit transparency preserved losslessly.',
    },
    marketing: {
      subtitle: 'Convert an uncompressed BMP bitmap into a shareable PNG for uploads, editing, or the web, at full size or resized smaller.',
      howToHeading: 'Make a PNG from your BMP',
      howToSteps: [
        'Choose a BMP bitmap file to convert.',
        'Leave Width (px) and Height (px) blank to keep full size, or enter bounds to fit inside.',
        'Select Convert BMP to PNG, then download the PNG.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Far smaller files, same pixels',
          body: 'BMP stores pixels with almost no compression. PNG re-encodes them losslessly, so bulky bitmaps shrink while every pixel stays intact.',
        },
        {
          icon: 'layers',
          title: 'Transparency survives the trip',
          body: 'Alpha stored in 32-bit BMP files lands in the PNG unchanged. Bitmaps without transparency export fully opaque instead of gaining any.',
        },
        {
          icon: 'sliders',
          title: 'Resize in the same pass',
          body: 'Leave Width (px) and Height (px) blank for full size. Entered bounds fit the picture proportionally inside smaller dimensions before encoding.',
        },
      ],
      faqsHeading: 'BMP to PNG questions',
      faqs: [
        {
          question: 'What happens to transparent areas in my BMP?',
          answer: 'Alpha stored in 32-bit BMP files is preserved in the PNG. Bitmaps without an alpha channel export fully opaque, since conversion never invents transparency.',
        },
        {
          question: 'Does converting BMP to PNG lose quality?',
          answer: 'No. PNG stores the decoded pixels without another lossy pass, so the picture looks exactly like the source bitmap. Later saves in an editor will not degrade it further.',
        },
        {
          question: 'Why are BMP files so large?',
          answer: 'BMP stores pixels with little or no compression, so files run far larger than modern formats. Converting re-encodes the same pixels losslessly into a far smaller file.',
        },
        {
          question: 'What is the largest file I can convert?',
          answer: 'Files up to 16 MB are accepted. With the size fields blank, the PNG keeps the source display size.',
        },
      ],
      relatedSlugs: ['bmp-to-jpg', 'bmp-to-webp', 'compress-image'],
    },
  },
};

export default editorial;
