import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Convert HEIC to GIF for Stickers and Sharing',
      description: 'Turn a still iPhone HEIC photo into a GIF that opens anywhere. Keep full size or set smaller bounds; extras like Live Photo motion stay behind.',
    },
    marketing: {
      subtitle: 'Convert iPhone HEIC photos to GIF for places that only accept GIF, keeping full size or a smaller size you set.',
      howToHeading: 'Turn an iPhone HEIC photo into a GIF',
      howToSteps: [
        'Choose one still HEIC or HEIF photo up to 16 MB.',
        'Leave Width (px) and Height (px) blank for the original size, or type smaller bounds to shrink the GIF.',
        'Select Convert HEIC to GIF, then download the finished GIF and open it where you plan to share it.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'A real GIF, not a renamed file',
          body: 'Renamed HEIC bytes stay unreadable where GIF is required. This export writes a genuine GIF that opens anywhere.',
        },
        {
          icon: 'layers',
          title: 'Only the still photo travels',
          body: 'Depth maps and HDR extras stay behind, and motion never becomes animation. A single still frame exports in standard colors.',
        },
        {
          icon: 'sliders',
          title: 'Full size unless you shrink it',
          body: 'Blank size fields keep the original look. Typed bounds shrink the GIF before saving for tighter places.',
        },
      ],
      faqsHeading: 'HEIC to GIF questions',
      faqs: [
        {
          question: 'Will my GIF move like a Live Photo?',
          answer: 'No. The export is a single still GIF frame. Live Photo motion and burst frames never become animation, so keep the HEIC original if you need motion.',
        },
        {
          question: 'Why do smooth skies or skin look banded in the GIF?',
          answer: 'GIF stores far fewer colors than your photo. Smooth gradients quantize into visible bands. Convert to PNG or WebP instead when smooth shading matters.',
        },
        {
          question: 'What happens to Portrait depth or HDR brightness?',
          answer: 'Only the primary still photo exports. Depth maps and HDR extras are discarded. Standard colors keep the GIF readable everywhere.',
        },
        {
          question: 'Will a portrait photo export upright?',
          answer: 'Recorded orientation is applied to the pixels during decoding. Portrait shots export upright even where tags are ignored.',
        },
      ],
      relatedSlugs: ['heic-to-jpg', 'heic-to-png', 'heic-to-webp'],
    },
  },
};

export default editorial;
