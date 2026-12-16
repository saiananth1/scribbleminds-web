import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Instagram Post Maker — Square 1080×1080 PNG',
      description: 'Turn any photo into a 1080×1080 square Instagram post PNG, cropping edges with cover or padding the full photo with fit.',
    },
    marketing: {
      subtitle: 'Upload one photo to export a crisp 1080×1080 square, cropping edges with cover or padding everything with fit.',
      howToHeading: 'Fit a photo to a 1080 square post',
      howToSteps: [
        'Select Choose file(s) with one photo, or drop it into the area.',
        'Set Mode to cover to crop edges, or fit plus Background color to pad the square.',
        'Select Instagram Post Image, then download the stem-1080x1080.png file.',
      ],
      features: [
        {
          icon: 'crop',
          title: 'Cover fills the square by cropping',
          body: 'Scales a wide photo so it fills 1080×1080 completely, trimming left and right edges evenly around the centre.',
        },
        {
          icon: 'eye',
          title: 'Fit pads the full photo untouched',
          body: 'Draws the whole image centred over the Background color fill, adding bands top and bottom instead of cropping anything.',
        },
        {
          icon: 'download',
          title: 'Fixed-name PNG for direct posting',
          body: 'Saves a PNG named from your file plus -1080x1080, with the resize path stated in the summary line.',
        },
      ],
      faqsHeading: 'Instagram Post Image questions',
      faqs: [
        {
          question: 'How do cover and fit differ on a wide photo?',
          answer: 'Cover on a 200×100 photo draws it at 2160×1080 centred, so the corners show the cropped left and right edges while the centre band stays. Fit draws it at 1080×540 centred vertically over the background, so corners and padding stay background white.',
        },
        {
          question: 'Where does the Background color appear?',
          answer: 'Only in fit mode, which paints the 1080×1080 canvas with Background color (starting white) before drawing the scaled photo. Cover never uses the background because the photo fills every pixel.',
        },
        {
          question: 'What if I run it with no file selected?',
          answer: 'The tool shows Choose an image file first. with no download link. Only the first selected file is drawn, and a failed PNG export reports PNG export failed. instead of saving.',
        },
      ],
      relatedSlugs: ['instagram-story-image', 'social-image-resizer', 'x-post-image'],
    },
  },
};

export default editorial;
