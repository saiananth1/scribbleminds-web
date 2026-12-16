import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Batch Compress Images — ZIP Export & Savings',
      description: 'Compress 1 to 20 images to JPG, WebP, or PNG at a shared Quality setting, inspect per-file byte savings, and download one file or a ZIP archive.',
    },
    marketing: {
      subtitle: 'Re-encode up to 20 images to JPG, WebP, or PNG at one quality setting and inspect per-file byte savings.',
      howToHeading: 'Compress a batch of images together',
      howToSteps: [
        'Pick 1 to 20 images under Choose file(s).',
        'Select jpg, webp, or png under Format and set Quality from 1 to 100.',
        'Select Batch Compress, review the Saved column, and download the output or converted-images.zip.',
      ],
      features: [
        {
          icon: 'compress',
          title: 'Per-file savings breakdown',
          body: 'Displays a table with Original bytes, Compressed bytes, and Saved percentage for every image in the batch.',
        },
        {
          icon: 'layers',
          title: 'Direct file or ZIP packaging',
          body: 'One chosen image downloads directly; 2 to 20 images bundle automatically into a stored converted-images.zip.',
        },
        {
          icon: 'sliders',
          title: 'Same-size lossy or lossless export',
          body: 'Keeps original pixel dimensions up to 40 megapixels while applying Quality across JPG or WebP targets.',
        },
      ],
      faqsHeading: 'Batch Compress questions',
      faqs: [
        {
          question: 'Why did one unreadable image or a 21st file halt the batch?',
          answer: 'Batch Compress decodes all selected files up front and caps batches at 20 files. One corrupted image or selecting more than 20 files cancels the run without generating a partial ZIP.',
        },
        {
          question: 'Why did choosing PNG make my photos larger or JPG drop transparency?',
          answer: 'HTML canvas PNG export is lossless and ignores Quality, so photographic PNGs often grow. Exporting transparent images to JPG drops alpha against dark pixels—pick WebP to shrink files while keeping alpha.',
        },
        {
          question: 'When should I use Batch Compress instead of Compress Image?',
          answer: 'Batch Compress encodes up to 20 files at one Quality percentage (1–100). Compress Image accepts a single file and targets an exact byte limit such as 250 KB.',
        },
      ],
      relatedSlugs: ['image-optimizer', 'batch-convert', 'bulk-resize-images'],
    },
  },
};

export default editorial;
