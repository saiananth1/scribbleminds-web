import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'X Header Banner Maker — Profile PNG',
      description: 'Reshape any photo into a wide X profile banner, filling edge to edge with cover or keeping the full shot with fit on a background fill.',
    },
    marketing: {
      subtitle: 'Upload one photo to build a wide X profile banner, trimming edges with cover or padding the full shot with fit.',
      howToHeading: 'Shape a photo into an X header',
      howToSteps: [
        'Add one photo with Choose file(s), or drop it into the area.',
        'Set Mode to cover to trim the sides, or fit plus Background color to pad the full shot.',
        'Select X Header Image, then download the finished banner.',
      ],
      features: [
        {
          icon: 'crop',
          title: 'Cover fills the wide frame by trimming',
          body: 'Scales the photo until the banner frame fills edge to edge, trimming the far sides while the middle of the shot stays put.',
        },
        {
          icon: 'eye',
          title: 'Fit keeps the whole photo in view',
          body: 'Centres the full shot over the Background color fill, adding matching bands so nothing crops near faces or wording.',
        },
        {
          icon: 'download',
          title: 'Banner PNG named from your photo',
          body: 'Exports a share-ready PNG whose name builds from your file, with a short summary line confirming the chosen mode.',
        },
      ],
      faqsHeading: 'X Header Image questions',
      faqs: [
        {
          question: 'Should I choose cover or fit for a group shot?',
          answer: 'Choose cover when the subject sits near the middle and the edges can go. Choose fit when faces or wording sit near the edges and must stay visible.',
        },
        {
          question: 'When does Background color matter?',
          answer: 'Only with fit. The frame fills with the chosen color first, then the full photo draws centred on top.',
        },
        {
          question: 'What do I get after a successful run?',
          answer: 'A finished banner image ready to use as your X profile header. The summary line names the chosen mode so you can rerun with the other one.',
        },
      ],
      relatedSlugs: ['x-post-image', 'social-image-resizer', 'linkedin-banner-image'],
    },
  },
};

export default editorial;
