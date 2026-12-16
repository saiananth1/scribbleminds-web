import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'HEIC to JPG — iPhone Photos for Upload Forms',
      description: 'Convert a still iPhone HEIC photo to JPG in your browser for forms and Windows. Keeps full dimensions, removes GPS metadata, no upload or sign-up.',
      heading: 'Convert HEIC to JPG',
    },
    marketing: {
      subtitle: 'Turn an iPhone photo into a JPG for forms and apps that don’t accept HEIC.',
      howToHeading: 'Convert an iPhone HEIC photo for a form',
      howToSteps: [
        'Choose one still HEIC or HEIF photo up to 16 MB and 4,096 px per side.',
        'Leave Width (px), Height (px), and JPG quality blank for full dimensions at 92, or set them to fit a form limit.',
        'Select Convert HEIC to JPG, open the download to check it is upright, then upload the .jpg copy.',
      ],
      features: [
        {
          icon: 'zap',
          title: 'Real JPEG, not a renamed file',
          body: 'Renaming photo.heic to photo.jpg leaves HEIF bytes that strict forms reject. Conversion writes a genuine JPEG portals accept.',
        },
        {
          icon: 'sliders',
          title: 'Full size at quality 92 by default',
          body: 'Blank Width (px), Height (px), and JPG quality keep full dimensions at 92. Type smaller bounds or 1–100 to satisfy byte limits.',
        },
        {
          icon: 'eye',
          title: 'Portrait stays upright',
          body: 'Recorded orientation applies to pixels during decoding, so portrait shots export upright even where tags are ignored.',
        },
      ],
      faqsHeading: 'HEIC to JPG questions',
      faqs: [
        {
          question: 'Why did a website reject my iPhone photo?',
          answer: 'Many forms accept JPG or PNG but not HEIC. Renaming photo.heic to photo.jpg does not help because the bytes stay HEIF. Conversion writes a real JPEG that passes byte inspection.',
        },
        {
          question: 'What happens to a Live Photo or Portrait depth?',
          answer: 'Only the primary still photo exports. Depth maps, HDR gain maps, motion, and auxiliary images are discarded, and burst or HEVC sequences are rejected. Keep the HEIC original if you need those extras.',
        },
        {
          question: 'What are the file and pixel limits?',
          answer: 'One file per conversion, up to 16 MB, 4,096 pixels per side, and 12.5 megapixels. A 4032 × 3024 photo converts at full size, but a 48 MP photo exceeds the caps. Width and Height shrink a photo that passes; they cannot rescue one that fails.',
        },
        {
          question: 'Why is there no preview before converting?',
          answer: 'Chrome, Edge, and Firefox cannot display HEIC in a standard preview, so the workspace shows a neutral file card instead. Decoding still runs on your device, and the finished JPG appears with the result.',
        },
      ],
      relatedSlugs: ['heic-to-png', 'compress-image', 'resize-image'],
    },
  },
};

export default editorial;
