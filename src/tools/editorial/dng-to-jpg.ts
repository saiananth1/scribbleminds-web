import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'DNG to JPG Converter — Develop Camera RAW',
      description: 'Develop Bayer-mosaic Adobe DNG RAW files into 8-bit sRGB JPG on your device. Uses camera white balance, strips metadata, and controls resize and quality.',
    },
    marketing: {
      subtitle: 'Develop a supported Bayer-mosaic DNG RAW photo into a standard 8-bit sRGB JPG ready for sharing.',
      howToHeading: 'Develop a DNG RAW file to JPG',
      howToSteps: [
        'Click Choose DNG to load one .dng file up to 16 MB and 12.5 megapixels.',
        'Leave Width (px), Height (px), and JPG quality blank for full size at 92, or enter custom limits.',
        'Select Convert DNG to JPG, allow a few seconds for RAW decoding, then click Download image.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Demosaics Bayer RAW in WebAssembly',
          body: 'Develops compatible Bayer-mosaic DNG sensor data using camera white balance into standard 8-bit sRGB pixels.',
        },
        {
          icon: 'shield',
          title: 'Strips EXIF and camera metadata',
          body: 'Applies orientation automatically before removing GPS coordinates, lens notes, and embedded RAW profiles from the JPG.',
        },
        {
          icon: 'compress',
          title: 'Controls quality and pixel dimensions',
          body: 'Adjust JPG quality from 1 to 100 or enter Width (px) and Height (px) bounds to export web-ready files.',
        },
      ],
      faqsHeading: 'DNG to JPG questions',
      faqs: [
        {
          question: 'Why can the exported JPG look flatter or brighter than my camera preview?',
          answer: 'DNG files carry both unprocessed sensor readings and an embedded JPEG preview tuned by your phone or camera app. Developing the raw Bayer grid uses camera white balance without proprietary tone curves, so you may want to adjust contrast afterward.',
        },
        {
          question: 'Which DNG files are accepted and why are large camera RAWs refused?',
          answer: 'Inputs must carry a valid DNGVersion tag inside a 16 MB, 4,096 px per side, and 12.5 megapixel ceiling. High-resolution camera files above 12.5 MP or non-Bayer linear DNG variants cannot be developed in this browser worker.',
        },
        {
          question: 'Does DNG conversion keep lossless 16-bit depth?',
          answer: 'No, JPG always stores 8-bit lossy color. Use DNG to PNG if you want lossless 8-bit pixel storage for further editing.',
        },
      ],
      relatedSlugs: ['dng-to-png', 'photo-editor', 'cr2-to-jpg'],
    },
  },
};

export default editorial;
