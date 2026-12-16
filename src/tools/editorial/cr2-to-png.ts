import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'CR2 to PNG — Develop Canon RAW Lossless',
      description: 'Develop a Canon CR2 RAW photo into a lossless PNG in your browser. Keep full size or set a smaller one, with camera white balance applied.',
    },
    marketing: {
      subtitle: 'Develop a compatible Canon CR2 RAW photo into a lossless PNG for editing, printing, or sharing anywhere.',
      howToHeading: 'Develop a CR2 photo into a PNG',
      howToSteps: [
        'Choose one Canon CR2 file or drag it into the area above.',
        'Leave Width (px) and Height (px) blank to keep the original size, or set one to fit a smaller frame.',
        'Select Convert CR2 to PNG, then download the finished PNG file.',
      ],
      features: [
        {
          icon: 'wand',
          title: 'Camera white balance, applied for you',
          body: 'Your CR2 is developed from RAW sensor data with the camera white balance, so colors look natural without extra software.',
        },
        {
          icon: 'layers',
          title: 'Lossless pixels for later edits',
          body: 'PNG saves every developed pixel exactly, so later edits and crops start from full quality instead of compressed leftovers.',
        },
        {
          icon: 'sliders',
          title: 'Optional resize before export',
          body: 'Type a width or height to fit a smaller frame, or leave both blank and the PNG keeps the source size.',
        },
      ],
      faqsHeading: 'CR2 to PNG questions',
      faqs: [
        {
          question: 'Why does my PNG look flatter than the camera preview?',
          answer: 'A CR2 holds RAW sensor data alongside a camera-made preview. The tool develops the RAW data with your camera white balance but skips the in-camera contrast look, so tones can look flatter. Open the PNG in Edit photo to lift brightness and contrast.',
        },
        {
          question: 'Will the PNG background be transparent?',
          answer: 'No. CR2 photos carry no transparency, so the PNG exports fully opaque. To clear a plain backdrop afterward, open the PNG in Remove image background.',
        },
        {
          question: 'Why is the exported PNG so large?',
          answer: 'PNG compression is lossless, so every developed pixel is preserved exactly. Detailed RAW photos therefore export to roomy files. Run the result through Compress image when you need a smaller file for sharing.',
        },
        {
          question: 'What are the file size and pixel limits?',
          answer: 'Each conversion takes one CR2 up to 16 MB. Files beyond the shared image caps are refused with a clear message instead of a broken download.',
        },
      ],
      relatedSlugs: ['cr2-to-jpg', 'dng-to-jpg', 'compress-image'],
    },
  },
};

export default editorial;
