import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Batch Convert Images — PNG, JPG & WebP ZIP',
      description: 'Convert 1 to 20 PNG, JPG, WebP, GIF, AVIF, SVG, or HEIC files into one unified format at Quality 1–100 and download one file or a ZIP archive.',
    },
    marketing: {
      subtitle: 'Convert up to 20 images across mixed formats into PNG, JPG, or WebP at original pixel dimensions.',
      howToHeading: 'Convert up to 20 images to one format',
      howToSteps: [
        'Pick 1 to 20 images under Choose file(s) across JPG, PNG, WebP, GIF, AVIF, SVG, or HEIC.',
        'Choose png, jpg, or webp under Format and adjust Quality for lossy formats.',
        'Select Batch Convert to download one image or converted-images.zip.',
      ],
      features: [
        {
          icon: 'convert',
          title: 'Mixed-format batch queue',
          body: 'Drop JPG photos, transparent PNG icons, and WebP graphics together and export every file in one target format.',
        },
        {
          icon: 'layers',
          title: 'Keeps alpha in PNG and WebP',
          body: 'Transparent corners and soft alpha edges carry into PNG and WebP exports at each image’s exact dimensions.',
        },
        {
          icon: 'download',
          title: 'Single export or ZIP bundle',
          body: 'A single file downloads directly; 2 to 20 files package cleanly inside converted-images.zip.',
        },
      ],
      faqsHeading: 'Batch Convert questions',
      faqs: [
        {
          question: 'Does the Quality number affect PNG conversions?',
          answer: 'No. Browser canvas PNG encoding is lossless, so Quality (1–100) only changes compression and file size when Format is set to jpg or webp.',
        },
        {
          question: 'Why does selecting 21 images fail the conversion?',
          answer: 'The batch decoder loads up to 20 files at once; choosing more than 20 images stops the batch rather than silently skipping extra files.',
        },
        {
          question: 'What happens to transparent graphics converted to JPG?',
          answer: 'JPG lacks an alpha channel, and canvas export renders transparent pixels dark. Keep transparent icons in a separate PNG or WebP batch.',
        },
      ],
      relatedSlugs: ['batch-compress', 'image-optimizer', 'image-convert'],
    },
  },
};

export default editorial;
