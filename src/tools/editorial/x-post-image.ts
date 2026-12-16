import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'X Post Image Maker — Wide In-Feed PNG',
      description: 'Turn any photo into a wide in-feed X post image, filling the frame with cover or keeping the whole shot with fit on a background color.',
    },
    marketing: {
      subtitle: 'Upload a photo to build a wide in-feed image for X, cropping edges with cover or padding the full shot with fit.',
      howToHeading: 'Shape a photo for the X feed',
      howToSteps: [
        'Select Choose file(s) with a photo, or drop the file into the upload area.',
        'Set Mode to cover to trim edges, or switch to fit and pick a Background color to pad the frame.',
        'Select X Post Image, then download the finished PNG from the result.',
      ],
      features: [
        {
          icon: 'crop',
          title: 'Cover fills the wide frame',
          body: 'Scales the photo until the frame fills edge to edge, trimming the longer sides evenly around the centre.',
        },
        {
          icon: 'eye',
          title: 'Fit keeps the whole shot visible',
          body: 'Draws the full photo centred over the Background color fill, adding bands instead of cropping faces or edge detail.',
        },
        {
          icon: 'download',
          title: 'Post-ready PNG download',
          body: 'Exports a PNG named after the source file, with a summary line confirming the conversion and the mode used.',
        },
      ],
      faqsHeading: 'X Post Image questions',
      faqs: [
        {
          question: 'When should I choose cover instead of fit?',
          answer: 'Choose cover for full-bleed shots where edge trimming is harmless, such as landscapes. Choose fit when faces or edge detail must survive, since the whole photo stays visible over the background fill.',
        },
        {
          question: 'Where does the Background color show up?',
          answer: 'Only in fit mode, which paints the frame with the chosen color before drawing the scaled photo. Cover ignores it because the photo covers every part of the frame.',
        },
        {
          question: 'Which file gets converted when I select several?',
          answer: 'Only the first selected file is drawn into the export, and running with no file produces no download. Convert remaining photos with further runs.',
        },
        {
          question: 'Does the tool change my original photo?',
          answer: 'No editing touches the source file, since the tool draws a new image and offers it as a separate download. The original stays exactly as it was on the device.',
        },
      ],
      relatedSlugs: ['x-header-image', 'social-image-resizer', 'linkedin-post-image'],
    },
  },
};

export default editorial;
