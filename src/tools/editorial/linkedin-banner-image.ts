import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'LinkedIn Banner Resizer — 1584×396 Cover PNG',
      description: 'Size any image to LinkedIn’s 1584 × 396 (4:1) profile background banner as a clean PNG using centered cover cropping or padded fit.',
    },
    marketing: {
      subtitle: 'Frame photos and graphics to LinkedIn’s 1584 × 396 banner dimensions with centered 4:1 cropping or custom-colored side padding.',
      howToHeading: 'Create a 1584 × 396 LinkedIn banner',
      howToSteps: [
        'Select Choose file or drop an image onto the upload area.',
        'Pick cover to fill the 4:1 banner, or fit with a Background color for side/edge padding.',
        'Select Linkedin Banner Image, check the preview, and download the PNG.',
      ],
      features: [
        {
          icon: 'sliders',
          title: 'Exact 4:1 LinkedIn banner frame',
          body: 'Outputs a 1584 × 396 PNG named <filename>-1584x396.png sized directly for LinkedIn personal profile headers.',
        },
        {
          icon: 'crop',
          title: 'Handles wide panoramas and 16:9 photos',
          body: 'Centers the subject vertically on tall/16:9 photos or horizontally on 8:1 panoramas without distortion.',
        },
        {
          icon: 'eye',
          title: 'Clean canvas without guide lines',
          body: 'Exports pure image pixels with no baked-in overlap boxes or guide lines cluttering your uploaded header.',
        },
      ],
      faqsHeading: 'LinkedIn Banner Image questions',
      faqs: [
        {
          question: 'Why does cover mode remove so much of a standard landscape photo?',
          answer: 'A LinkedIn banner is 4:1 (1584 × 396), over twice as wide proportionally as a 16:9 photo. Cover mode scales a 1600 × 900 image to 1584 × 891 and crops about 248 px off both top and bottom.',
        },
        {
          question: 'Does the output draw a profile-avatar safe-area guide?',
          answer: 'No. The exported 1584 × 396 PNG contains only your image (and fit Background color if used), with no overlay boxes. Keep important text toward the upper or right half so your LinkedIn profile photo does not cover it.',
        },
        {
          question: 'What happens if my upload is smaller than 1584 × 396?',
          answer: 'The canvas scales the image up proportionally to match 1584 × 396 and saves a PNG. Check fine logos or small text in the preview if enlarging a low-resolution source.',
        },
      ],
      relatedSlugs: ['linkedin-post-image', 'x-header-image', 'crop-image'],
    },
  },
};

export default editorial;
