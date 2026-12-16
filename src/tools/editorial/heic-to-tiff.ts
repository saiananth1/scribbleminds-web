import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'HEIC to TIFF — Lossless Copy for Print',
      description:
        'Convert a still iPhone HEIC photo to a lossless TIFF for print and desktop publishing. Keep full dimensions or set a smaller size before saving.',
      heading: 'Convert HEIC to TIFF',
    },
    marketing: {
      subtitle:
        'Convert iPhone and iPad HEIC photos to TIFF. Keep the original dimensions or set a new size before saving.',
      howToHeading: 'Convert an iPhone HEIC photo for print',
      howToSteps: [
        'Choose one still HEIC or HEIF photo up to 16 MB.',
        'Leave Width (px) and Height (px) blank for full dimensions, or type smaller bounds to shrink the photo before export.',
        'Select Convert HEIC to TIFF, then download the TIFF and open it once to confirm it looks right.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Lossless page for print layouts',
          body: 'The still photo exports as a single losslessly compressed TIFF page that desktop publishing tools open without compression artifacts.',
        },
        {
          icon: 'layers',
          title: 'Only the still photo travels',
          body: 'Only the primary still frame is exported. Depth maps, gain maps, and motion extras stay behind in the original HEIC.',
        },
        {
          icon: 'shield',
          title: 'Location data stays behind',
          body: 'GPS coordinates, camera details, and color profiles are stripped from the TIFF, so sharing it reveals nothing about where it was taken.',
        },
      ],
      faqsHeading: 'HEIC to TIFF questions',
      faqs: [
        {
          question: 'Do Live Photos or Portrait depth extras carry into the TIFF?',
          answer:
            'No. Only the primary still photo exports as a lossless TIFF page. Depth maps, gain maps, and motion extras are left behind, and burst or multi-frame sequences are refused outright.',
        },
        {
          question: 'Will the TIFF be larger than my HEIC?',
          answer:
            'Usually much larger. HEIC uses efficient compression while TIFF stores every pixel losslessly. Compare the download with any size limit before sending it on.',
        },
        {
          question: 'Will a portrait photo stay upright in the TIFF?',
          answer:
            'Yes. Recorded orientation is applied to the pixels during decoding, so portrait shots export upright even where orientation tags are ignored.',
        },
        {
          question: 'Does converting HEIC to TIFF add a transparent background?',
          answer:
            'No. HEIC photos carry no transparency, so the TIFF exports fully opaque. Clearing a backdrop needs a separate background-removal step after converting.',
        },
      ],
      relatedSlugs: ['heic-to-jpg', 'heic-to-png', 'compress-image'],
    },
  },
};

export default editorial;
