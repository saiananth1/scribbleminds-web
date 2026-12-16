import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'YouTube Channel Art Maker — Wide Banner PNG',
      description: 'Turn any photo into wide YouTube channel art, filling the frame by cropping edges with cover or padding the full photo on a background you pick.',
    },
    marketing: {
      subtitle: 'Upload one photo to build wide channel art for your YouTube page, cropping edges with cover or padding everything with fit.',
      howToHeading: 'Fit a photo to your YouTube banner',
      howToSteps: [
        'Select Choose file(s) with one photo, or drop it into the area.',
        'Set Mode to cover to trim edges, or fit plus Background color to pad the frame.',
        'Select Youtube Banner Image, then download the banner PNG file.',
      ],
      features: [
        {
          icon: 'crop',
          title: 'Cover fills the frame edge to edge',
          body: 'Scales the photo so the wide banner fills completely, trimming outer edges evenly while the middle stays sharp.',
        },
        {
          icon: 'eye',
          title: 'Fit keeps the whole photo visible',
          body: 'Centres the full image over your Background color, so faces and edge text stay intact with matching bands around them.',
        },
        {
          icon: 'download',
          title: 'Banner PNG named after your upload',
          body: 'Saves a PNG that keeps your filename, with a summary line stating the resize path and the mode used.',
        },
      ],
      faqsHeading: 'Youtube Banner Image questions',
      faqs: [
        {
          question: 'Which mode keeps faces or channel-name text intact?',
          answer: 'Choose fit: the whole photo scales inside the frame over your Background color, so nothing crops. Cover fills the frame by trimming edges, which suits full-bleed photos without edge text.',
        },
        {
          question: 'When does the Background color appear?',
          answer: 'Only in fit mode, which paints the frame with Background color before drawing the scaled photo. Cover ignores it because the photo covers every part of the frame.',
        },
        {
          question: 'What happens if I run it with no photo selected?',
          answer: 'The tool asks you to choose an image first and offers no download. Add one photo and run again.',
        },
        {
          question: 'Which photo is used if I select several?',
          answer: 'Only the first selected image is drawn, and the rest stay untouched. Run the tool once per photo to convert a set.',
        },
      ],
      relatedSlugs: ['youtube-thumbnail-image', 'social-image-resizer', 'x-header-image'],
    },
  },
};

export default editorial;
