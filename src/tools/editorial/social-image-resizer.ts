import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Resize One Photo for Every Social Platform',
      description: 'Turn one photo into ready-to-post images for Instagram, X, LinkedIn and YouTube: pick a preset, then crop with cover or pad with fit.',
    },
    marketing: {
      subtitle: 'Upload one photo and export it framed for every major feed, story, header and banner, cropping edges or padding the full shot.',
      howToHeading: 'Frame one photo for any social preset',
      howToSteps: [
        'Add one image through Choose file(s), or drop it into the upload area.',
        'Set Preset to the destination, then Mode to cover for a full bleed or fit plus Background color to pad the frame.',
        'Select Social Image Resizer, then download the finished PNG from the result card.',
      ],
      features: [
        {
          icon: 'crop',
          title: 'Cover fills each frame by cropping',
          body: 'Scales the photo so the chosen preset fills edge to edge, trimming outer bands evenly around the centre.',
        },
        {
          icon: 'eye',
          title: 'Fit keeps the whole photo visible',
          body: 'Draws the full image inside the frame over the Background color fill, so faces and edge text never crop.',
        },
        {
          icon: 'share',
          title: 'One preset per platform destination',
          body: 'Covers feed posts, stories, headers, banners and link previews, so one upload can serve each placement in turn.',
        },
      ],
      faqsHeading: 'Social Image Resizer questions',
      faqs: [
        {
          question: 'Which preset should I pick?',
          answer: 'Match the Preset to where the image will appear, such as a feed post, a story, a header or a link preview. Run the original again for each extra placement instead of stretching one export.',
        },
        {
          question: 'What is the difference between cover and fit?',
          answer: 'Cover scales the photo until the frame fills completely, trimming the outer edges around the centre. Fit scales the whole photo inside the frame over the Background color, so nothing crops.',
        },
        {
          question: 'Where does the Background color appear?',
          answer: 'Only in fit mode, which paints the frame with the Background color before drawing the scaled photo. Cover never uses it because the photo fills every part of the frame.',
        },
        {
          question: 'What do I receive after a run?',
          answer: 'A PNG download named after your file, plus a short summary line naming the preset and the mode used. Only the first chosen image is drawn when several are selected.',
        },
      ],
      relatedSlugs: ['instagram-post-image', 'youtube-thumbnail-image', 'x-post-image'],
    },
  },
};

export default editorial;
