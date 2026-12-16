import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'YouTube Thumbnail Maker — 1280×720 Cover',
      description: 'Convert any photo into a crisp 1280×720 YouTube thumbnail PNG, cropping with cover or padding with fit on a custom background.',
    },
    marketing: {
      subtitle: 'Upload one image to build a sharp 1280×720 thumbnail, choosing cover to crop edges or fit to pad the full frame.',
      howToHeading: 'Fit a photo to 1280×720 for YouTube',
      howToSteps: [
        'Select Choose file(s) with one image, or drop it into the area.',
        'Set Mode to cover to crop edges, or fit plus Background color to pad the frame.',
        'Select Youtube Thumbnail Image, then download the stem-1280x720.png file.',
      ],
      features: [
        {
          icon: 'crop',
          title: 'Cover crops to the exact 16:9 frame',
          body: 'Scales the photo so the 1280×720 canvas fills edge to edge, trimming sides or top and bottom around the centre.',
        },
        {
          icon: 'eye',
          title: 'Fit keeps the whole photo visible',
          body: 'Scales the full image inside 1280×720 over the chosen Background color, so nothing crops near faces or text.',
        },
        {
          icon: 'download',
          title: 'Named PNG sized for uploading',
          body: 'Exports a PNG named from your file plus -1280x720 and reports the resize path in the summary line.',
        },
      ],
      faqsHeading: 'YouTube Thumbnail Image questions',
      faqs: [
        {
          question: 'Which mode keeps faces or headline text intact?',
          answer: 'Choose fit: the whole photo scales inside 1280×720 over your Background color with nothing cropped. Cover fills the frame by trimming edges, which suits full-bleed photos without edge text.',
        },
        {
          question: 'What filename and message confirm the export?',
          answer: 'The download is named from your file stem plus -1280x720, such as harbor-1280x720.png, and the summary reads YouTube thumbnail: resized WxH → 1280×720 (cover) or (fit).',
        },
        {
          question: 'What happens with no file or a broken image?',
          answer: 'Running with no file shows Choose an image file first. with no download, and an undecodable image stops with no PNG output. Only the first selected file is drawn in either mode.',
        },
      ],
      relatedSlugs: ['youtube-banner-image', 'social-image-resizer', 'x-post-image'],
    },
  },
};

export default editorial;
