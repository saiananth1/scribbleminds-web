import type { Locale } from '../../i18n';
import type { ToolCopy } from '../types';

const editorial: Partial<Record<Locale, Pick<ToolCopy, 'seo' | 'marketing'>>> = {
  en: {
    seo: {
      title: 'Batch Compress Images — One JPG, WebP Setting',
      description: 'Compress a whole folder to JPG, WebP, or PNG at one Quality setting. Many files arrive as one ZIP with per-file savings.',
    },
    marketing: {
      subtitle: 'Choose the batch, set Format and Quality once, and convert every file to one lighter format.',
      howToHeading: 'Compress a batch with one setting',
      howToSteps: [
        'Choose the image files to compress in one run.',
        'Set Format to JPG, WebP, or PNG and Quality, 70 by default.',
        'Select Batch Compress and download the ZIP or the single file.',
      ],
      features: [
        {
          icon: 'compress',
          title: 'One Quality for the batch',
          body: 'Quality is rounded and clamped to 1–100, so 72.6 behaves as 73 and extreme values never break the run.',
        },
        {
          icon: 'download',
          title: 'ZIP for many, file for one',
          body: 'Three files download as converted-images.zip with renamed entries while a single choice downloads alone.',
        },
        {
          icon: 'eye',
          title: 'Per-file savings table',
          body: 'Each row lists original bytes, compressed bytes, and the saved percentage beside the download links.',
        },
      ],
      faqsHeading: 'Batch Compress questions',
      faqs: [
        {
          question: 'Why did one bad file stop the whole batch?',
          answer: 'Files decode together with no per-file fallback, so a single undecodable file rejects the entire run with the decoder message. Remove the broken file and run the rest again.',
        },
        {
          question: 'Can I compress more than 20 files at once?',
          answer: 'No. Only the first 20 files decode, and a 21-file selection fails the run instead of trimming. Split larger folders into groups of 20 or fewer.',
        },
        {
          question: 'Do dimensions change when files get smaller?',
          answer: 'No. Width and height stay identical; only the encoding format and Quality change. A noisy 240 × 160 photo keeps its pixels while shrinking to less than half its bytes as JPG.',
        },
      ],
      relatedSlugs: ['compress-image', 'image-optimizer', 'batch-convert'],
    },
  },
};

export default editorial;
