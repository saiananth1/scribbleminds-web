import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Crop Image by Percentage & Preview — PNG Export',
      description: 'Crop JPG, PNG, WebP, HEIC, or AVIF images by percentage offsets. Click the preview to position the box and download a lossless PNG with alpha kept.',
    },
    marketing: {
      subtitle: 'Set percentage width and height bounds, click the preview to center the crop frame, and export a lossless PNG.',
      howToHeading: 'Select and crop an image region',
      howToSteps: [
        'Choose one image up to 16 MiB and 4,096 pixels per side to open the region preview.',
        'Set Area width (%) and Area height (%), then click the preview or edit Left edge (%) and Top edge (%).',
        'Select Crop image, verify the final pixel dimensions, and download the PNG.',
      ],
      features: [
        {
          icon: 'crop',
          title: 'Click-to-center crop preview',
          body: 'Clicking anywhere on the preview moves the blue crop outline to your cursor while keeping edges inside 100%.',
        },
        {
          icon: 'sliders',
          title: 'Integer percentage bounds',
          body: 'Adjust Left edge (%), Top edge (%), Area width (%), and Area height (%) with clean pixel boundary alignment.',
        },
        {
          icon: 'layers',
          title: 'Transparent PNG output',
          body: 'Exports an 8-bit sRGB PNG with transparent areas preserved and EXIF camera or GPS metadata removed.',
        },
      ],
      faqsHeading: 'Crop Image questions',
      faqs: [
        {
          question: 'Why did the blue crop outline disappear on the preview?',
          answer: 'The outline hides whenever Left edge (%) plus Area width (%) exceeds 100, or Top edge (%) plus Area height (%) exceeds 100. Lower either offset or area size to bring the rectangle back inside the canvas.',
        },
        {
          question: 'How do percentage inputs translate into pixel dimensions?',
          answer: 'The cropper floors the left and top pixel offsets and rounds up the right and bottom edges against full image dimensions. For a 1200 × 800 photo, Left edge (%) 25, Top edge (%) 25, Area width (%) 50, and Area height (%) 50 exports 600 × 400 pixels.',
        },
        {
          question: 'Can I crop animated GIFs or get a JPG instead of PNG?',
          answer: 'Animated GIF or WebP files and multipage TIFFs crop only their first frame or page, and exports always save as PNG. Use Compress image or PNG to JPG afterward if you need a lossy file.',
        },
      ],
      relatedSlugs: ['resize-image', 'rotate-image', 'image-transform'],
    },
  },
};

export default editorial;
